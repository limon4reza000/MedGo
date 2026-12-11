import type { RepositorySet, ReservationRecord } from "@/lib/db/repositories/types";
import { resolveSourcingPlan, type CartLine, type SourceAllocation } from "@/lib/sourcing/sourcingEngine";
import { InsufficientCreditError } from "@/lib/db/errors";

export { InsufficientCreditError };

const RESERVATION_WINDOW_MS = 1000 * 60 * 60 * 24; // 24h — same window as the supplier acceptance deadline

export class EmptyCartError extends Error {
  constructor() {
    super("Cart has no valid sourceable lines.");
    this.name = "EmptyCartError";
  }
}

/** Reserves `quantity` across one or more source rows for a medicine, in FEFO (earliest expiry first) order, creating one StockReservation per row touched. */
async function reserveFefo(
  repos: RepositorySet,
  sourceType: "COMPANY_WAREHOUSE" | "DEPOT",
  scope: { companyId?: string; depotId?: string },
  medicineId: string,
  quantity: number,
  clientRequestId: string,
  tag: string
): Promise<ReservationRecord[]> {
  const rows =
    sourceType === "COMPANY_WAREHOUSE"
      ? await repos.companyWarehouse.listAll({ companyId: scope.companyId, medicineId })
      : await repos.depotInventory.listForDepot(scope.depotId!, { medicineId });

  const sorted = [...rows].sort((a: any, b: any) => a.expiryDate.getTime() - b.expiryDate.getTime());
  const reservations: ReservationRecord[] = [];
  let remaining = quantity;
  let i = 0;
  for (const row of sorted as any[]) {
    if (remaining <= 0) break;
    const available = sourceType === "COMPANY_WAREHOUSE" ? row.availableUnits : row.availableLooseUnits;
    if (available <= 0) continue;
    const take = Math.min(remaining, available);
    const reservation = await repos.reservations.reserve({
      lockToken: `${clientRequestId}:${tag}:${i}`,
      medicineId,
      sourceType: sourceType as any,
      sourceId: row.id,
      quantity: take,
      expiresAt: new Date(Date.now() + RESERVATION_WINDOW_MS),
    });
    reservations.push(reservation);
    remaining -= take;
    i += 1;
  }
  if (remaining > 0) {
    // Roll back whatever we did reserve before throwing — a partial FEFO
    // reservation must never be left half-applied.
    for (const r of reservations) await repos.reservations.release(r.id, "CANCELLED");
    throw new Error(`Insufficient stock to reserve ${quantity} units of ${medicineId}.`);
  }
  return reservations;
}

export interface CheckoutInput {
  pharmacy: { id: string; latitude: number | null; longitude: number | null; creditLimit: number; currentBalance: number };
  placedById: string;
  clientRequestId: string;
  cartLines: CartLine[];
}

/**
 * Full checkout orchestration: sourcing -> FEFO reservation -> atomic
 * credit-hold check (against effective available credit, i.e. accounting
 * for other concurrently-active holds) -> ParentOrder + suborder creation
 * -> CreditHold + per-suborder allocation creation. Idempotent on
 * clientRequestId.
 */
export async function performCheckout(repos: RepositorySet, input: CheckoutInput) {
  const existing = await repos.b2bOrders.findParentByClientRequestId(input.clientRequestId);
  if (existing) return existing;

  if (input.cartLines.length === 0) throw new EmptyCartError();

  const sourcingResults = await resolveSourcingPlan(repos, input.pharmacy, input.cartLines);

  // Reserve stock for every allocation across every line, FEFO per source.
  type ReservedAllocation = { medicineId: string; companyId: string; allocation: SourceAllocation; reservations: ReservationRecord[] };
  const reservedAllocations: ReservedAllocation[] = [];
  try {
    for (const line of sourcingResults) {
      for (const allocation of line.allocations) {
        const sourceType = allocation.sourceType === "COMPANY_DIRECT" ? "COMPANY_WAREHOUSE" : "DEPOT";
        const reservations = await reserveFefo(
          repos,
          sourceType,
          { companyId: allocation.companyId, depotId: allocation.depotId },
          line.medicineId,
          allocation.quantity,
          input.clientRequestId,
          `${line.medicineId}:${allocation.sourceType}:${allocation.depotId || "direct"}`
        );
        reservedAllocations.push({ medicineId: line.medicineId, companyId: line.companyId, allocation, reservations });
      }
    }
  } catch (err) {
    for (const r of reservedAllocations) {
      for (const res of r.reservations) await repos.reservations.release(res.id, "CANCELLED");
    }
    throw err;
  }

  // Group into suborders by (supplierType, companyId, depotId).
  const groupKey = (a: SourceAllocation) => `${a.sourceType}:${a.companyId}:${a.depotId || ""}`;
  const groups = new Map<string, { supplierType: "COMPANY_DIRECT" | "DEPOT"; companyId: string; depotId?: string; items: Array<{ medicineId: string; quantity: number; unitPrice: number; reservations: ReservationRecord[] }> }>();
  for (const ra of reservedAllocations) {
    const key = groupKey(ra.allocation);
    if (!groups.has(key)) {
      groups.set(key, { supplierType: ra.allocation.sourceType, companyId: ra.allocation.companyId, depotId: ra.allocation.depotId, items: [] });
    }
    groups.get(key)!.items.push({ medicineId: ra.medicineId, quantity: ra.allocation.quantity, unitPrice: ra.allocation.unitPrice, reservations: ra.reservations });
  }

  const suborderInputs = Array.from(groups.values()).map((g) => {
    const items = g.items.map((it) => ({
      medicineId: it.medicineId,
      orderedQty: it.quantity,
      looseUnitsBilled: it.quantity,
      unitTradePrice: it.unitPrice,
      netItemTotal: Number((it.quantity * it.unitPrice).toFixed(2)),
    }));
    const netPayableAmount = items.reduce((s, i) => s + i.netItemTotal, 0);
    return {
      pharmacyId: input.pharmacy.id,
      placedById: input.placedById,
      supplierType: g.supplierType as any,
      companyId: g.companyId,
      depotId: g.depotId || null,
      grossAmount: netPayableAmount,
      netPayableAmount,
      items,
    };
  });

  const grandTotal = Number(suborderInputs.reduce((s, so) => s + so.netPayableAmount, 0).toFixed(2));

  // Fast-fail heuristic only (cheap, avoids creating order rows in the
  // common over-limit case) — NOT the authoritative check. The real,
  // atomic check happens inside creditHolds.createHoldWithAllocations
  // below, locked on pharmacyId, which is what actually prevents two
  // concurrent checkouts from each passing an independent stale read.
  const activeHoldsHeuristic = await repos.creditHolds.sumActiveForPharmacy(input.pharmacy.id);
  const effectiveAvailableHeuristic = input.pharmacy.creditLimit - input.pharmacy.currentBalance - activeHoldsHeuristic;
  if (grandTotal > effectiveAvailableHeuristic) {
    for (const ra of reservedAllocations) {
      for (const res of ra.reservations) await repos.reservations.release(res.id, "CANCELLED");
    }
    throw new InsufficientCreditError();
  }

  const parentOrder = await repos.b2bOrders.createParentOrder({
    pharmacyId: input.pharmacy.id,
    placedById: input.placedById,
    clientRequestId: input.clientRequestId,
    grandTotal,
    suborders: suborderInputs,
  });

  // Attach reservations to their suborder, matching groups to the created
  // suborders by the same (supplierType, companyId, depotId) key used above.
  const allocations: Array<{ orderId: string; amount: number }> = [];
  for (const suborder of parentOrder.suborders) {
    const key = `${suborder.supplierType}:${suborder.companyId}:${suborder.depotId || ""}`;
    const group = groups.get(key);
    if (group) {
      for (const item of group.items) {
        for (const res of item.reservations) await repos.reservations.attachOrder(res.id, suborder.id);
      }
    }
    allocations.push({ orderId: suborder.id, amount: suborder.netPayableAmount });
  }

  try {
    await repos.creditHolds.createHoldWithAllocations({
      pharmacyId: input.pharmacy.id,
      parentOrderId: parentOrder.id,
      amount: grandTotal,
      availableCreditLimit: input.pharmacy.creditLimit - input.pharmacy.currentBalance,
      allocations,
    });
  } catch (err) {
    // The authoritative locked check failed (a concurrent checkout won the
    // race despite passing the heuristic above) — the order already exists,
    // so it is cancelled rather than left dangling, and every reservation
    // made for it is released.
    for (const ra of reservedAllocations) {
      for (const res of ra.reservations) await repos.reservations.release(res.id, "CANCELLED");
    }
    for (const suborder of parentOrder.suborders) {
      await repos.b2bOrders.updateSuborderStatus(suborder.id, "CANCELLED", { rejectionReason: "Insufficient credit at commit time." });
    }
    throw err;
  }

  for (const line of sourcingResults) {
    for (const allocation of line.allocations) {
      await repos.sourcingLogs.record({
        parentOrderId: parentOrder.id,
        medicineId: line.medicineId,
        selectedSourceType: allocation.sourceType,
        selectedSourceId: allocation.depotId || allocation.companyId,
        reason: line.decisionReason,
        alternativesConsidered: line.alternativesConsidered,
      });
    }
  }

  return parentOrder;
}
