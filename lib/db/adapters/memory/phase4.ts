/**
 * ⚠ DEVELOPMENT / TEST ONLY — see lib/db/adapters/memory/index.ts's header.
 *
 * Phase 4 memory-adapter repositories: MOQ rules, depot margin rules, depot
 * selling prices, the B2B parent/suborder order model, stock reservation
 * (reserve/commit/release against the exact Phase 3 counter table), and
 * credit holds with exactly-once per-suborder allocation accounting.
 *
 * Reservation operates directly on the SAME Phase 3 store
 * (lib/db/adapters/memory/phase3.ts's CompanyWarehouseStock/Batch maps) —
 * not a third, disconnected stock pool — so availability checks here are
 * consistent with everything Phase 3 already enforces.
 */

import { randomBytes } from "crypto";
import { withInventoryLock } from "../../../inventory/lock";
import { InsufficientStockError, InsufficientCreditError } from "../../errors";
import { getPhase3Store } from "./phase3";
import type {
  MoqRuleRecord,
  MoqRuleCreateInput,
  MoqRuleRepository,
  DepotMarginRuleRecord,
  DepotMarginRuleCreateInput,
  DepotMarginRuleRepository,
  DepotSellingPriceRecord,
  DepotSellingPriceCreateInput,
  DepotSellingPriceRepository,
  ParentOrderRecord,
  SuborderRecord,
  OrderItemRecord,
  CreateSuborderInput,
  B2BOrderRepository,
  SourcingDecisionLogRepository,
  ReservationRecord,
  ReservationRepository,
  CreditHoldRecord,
  CreditHoldAllocationRecord,
  CreditHoldRepository,
  InvoiceRecord,
  InvoiceRepository,
  LedgerTransactionRecord,
  LedgerRepository,
  AuditLogRepository,
} from "../../repositories/types";

function id(prefix: string): string {
  return `${prefix}-${randomBytes(9).toString("hex")}`;
}

export interface Phase4Store {
  moqRules: Map<string, MoqRuleRecord>;
  marginRules: Map<string, DepotMarginRuleRecord>;
  sellingPrices: Map<string, DepotSellingPriceRecord>;
  parentOrders: Map<string, ParentOrderRecord>;
  suborders: Map<string, SuborderRecord>;
  reservations: Map<string, ReservationRecord>;
  creditHolds: Map<string, CreditHoldRecord>;
  creditHoldAllocations: Map<string, CreditHoldAllocationRecord>;
  sourcingLogs: Array<{ id: string; parentOrderId: string; medicineId: string; selectedSourceType: string; selectedSourceId: string; reason: string; alternativesConsidered: unknown; createdAt: Date }>;
  invoices: Map<string, InvoiceRecord>;
  ledgerTransactions: Map<string, LedgerTransactionRecord>;
  auditLog: Array<{ id: string; userId: string; action: string; resource: string; metadata: unknown; createdAt: Date }>;
  orderCounter: { n: number };
}

const globalForPhase4 = globalThis as unknown as { medgoPhase4Store?: Phase4Store };

export function getPhase4Store(): Phase4Store {
  if (!globalForPhase4.medgoPhase4Store) {
    globalForPhase4.medgoPhase4Store = {
      moqRules: new Map(),
      marginRules: new Map(),
      sellingPrices: new Map(),
      parentOrders: new Map(),
      suborders: new Map(),
      reservations: new Map(),
      creditHolds: new Map(),
      creditHoldAllocations: new Map(),
      sourcingLogs: [],
      invoices: new Map(),
      ledgerTransactions: new Map(),
      auditLog: [],
      orderCounter: { n: 0 },
    };
  }
  return globalForPhase4.medgoPhase4Store;
}

// ---------------------------------------------------------------------------
// MoqRuleRepository
// ---------------------------------------------------------------------------

export function createMoqRuleRepository(store: Phase4Store): MoqRuleRepository {
  return {
    async create(input: MoqRuleCreateInput) {
      const record: MoqRuleRecord = { id: id("moq"), isActive: true, ...input };
      store.moqRules.set(record.id, record);
      return record;
    },
    async update(ruleId, patch) {
      const existing = store.moqRules.get(ruleId);
      if (!existing) throw new Error("MOQ rule not found");
      const updated = { ...existing, ...patch };
      store.moqRules.set(ruleId, updated);
      return updated;
    },
    async findById(ruleId) {
      return store.moqRules.get(ruleId) || null;
    },
    async findApplicable(companyId, medicineId, channel) {
      const rules = Array.from(store.moqRules.values()).filter(
        (r) => r.companyId === companyId && r.isActive && (!channel || !r.channel || r.channel === channel)
      );
      const specific = rules.find((r) => r.medicineId === medicineId);
      if (specific) return specific;
      return rules.find((r) => r.medicineId === null) || null;
    },
    async listForCompany(companyId) {
      return Array.from(store.moqRules.values()).filter((r) => r.companyId === companyId);
    },
  };
}

// ---------------------------------------------------------------------------
// DepotMarginRuleRepository
// ---------------------------------------------------------------------------

export function createDepotMarginRuleRepository(store: Phase4Store): DepotMarginRuleRepository {
  return {
    async create(input: DepotMarginRuleCreateInput) {
      const record: DepotMarginRuleRecord = { id: id("margin"), isActive: true, handlingFeePerUnit: 0, ...input };
      store.marginRules.set(record.id, record);
      return record;
    },
    async update(ruleId, patch) {
      const existing = store.marginRules.get(ruleId);
      if (!existing) throw new Error("Margin rule not found");
      const updated = { ...existing, ...patch };
      store.marginRules.set(ruleId, updated);
      return updated;
    },
    async findApplicable(depotId, companyId) {
      const rules = Array.from(store.marginRules.values()).filter((r) => r.depotId === depotId && r.isActive);
      const specific = rules.find((r) => r.companyId === companyId);
      if (specific) return specific;
      return rules.find((r) => r.companyId === null) || null;
    },
    async listForDepot(depotId) {
      return Array.from(store.marginRules.values()).filter((r) => r.depotId === depotId);
    },
  };
}

// ---------------------------------------------------------------------------
// DepotSellingPriceRepository
// ---------------------------------------------------------------------------

export function createDepotSellingPriceRepository(store: Phase4Store): DepotSellingPriceRepository {
  return {
    async create(input: DepotSellingPriceCreateInput) {
      const record: DepotSellingPriceRecord = {
        id: id("dsp"),
        currency: "BDT",
        moqPacks: 1,
        isActive: true,
        effectiveFrom: new Date(),
        effectiveTo: null,
        ...input,
      };
      store.sellingPrices.set(record.id, record);
      return record;
    },
    async update(priceId, patch) {
      const existing = store.sellingPrices.get(priceId);
      if (!existing) throw new Error("Depot selling price not found");
      const updated = { ...existing, ...patch };
      store.sellingPrices.set(priceId, updated);
      return updated;
    },
    async findById(priceId) {
      return store.sellingPrices.get(priceId) || null;
    },
    async listActiveForMedicine(medicineId, depotId) {
      const now = new Date();
      return Array.from(store.sellingPrices.values()).filter(
        (p) =>
          p.medicineId === medicineId &&
          p.isActive &&
          p.effectiveFrom <= now &&
          (!p.effectiveTo || p.effectiveTo >= now) &&
          (!depotId || p.depotId === depotId)
      );
    },
    async listForDepot(depotId) {
      return Array.from(store.sellingPrices.values()).filter((p) => p.depotId === depotId);
    },
  };
}

// ---------------------------------------------------------------------------
// ReservationRepository — implements the exact Phase 3-consistent counter
// table: reserve (available -qty / reserved +qty), commit (reserved -qty
// only), release (reserved -qty / available +qty restored).
// ---------------------------------------------------------------------------

export function createReservationRepository(phase4Store: Phase4Store): ReservationRepository {
  const phase3Store = getPhase3Store();

  function getCounters(sourceType: "COMPANY_WAREHOUSE" | "DEPOT", sourceId: string) {
    if (sourceType === "COMPANY_WAREHOUSE") {
      const row = phase3Store.warehouseStock.get(sourceId);
      if (!row) throw new Error("Warehouse stock source not found");
      return row;
    }
    const row = phase3Store.batches.get(sourceId);
    if (!row) throw new Error("Batch source not found");
    return row;
  }

  function setAvailable(sourceType: "COMPANY_WAREHOUSE" | "DEPOT", sourceId: string, delta: number) {
    if (sourceType === "COMPANY_WAREHOUSE") {
      const row = phase3Store.warehouseStock.get(sourceId)!;
      phase3Store.warehouseStock.set(sourceId, { ...row, availableUnits: row.availableUnits + delta, reservedUnits: row.reservedUnits });
    } else {
      const row = phase3Store.batches.get(sourceId)!;
      phase3Store.batches.set(sourceId, { ...row, availableLooseUnits: row.availableLooseUnits + delta });
    }
  }

  function setReserved(sourceType: "COMPANY_WAREHOUSE" | "DEPOT", sourceId: string, delta: number) {
    if (sourceType === "COMPANY_WAREHOUSE") {
      const row = phase3Store.warehouseStock.get(sourceId)!;
      phase3Store.warehouseStock.set(sourceId, { ...row, reservedUnits: row.reservedUnits + delta });
    } else {
      const row = phase3Store.batches.get(sourceId)!;
      phase3Store.batches.set(sourceId, { ...row, reservedLooseUnits: row.reservedLooseUnits + delta });
    }
  }

  function getAvailable(sourceType: "COMPANY_WAREHOUSE" | "DEPOT", sourceId: string) {
    const row = getCounters(sourceType, sourceId) as any;
    return sourceType === "COMPANY_WAREHOUSE" ? row.availableUnits : row.availableLooseUnits;
  }

  return {
    async reserve(input) {
      const existing = Array.from(phase4Store.reservations.values()).find((r) => r.lockToken === input.lockToken);
      if (existing) return existing; // idempotent on lockToken

      return withInventoryLock([`reservation-source:${input.sourceType}:${input.sourceId}`], async () => {
        const available = getAvailable(input.sourceType as any, input.sourceId);
        if (available < input.quantity) throw new InsufficientStockError();
        setAvailable(input.sourceType as any, input.sourceId, -input.quantity);
        setReserved(input.sourceType as any, input.sourceId, input.quantity);

        const record: ReservationRecord = {
          id: id("resv"),
          lockToken: input.lockToken,
          orderId: null,
          orderItemId: input.orderItemId || null,
          medicineId: input.medicineId,
          sourceType: input.sourceType,
          sourceId: input.sourceId,
          quantityReserved: input.quantity,
          status: "ACTIVE" as any,
          expiresAt: input.expiresAt,
        };
        phase4Store.reservations.set(record.id, record);
        return record;
      });
    },

    async commit(reservationId) {
      return withInventoryLock([`reservation:${reservationId}`], async () => {
        const existing = phase4Store.reservations.get(reservationId);
        if (!existing) throw new Error("Reservation not found");
        if (existing.status !== ("ACTIVE" as any)) return existing; // idempotent — already committed/released
        setReserved(existing.sourceType as any, existing.sourceId, -existing.quantityReserved);
        const updated = { ...existing, status: "COMMITTED" as any };
        phase4Store.reservations.set(reservationId, updated);
        return updated;
      });
    },

    async release(reservationId, _reason) {
      return withInventoryLock([`reservation:${reservationId}`], async () => {
        const existing = phase4Store.reservations.get(reservationId);
        if (!existing) throw new Error("Reservation not found");
        if (existing.status !== ("ACTIVE" as any)) return existing; // exactly-once: no-op on retry
        setReserved(existing.sourceType as any, existing.sourceId, -existing.quantityReserved);
        setAvailable(existing.sourceType as any, existing.sourceId, existing.quantityReserved);
        const nextStatus = _reason === "EXPIRED" ? "EXPIRED" : "RELEASED";
        const updated = { ...existing, status: nextStatus as any };
        phase4Store.reservations.set(reservationId, updated);
        return updated;
      });
    },

    async reverseCommitted(reservationId) {
      return withInventoryLock([`reservation:${reservationId}`], async () => {
        const existing = phase4Store.reservations.get(reservationId);
        if (!existing) throw new Error("Reservation not found");
        if (existing.status !== ("COMMITTED" as any)) return existing; // exactly-once, only reverses a committed row
        setAvailable(existing.sourceType as any, existing.sourceId, existing.quantityReserved);
        const updated = { ...existing, status: "RELEASED" as any };
        phase4Store.reservations.set(reservationId, updated);
        return updated;
      });
    },

    async findById(reservationId) {
      return phase4Store.reservations.get(reservationId) || null;
    },

    async findByOrderItemId(orderItemId) {
      return Array.from(phase4Store.reservations.values()).find((r) => r.orderItemId === orderItemId) || null;
    },

    async listByOrderId(orderId) {
      return Array.from(phase4Store.reservations.values()).filter((r) => r.orderId === orderId);
    },

    async attachOrder(reservationId, orderId) {
      const existing = phase4Store.reservations.get(reservationId);
      if (!existing) throw new Error("Reservation not found");
      const updated = { ...existing, orderId };
      phase4Store.reservations.set(reservationId, updated);
      return updated;
    },
  };
}

// ---------------------------------------------------------------------------
// CreditHoldRepository — hold total + exactly-once per-suborder allocation
// ---------------------------------------------------------------------------

export function createCreditHoldRepository(store: Phase4Store): CreditHoldRepository {
  return {
    async sumActiveForPharmacy(pharmacyId) {
      return Array.from(store.creditHolds.values())
        .filter((h) => h.pharmacyId === pharmacyId && (h.status === ("ACTIVE" as any) || h.status === ("PARTIALLY_RELEASED" as any)))
        .reduce((sum, h) => sum + h.amount, 0);
    },

    async createHoldWithAllocations(input) {
      return withInventoryLock([`credit:${input.pharmacyId}`], async () => {
        const activeSum = Array.from(store.creditHolds.values())
          .filter((h) => h.pharmacyId === input.pharmacyId && (h.status === ("ACTIVE" as any) || h.status === ("PARTIALLY_RELEASED" as any)))
          .reduce((sum, h) => sum + h.amount, 0);
        if (activeSum + input.amount > input.availableCreditLimit) {
          throw new InsufficientCreditError();
        }
        const hold: CreditHoldRecord = {
          id: id("hold"),
          pharmacyId: input.pharmacyId,
          parentOrderId: input.parentOrderId,
          amount: input.amount,
          status: "ACTIVE" as any,
        };
        store.creditHolds.set(hold.id, hold);
        for (const alloc of input.allocations) {
          const record: CreditHoldAllocationRecord = {
            id: id("halloc"),
            creditHoldId: hold.id,
            orderId: alloc.orderId,
            amount: alloc.amount,
            status: "ALLOCATED" as any,
          };
          store.creditHoldAllocations.set(record.id, record);
        }
        return hold;
      });
    },

    async consumeAllocation(orderId) {
      return withInventoryLock([`credit-alloc:${orderId}`], async () => {
        const alloc = Array.from(store.creditHoldAllocations.values()).find((a) => a.orderId === orderId);
        if (!alloc) throw new Error("Credit hold allocation not found for order");
        if (alloc.status !== ("ALLOCATED" as any)) return alloc; // exactly-once
        const updated = { ...alloc, status: "CONSUMED" as any };
        store.creditHoldAllocations.set(alloc.id, updated);
        recalcHoldStatus(store, alloc.creditHoldId);
        return updated;
      });
    },

    async releaseAllocation(orderId) {
      return withInventoryLock([`credit-alloc:${orderId}`], async () => {
        const alloc = Array.from(store.creditHoldAllocations.values()).find((a) => a.orderId === orderId);
        if (!alloc) throw new Error("Credit hold allocation not found for order");
        if (alloc.status !== ("ALLOCATED" as any)) return alloc; // exactly-once
        const updated = { ...alloc, status: "RELEASED" as any };
        store.creditHoldAllocations.set(alloc.id, updated);
        recalcHoldStatus(store, alloc.creditHoldId);
        return updated;
      });
    },

    async findByParentOrderId(parentOrderId) {
      return Array.from(store.creditHolds.values()).find((h) => h.parentOrderId === parentOrderId) || null;
    },
  };
}

function recalcHoldStatus(store: Phase4Store, creditHoldId: string) {
  const hold = store.creditHolds.get(creditHoldId);
  if (!hold) return;
  const allocations = Array.from(store.creditHoldAllocations.values()).filter((a) => a.creditHoldId === creditHoldId);
  const allResolved = allocations.every((a) => a.status !== ("ALLOCATED" as any));
  const anyConsumed = allocations.some((a) => a.status === ("CONSUMED" as any));
  const anyReleased = allocations.some((a) => a.status === ("RELEASED" as any));
  let status = hold.status;
  if (allResolved) {
    status = anyConsumed && anyReleased ? ("PARTIALLY_RELEASED" as any) : anyConsumed ? ("CONSUMED" as any) : ("RELEASED" as any);
  } else if (anyConsumed || anyReleased) {
    status = "PARTIALLY_RELEASED" as any;
  }
  store.creditHolds.set(creditHoldId, { ...hold, status });
}

// ---------------------------------------------------------------------------
// SourcingDecisionLogRepository
// ---------------------------------------------------------------------------

export function createSourcingDecisionLogRepository(store: Phase4Store): SourcingDecisionLogRepository {
  return {
    async record(input) {
      store.sourcingLogs.push({ id: id("slog"), createdAt: new Date(), ...input });
    },
    async listForParent(parentOrderId) {
      return store.sourcingLogs.filter((l) => l.parentOrderId === parentOrderId);
    },
  };
}

// ---------------------------------------------------------------------------
// B2BOrderRepository
// ---------------------------------------------------------------------------

function deriveParentStatus(suborders: SuborderRecord[]): string {
  if (suborders.length === 0) return "PENDING";
  const statuses = suborders.map((s) => s.status);
  if (statuses.every((s) => s === "DELIVERED")) return "DELIVERED";
  if (statuses.every((s) => s === "CANCELLED")) return "CANCELLED";
  if (statuses.every((s) => s === "REJECTED")) return "REJECTED";
  if (statuses.every((s) => s === "SHIPPED" || s === "DELIVERED")) return "SHIPPED";
  if (statuses.every((s) => s === "READY_FOR_DISPATCH" || s === "SHIPPED" || s === "DELIVERED")) return "READY_FOR_DISPATCH";
  if (statuses.some((s) => s === "REJECTED" || s === "CANCELLED") && statuses.some((s) => !["REJECTED", "CANCELLED"].includes(s)))
    return "PARTIALLY_FULFILLED";
  if (statuses.every((s) => s === "PENDING_SUPPLIER_ACCEPTANCE")) return "PENDING";
  if (statuses.some((s) => ["PROCESSING", "ALLOCATED"].includes(s))) return "PROCESSING";
  return "CONFIRMED";
}

export function createB2BOrderRepository(store: Phase4Store): B2BOrderRepository {
  function toParentRecord(id: string): ParentOrderRecord {
    const parent = store.parentOrders.get(id);
    if (!parent) throw new Error("Parent order not found");
    const suborders = Array.from(store.suborders.values()).filter((s) => s.parentOrderId === id);
    return { ...parent, suborders };
  }

  async function recalculateParentStatus(parentOrderId: string): Promise<ParentOrderRecord> {
    const parent = store.parentOrders.get(parentOrderId);
    if (!parent) throw new Error("Parent order not found");
    const suborders = Array.from(store.suborders.values()).filter((s) => s.parentOrderId === parentOrderId);
    const status = deriveParentStatus(suborders) as any;
    const updated = { ...parent, status };
    store.parentOrders.set(parentOrderId, updated);
    return { ...updated, suborders };
  }

  return {
    async createParentOrder(input) {
      store.orderCounter.n += 1;
      const parentId = id("porder");
      const now = new Date();
      const parent: ParentOrderRecord = {
        id: parentId,
        orderNumber: `PORD-${String(store.orderCounter.n).padStart(6, "0")}`,
        pharmacyId: input.pharmacyId,
        placedById: input.placedById,
        status: "PENDING" as any,
        grandTotal: input.grandTotal,
        clientRequestId: input.clientRequestId,
        createdAt: now,
        suborders: [],
      };
      store.parentOrders.set(parentId, parent);

      for (const sub of input.suborders) {
        const orderId = id("order");
        const items: OrderItemRecord[] = sub.items.map((it) => ({
          id: id("oitem"),
          orderId,
          medicineId: it.medicineId,
          orderedQty: it.orderedQty,
          looseUnitsBilled: it.looseUnitsBilled,
          unitTradePrice: it.unitTradePrice,
          netItemTotal: it.netItemTotal,
        }));
        const suborder: SuborderRecord = {
          id: orderId,
          orderNumber: `ORD-${String(store.orderCounter.n).padStart(6, "0")}-${items.length ? items[0].medicineId.slice(-4) : "X"}`,
          pharmacyId: input.pharmacyId,
          depotId: sub.depotId || null,
          companyId: sub.companyId || null,
          supplierType: sub.supplierType,
          parentOrderId: parentId,
          placedById: input.placedById,
          status: "PENDING_SUPPLIER_ACCEPTANCE" as any,
          netPayableAmount: sub.netPayableAmount,
          grossAmount: sub.grossAmount,
          supplierAcceptedAt: null,
          supplierRejectedAt: null,
          rejectionReason: null,
          createdAt: now,
          updatedAt: now,
          items,
        };
        store.suborders.set(orderId, suborder);
      }

      return toParentRecord(parentId);
    },

    async findParentByClientRequestId(clientRequestId) {
      const parent = Array.from(store.parentOrders.values()).find((p) => p.clientRequestId === clientRequestId);
      return parent ? toParentRecord(parent.id) : null;
    },

    async findParentById(parentId) {
      try {
        return toParentRecord(parentId);
      } catch {
        return null;
      }
    },

    async listParentsForPharmacy(pharmacyId) {
      return Array.from(store.parentOrders.values())
        .filter((p) => p.pharmacyId === pharmacyId)
        .map((p) => toParentRecord(p.id));
    },

    async listAllParents(filter) {
      return Array.from(store.parentOrders.values())
        .filter((p) => !filter?.pharmacyId || p.pharmacyId === filter.pharmacyId)
        .map((p) => toParentRecord(p.id));
    },

    async findSuborderById(orderId) {
      return store.suborders.get(orderId) || null;
    },

    async listSubordersForCompany(companyId, filter) {
      return Array.from(store.suborders.values()).filter(
        (s) => s.companyId === companyId && (!filter?.status || s.status === filter.status)
      );
    },

    async listSubordersForDepot(depotId, filter) {
      return Array.from(store.suborders.values()).filter(
        (s) => s.depotId === depotId && (!filter?.status || s.status === filter.status)
      );
    },

    async listAllSuborders(filter) {
      return Array.from(store.suborders.values()).filter(
        (s) => (!filter?.companyId || s.companyId === filter.companyId) && (!filter?.depotId || s.depotId === filter.depotId)
      );
    },

    async updateSuborderStatus(orderId, status, extra) {
      const existing = store.suborders.get(orderId);
      if (!existing) throw new Error("Suborder not found");
      const now = new Date();
      const updated: SuborderRecord = {
        ...existing,
        status,
        updatedAt: now,
        supplierAcceptedAt: status === ("PROCESSING" as any) ? now : existing.supplierAcceptedAt,
        supplierRejectedAt: status === ("REJECTED" as any) ? now : existing.supplierRejectedAt,
        rejectionReason: extra?.rejectionReason ?? existing.rejectionReason,
      };
      store.suborders.set(orderId, updated);
      if (updated.parentOrderId) await recalculateParentStatus(updated.parentOrderId);
      return updated;
    },

    recalculateParentStatus,
  };
}

// ---------------------------------------------------------------------------
// InvoiceRepository / LedgerRepository — first real write path for these
// existing-but-previously-unused Prisma models.
// ---------------------------------------------------------------------------

export function createInvoiceRepository(store: Phase4Store): InvoiceRepository {
  let counter = 0;
  return {
    async createForSuborder(input) {
      counter += 1;
      const record: InvoiceRecord = {
        id: id("inv"),
        invoiceNumber: `INV-P4-${String(counter).padStart(6, "0")}`,
        orderId: input.orderId,
        pharmacyId: input.pharmacyId,
        netPayable: input.netPayable,
        dueDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
      };
      store.invoices.set(record.id, record);
      return record;
    },
  };
}

export function createLedgerRepository(store: Phase4Store): LedgerRepository {
  let counter = 0;
  function write(input: { pharmacyId: string; orderId: string; transactionType: string; amount: number; previousBalance: number }): LedgerTransactionRecord {
    counter += 1;
    const record: LedgerTransactionRecord = {
      id: id("ledg"),
      pharmacyId: input.pharmacyId,
      orderId: input.orderId,
      transactionType: input.transactionType,
      amount: input.amount,
      previousBalance: input.previousBalance,
      newBalance: input.previousBalance + input.amount,
      referenceNumber: `LEDG-P4-${String(counter).padStart(6, "0")}`,
    };
    store.ledgerTransactions.set(record.id, record);
    return record;
  }
  return {
    async createDebit(input) {
      return write({ pharmacyId: input.pharmacyId, orderId: input.orderId, transactionType: "INVOICE_DEBIT", amount: input.amount, previousBalance: input.previousBalance });
    },
    async createAdjustment(input) {
      return write({ pharmacyId: input.pharmacyId, orderId: input.orderId, transactionType: "ADJUSTMENT", amount: -input.amount, previousBalance: input.previousBalance });
    },
  };
}

export function createAuditLogRepository(store: Phase4Store): AuditLogRepository {
  return {
    async record(input) {
      store.auditLog.push({ id: id("audit"), createdAt: new Date(), metadata: input.metadata ?? null, ...input });
    },
  };
}
