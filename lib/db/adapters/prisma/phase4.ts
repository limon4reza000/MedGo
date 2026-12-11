/**
 * Phase 4 Prisma-backed repositories. Same interfaces as
 * lib/db/adapters/memory/phase4.ts. Reservation/commit/release use
 * prisma.$transaction + atomic conditional updateMany (gte check) exactly
 * like Phase 3's established pattern — no process-local mutex.
 */

import { PrismaClient } from "@prisma/client";
import { InsufficientStockError, InsufficientCreditError } from "../../errors";
import type {
  MoqRuleRepository,
  DepotMarginRuleRepository,
  DepotSellingPriceRepository,
  B2BOrderRepository,
  ParentOrderRecord,
  SuborderRecord,
  SourcingDecisionLogRepository,
  ReservationRepository,
  ReservationRecord,
  CreditHoldRepository,
  InvoiceRepository,
  LedgerRepository,
  AuditLogRepository,
} from "../../repositories/types";

function toNum(v: any): number {
  return v === null || v === undefined ? v : Number(v);
}

export function createMoqRuleRepository(prisma: PrismaClient): MoqRuleRepository {
  return {
    create: (input) => prisma.moqRule.create({ data: input as any }).then((r: any) => ({ ...r, minOrderAmount: toNum(r.minOrderAmount) })) as any,
    update: (id, patch) => prisma.moqRule.update({ where: { id }, data: patch as any }) as any,
    findById: (id) => prisma.moqRule.findUnique({ where: { id } }) as any,
    async findApplicable(companyId, medicineId, channel) {
      const specific = await prisma.moqRule.findFirst({
        where: { companyId, medicineId, isActive: true, ...(channel ? { OR: [{ channel }, { channel: null }] } : {}) },
      });
      if (specific) return specific as any;
      return prisma.moqRule.findFirst({
        where: { companyId, medicineId: null, isActive: true, ...(channel ? { OR: [{ channel }, { channel: null }] } : {}) },
      }) as any;
    },
    listForCompany: (companyId) => prisma.moqRule.findMany({ where: { companyId } }) as any,
  };
}

export function createDepotMarginRuleRepository(prisma: PrismaClient): DepotMarginRuleRepository {
  return {
    create: (input) => prisma.depotMarginRule.create({ data: input as any }) as any,
    update: (id, patch) => prisma.depotMarginRule.update({ where: { id }, data: patch as any }) as any,
    async findApplicable(depotId, companyId) {
      const specific = await prisma.depotMarginRule.findFirst({ where: { depotId, companyId, isActive: true } });
      if (specific) return specific as any;
      return prisma.depotMarginRule.findFirst({ where: { depotId, companyId: null, isActive: true } }) as any;
    },
    listForDepot: (depotId) => prisma.depotMarginRule.findMany({ where: { depotId } }) as any,
  };
}

export function createDepotSellingPriceRepository(prisma: PrismaClient): DepotSellingPriceRepository {
  return {
    create: (input) => prisma.depotSellingPrice.create({ data: input as any }) as any,
    update: (id, patch) => prisma.depotSellingPrice.update({ where: { id }, data: patch as any }) as any,
    findById: (id) => prisma.depotSellingPrice.findUnique({ where: { id } }) as any,
    async listActiveForMedicine(medicineId, depotId) {
      const now = new Date();
      return prisma.depotSellingPrice.findMany({
        where: {
          medicineId,
          isActive: true,
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
          ...(depotId ? { depotId } : {}),
        },
      }) as any;
    },
    listForDepot: (depotId) => prisma.depotSellingPrice.findMany({ where: { depotId } }) as any,
  };
}

export function createSourcingDecisionLogRepository(prisma: PrismaClient): SourcingDecisionLogRepository {
  return {
    async record(input) {
      await prisma.sourcingDecisionLog.create({
        data: {
          parentOrderId: input.parentOrderId,
          medicineId: input.medicineId,
          selectedSourceType: input.selectedSourceType,
          selectedSourceId: input.selectedSourceId,
          reason: input.reason,
          alternativesConsidered: input.alternativesConsidered as any,
        },
      });
    },
    listForParent: (parentOrderId) => prisma.sourcingDecisionLog.findMany({ where: { parentOrderId } }) as any,
  };
}

export function createReservationRepository(prisma: PrismaClient): ReservationRepository {
  async function applyAvailableDelta(tx: any, sourceType: "COMPANY_WAREHOUSE" | "DEPOT", sourceId: string, deltaAvailable: number, deltaReserved: number, requireAvailable?: number) {
    if (sourceType === "COMPANY_WAREHOUSE") {
      if (requireAvailable !== undefined) {
        const res = await tx.companyWarehouseStock.updateMany({
          where: { id: sourceId, availableUnits: { gte: requireAvailable } },
          data: { availableUnits: { increment: deltaAvailable }, reservedUnits: { increment: deltaReserved } },
        });
        if (res.count !== 1) throw new InsufficientStockError();
      } else {
        await tx.companyWarehouseStock.update({
          where: { id: sourceId },
          data: { availableUnits: { increment: deltaAvailable }, reservedUnits: { increment: deltaReserved } },
        });
      }
    } else {
      if (requireAvailable !== undefined) {
        const res = await tx.batch.updateMany({
          where: { id: sourceId, availableLooseUnits: { gte: requireAvailable } },
          data: { availableLooseUnits: { increment: deltaAvailable }, reservedLooseUnits: { increment: deltaReserved } },
        });
        if (res.count !== 1) throw new InsufficientStockError();
      } else {
        await tx.batch.update({
          where: { id: sourceId },
          data: { availableLooseUnits: { increment: deltaAvailable }, reservedLooseUnits: { increment: deltaReserved } },
        });
      }
    }
  }

  return {
    async reserve(input) {
      const existing = await prisma.stockReservation.findUnique({ where: { lockToken: input.lockToken } });
      if (existing) return existing as unknown as ReservationRecord;

      return prisma.$transaction(async (tx) => {
        await applyAvailableDelta(tx, input.sourceType as any, input.sourceId, -input.quantity, input.quantity, input.quantity);
        const record = await tx.stockReservation.create({
          data: {
            lockToken: input.lockToken,
            orderItemId: input.orderItemId,
            medicineId: input.medicineId,
            sourceType: input.sourceType as any,
            sourceId: input.sourceId,
            batchId: input.sourceType === ("DEPOT" as any) ? input.sourceId : undefined,
            quantityReserved: input.quantity,
            status: "ACTIVE",
            expiresAt: input.expiresAt,
          },
        });
        return record as unknown as ReservationRecord;
      });
    },

    async commit(reservationId) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.stockReservation.findUnique({ where: { id: reservationId } });
        if (!existing) throw new Error("Reservation not found");
        if (existing.status !== "ACTIVE") return existing as unknown as ReservationRecord;
        await applyAvailableDelta(tx, existing.sourceType as any, existing.sourceId!, 0, -existing.quantityReserved);
        return tx.stockReservation.update({ where: { id: reservationId }, data: { status: "COMMITTED" } }) as any;
      });
    },

    async release(reservationId, reason) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.stockReservation.findUnique({ where: { id: reservationId } });
        if (!existing) throw new Error("Reservation not found");
        if (existing.status !== "ACTIVE") return existing as unknown as ReservationRecord;
        await applyAvailableDelta(tx, existing.sourceType as any, existing.sourceId!, existing.quantityReserved, -existing.quantityReserved);
        const nextStatus = reason === "EXPIRED" ? "EXPIRED" : "RELEASED";
        return tx.stockReservation.update({ where: { id: reservationId }, data: { status: nextStatus } }) as any;
      });
    },

    async reverseCommitted(reservationId) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.stockReservation.findUnique({ where: { id: reservationId } });
        if (!existing) throw new Error("Reservation not found");
        if (existing.status !== "COMMITTED") return existing as unknown as ReservationRecord;
        await applyAvailableDelta(tx, existing.sourceType as any, existing.sourceId!, existing.quantityReserved, 0);
        return tx.stockReservation.update({ where: { id: reservationId }, data: { status: "RELEASED" } }) as any;
      });
    },

    findById: (id) => prisma.stockReservation.findUnique({ where: { id } }) as any,
    findByOrderItemId: (orderItemId) => prisma.stockReservation.findFirst({ where: { orderItemId } }) as any,
    listByOrderId: (orderId) => prisma.stockReservation.findMany({ where: { orderId } }) as any,
    attachOrder: (reservationId, orderId) => prisma.stockReservation.update({ where: { id: reservationId }, data: { orderId } }) as any,
  };
}

export function createCreditHoldRepository(prisma: PrismaClient): CreditHoldRepository {
  return {
    async sumActiveForPharmacy(pharmacyId) {
      const holds = await prisma.creditHold.findMany({
        where: { pharmacyId, status: { in: ["ACTIVE", "PARTIALLY_RELEASED"] } },
      });
      return holds.reduce((sum, h) => sum + Number(h.amount), 0);
    },
    async createHoldWithAllocations(input) {
      return prisma.$transaction(async (tx) => {
        // Re-read inside the transaction (not the caller's earlier,
        // possibly-stale read) so the check and the write are as atomic as
        // the transaction's isolation level allows — best-effort without a
        // live database to verify true serialization against; see
        // docs/IMPLEMENTATION_AUDIT.md's Phase 4 known-limitations note.
        const holds = await tx.creditHold.findMany({
          where: { pharmacyId: input.pharmacyId, status: { in: ["ACTIVE", "PARTIALLY_RELEASED"] } },
        });
        const activeSum = holds.reduce((sum, h) => sum + Number(h.amount), 0);
        if (activeSum + input.amount > input.availableCreditLimit) {
          throw new InsufficientCreditError();
        }
        const hold = await tx.creditHold.create({
          data: { pharmacyId: input.pharmacyId, parentOrderId: input.parentOrderId, amount: input.amount, status: "ACTIVE" },
        });
        for (const alloc of input.allocations) {
          await tx.creditHoldAllocation.create({
            data: { creditHoldId: hold.id, orderId: alloc.orderId, amount: alloc.amount, status: "ALLOCATED" },
          });
        }
        return hold as any;
      });
    },
    async consumeAllocation(orderId) {
      return prisma.$transaction(async (tx) => {
        const alloc = await tx.creditHoldAllocation.findUnique({ where: { orderId } });
        if (!alloc) throw new Error("Credit hold allocation not found for order");
        if (alloc.status !== "ALLOCATED") return alloc as any;
        const updated = await tx.creditHoldAllocation.update({ where: { id: alloc.id }, data: { status: "CONSUMED" } });
        await recalcHoldStatus(tx, alloc.creditHoldId);
        return updated as any;
      });
    },
    async releaseAllocation(orderId) {
      return prisma.$transaction(async (tx) => {
        const alloc = await tx.creditHoldAllocation.findUnique({ where: { orderId } });
        if (!alloc) throw new Error("Credit hold allocation not found for order");
        if (alloc.status !== "ALLOCATED") return alloc as any;
        const updated = await tx.creditHoldAllocation.update({ where: { id: alloc.id }, data: { status: "RELEASED" } });
        await recalcHoldStatus(tx, alloc.creditHoldId);
        return updated as any;
      });
    },
    findByParentOrderId: (parentOrderId) => prisma.creditHold.findUnique({ where: { parentOrderId } }) as any,
  };
}

async function recalcHoldStatus(tx: any, creditHoldId: string) {
  const allocations = await tx.creditHoldAllocation.findMany({ where: { creditHoldId } });
  const allResolved = allocations.every((a: any) => a.status !== "ALLOCATED");
  const anyConsumed = allocations.some((a: any) => a.status === "CONSUMED");
  const anyReleased = allocations.some((a: any) => a.status === "RELEASED");
  let status = "ACTIVE";
  if (allResolved) {
    status = anyConsumed && anyReleased ? "PARTIALLY_RELEASED" : anyConsumed ? "CONSUMED" : "RELEASED";
  } else if (anyConsumed || anyReleased) {
    status = "PARTIALLY_RELEASED";
  }
  await tx.creditHold.update({ where: { id: creditHoldId }, data: { status } });
}

function deriveParentStatus(suborders: { status: string }[]): string {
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

export function createB2BOrderRepository(prisma: PrismaClient): B2BOrderRepository {
  async function toParentRecord(id: string): Promise<ParentOrderRecord> {
    const parent = await prisma.parentOrder.findUnique({ where: { id }, include: { suborders: { include: { items: true } } } });
    if (!parent) throw new Error("Parent order not found");
    return {
      id: parent.id,
      orderNumber: parent.orderNumber,
      pharmacyId: parent.pharmacyId,
      placedById: parent.placedById,
      status: parent.status,
      grandTotal: toNum(parent.grandTotal),
      clientRequestId: parent.clientRequestId,
      createdAt: parent.createdAt,
      suborders: parent.suborders.map(toSuborderRecord),
    } as any;
  }

  function toSuborderRecord(o: any): SuborderRecord {
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      pharmacyId: o.pharmacyId,
      depotId: o.depotId,
      companyId: o.companyId,
      supplierType: o.supplierType,
      parentOrderId: o.parentOrderId,
      placedById: o.placedById,
      status: o.status,
      netPayableAmount: toNum(o.netPayableAmount),
      grossAmount: toNum(o.grossAmount),
      supplierAcceptedAt: o.supplierAcceptedAt,
      supplierRejectedAt: o.supplierRejectedAt,
      rejectionReason: o.rejectionReason,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
      items: (o.items || []).map((it: any) => ({
        id: it.id,
        orderId: it.orderId,
        medicineId: it.medicineId,
        orderedQty: it.orderedQty,
        looseUnitsBilled: it.looseUnitsBilled,
        unitTradePrice: toNum(it.unitTradePrice),
        netItemTotal: toNum(it.netItemTotal),
      })),
    } as any;
  }

  async function recalculateParentStatus(parentOrderId: string): Promise<ParentOrderRecord> {
    const suborders = await prisma.order.findMany({ where: { parentOrderId } });
    const status = deriveParentStatus(suborders as any) as any;
    await prisma.parentOrder.update({ where: { id: parentOrderId }, data: { status } });
    return toParentRecord(parentOrderId);
  }

  return {
    async createParentOrder(input) {
      const count = await prisma.parentOrder.count();
      return prisma.$transaction(async (tx) => {
        const parent = await tx.parentOrder.create({
          data: {
            orderNumber: `PORD-${String(count + 1).padStart(6, "0")}`,
            pharmacyId: input.pharmacyId,
            placedById: input.placedById,
            status: "PENDING",
            grandTotal: input.grandTotal,
            clientRequestId: input.clientRequestId,
          },
        });
        for (const sub of input.suborders) {
          await tx.order.create({
            data: {
              orderNumber: `ORD-${parent.orderNumber}-${Math.random().toString(16).slice(2, 8)}`,
              pharmacyId: input.pharmacyId,
              depotId: sub.depotId || null,
              companyId: sub.companyId || null,
              supplierType: sub.supplierType,
              parentOrderId: parent.id,
              placedById: input.placedById,
              status: "PENDING_SUPPLIER_ACCEPTANCE",
              grossAmount: sub.grossAmount,
              netPayableAmount: sub.netPayableAmount,
              items: {
                create: sub.items.map((it) => ({
                  medicineId: it.medicineId,
                  orderedUnit: "PIECE",
                  orderedQty: it.orderedQty,
                  looseUnitsBilled: it.looseUnitsBilled,
                  totalUnitsAllocated: it.looseUnitsBilled,
                  unitTradePrice: it.unitTradePrice,
                  grossPrice: it.netItemTotal,
                  netItemTotal: it.netItemTotal,
                })),
              },
            },
          });
        }
        return toParentRecord(parent.id);
      });
    },

    async findParentByClientRequestId(clientRequestId) {
      const parent = await prisma.parentOrder.findUnique({ where: { clientRequestId } });
      return parent ? toParentRecord(parent.id) : null;
    },

    async findParentById(id) {
      try {
        return await toParentRecord(id);
      } catch {
        return null;
      }
    },

    async listParentsForPharmacy(pharmacyId) {
      const parents = await prisma.parentOrder.findMany({ where: { pharmacyId } });
      return Promise.all(parents.map((p) => toParentRecord(p.id)));
    },

    async listAllParents(filter) {
      const parents = await prisma.parentOrder.findMany({ where: filter?.pharmacyId ? { pharmacyId: filter.pharmacyId } : undefined });
      return Promise.all(parents.map((p) => toParentRecord(p.id)));
    },

    findSuborderById: (id) => prisma.order.findUnique({ where: { id }, include: { items: true } }).then((o) => (o ? toSuborderRecord(o) : null)),

    async listSubordersForCompany(companyId, filter) {
      const list = await prisma.order.findMany({ where: { companyId, ...(filter?.status ? { status: filter.status } : {}) }, include: { items: true } });
      return list.map(toSuborderRecord);
    },

    async listSubordersForDepot(depotId, filter) {
      const list = await prisma.order.findMany({ where: { depotId, ...(filter?.status ? { status: filter.status } : {}) }, include: { items: true } });
      return list.map(toSuborderRecord);
    },

    async listAllSuborders(filter) {
      const list = await prisma.order.findMany({
        where: { ...(filter?.companyId ? { companyId: filter.companyId } : {}), ...(filter?.depotId ? { depotId: filter.depotId } : {}) },
        include: { items: true },
      });
      return list.map(toSuborderRecord);
    },

    async updateSuborderStatus(id, status, extra) {
      const now = new Date();
      const data: any = { status, updatedAt: now };
      if (status === "PROCESSING") data.supplierAcceptedAt = now;
      if (status === "REJECTED") {
        data.supplierRejectedAt = now;
        data.rejectionReason = extra?.rejectionReason ?? null;
      }
      const updated = await prisma.order.update({ where: { id }, data, include: { items: true } });
      if (updated.parentOrderId) await recalculateParentStatus(updated.parentOrderId);
      return toSuborderRecord(updated);
    },

    recalculateParentStatus,
  };
}

export function createInvoiceRepository(prisma: PrismaClient): InvoiceRepository {
  return {
    async createForSuborder(input) {
      const count = await prisma.invoice.count();
      const invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: `INV-P4-${String(count + 1).padStart(6, "0")}`,
          orderId: input.orderId,
          pharmacyId: input.pharmacyId,
          companyName: input.companyName,
          totalGross: input.netPayable,
          discountTotal: 0,
          vatTotal: 0,
          netPayable: input.netPayable,
          status: "UNPAID",
          dueDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
        },
      });
      return { ...invoice, netPayable: toNum(invoice.netPayable) } as any;
    },
  };
}

export function createLedgerRepository(prisma: PrismaClient): LedgerRepository {
  async function write(input: { pharmacyId: string; orderId: string; transactionType: "INVOICE_DEBIT" | "ADJUSTMENT"; amount: number; previousBalance: number }) {
    const count = await prisma.ledgerTransaction.count();
    const record = await prisma.ledgerTransaction.create({
      data: {
        pharmacyId: input.pharmacyId,
        orderId: input.orderId,
        transactionType: input.transactionType,
        amount: input.amount,
        previousBalance: input.previousBalance,
        newBalance: input.previousBalance + input.amount,
        referenceNumber: `LEDG-P4-${String(count + 1).padStart(6, "0")}`,
      },
    });
    return { ...record, amount: toNum(record.amount), previousBalance: toNum(record.previousBalance), newBalance: toNum(record.newBalance) } as any;
  }
  return {
    createDebit: (input) => write({ pharmacyId: input.pharmacyId, orderId: input.orderId, transactionType: "INVOICE_DEBIT", amount: input.amount, previousBalance: input.previousBalance }),
    createAdjustment: (input) => write({ pharmacyId: input.pharmacyId, orderId: input.orderId, transactionType: "ADJUSTMENT", amount: -input.amount, previousBalance: input.previousBalance }),
  };
}

export function createAuditLogRepository(prisma: PrismaClient): AuditLogRepository {
  return {
    async record(input) {
      await prisma.auditLog.create({
        data: { userId: input.userId, action: input.action, resource: input.resource, metadata: input.metadata as any },
      });
    },
  };
}
