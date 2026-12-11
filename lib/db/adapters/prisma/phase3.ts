/**
 * Phase 3 Prisma-backed repositories. Implements the exact same interfaces
 * as lib/db/adapters/memory/phase3.ts so route handlers/tests written
 * against the contract work unchanged against either adapter.
 *
 * Concurrency strategy (per the approved plan): NO process-local mutex here
 * — every counter mutation runs inside prisma.$transaction, and any
 * decrement that must never go negative uses an atomic conditional
 * updateMany (`where: { ..., field: { gte: qty } }`, then checking
 * `count === 1`) rather than a read-then-write race.
 */

import { PrismaClient } from "@prisma/client";
import {
  AuthorizationNotApprovedError,
  InsufficientStockError,
  NoPendingTransferError,
  ShortReceiptReasonRequiredError,
} from "../../errors";
import type {
  ProductRecord,
  ProductRepository,
  ProductRevisionRecord,
  WholesalePriceRepository,
  CompanyWarehouseRepository,
  CompanyWarehouseStockRecord,
  DepotInventoryRepository,
  DepotBatchView,
  InventoryMovementRepository,
} from "../../repositories/types";

function toProductRecord(m: any): ProductRecord {
  return {
    id: m.id,
    code: m.code,
    companyId: m.companyId,
    brandName: m.brandName,
    genericName: m.genericName,
    dosageForm: m.dosageForm,
    strength: m.strength,
    manufacturer: m.manufacturer,
    description: m.description,
    piecesPerStrip: m.piecesPerStrip,
    stripsPerBox: m.stripsPerBox,
    mrpPerPiece: Number(m.mrpPerPiece),
    tradePricePerPiece: Number(m.tradePricePerPiece),
    approvalStatus: m.approvalStatus,
    currentRevisionId: m.currentRevisionId,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

function toBatchView(b: any): DepotBatchView {
  return {
    id: b.id,
    depotId: b.depotId,
    medicineId: b.medicineId,
    batchNumber: b.batchNumber,
    expiryDate: b.expiryDate,
    availableLooseUnits: b.availableLooseUnits,
    reservedLooseUnits: b.reservedLooseUnits,
    damagedLooseUnits: b.damagedLooseUnits,
    pendingReceiptLooseUnits: b.pendingReceiptLooseUnits,
    sourceCompanyId: b.sourceCompanyId,
    receiptConfirmedAt: b.receiptConfirmedAt,
    costPricePerPiece: Number(b.costPricePerPiece ?? 0),
  };
}

function toWarehouseRecord(s: any): CompanyWarehouseStockRecord {
  return {
    id: s.id,
    companyId: s.companyId,
    medicineId: s.medicineId,
    batchNumber: s.batchNumber,
    expiryDate: s.expiryDate,
    costPricePerUnit: Number(s.costPricePerUnit),
    availableUnits: s.availableUnits,
    reservedUnits: s.reservedUnits,
    damagedUnits: s.damagedUnits,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

export function createProductRepository(prisma: PrismaClient): ProductRepository {
  async function writeAudit(tx: any, medicineId: string, companyId: string, action: string, performedById: string, revisionId?: string | null, reason?: string) {
    await tx.productAudit.create({
      data: { medicineId, companyId, action, performedById, revisionId: revisionId ?? null, reason: reason ?? null },
    });
  }

  return {
    async createDraft(companyId, input, performedById) {
      return prisma.$transaction(async (tx) => {
        const count = await tx.medicine.count();
        const medicine = await tx.medicine.create({
          data: {
            code: `MED-P3-${String(count + 1).padStart(5, "0")}`,
            companyId,
            manufacturer: companyId,
            brandName: input.brandName,
            genericName: input.genericName,
            dosageForm: input.dosageForm as any,
            strength: input.strength,
            description: input.description ?? null,
            piecesPerStrip: input.piecesPerStrip,
            stripsPerBox: input.stripsPerBox,
            mrpPerPiece: 0,
            tradePricePerPiece: 0,
            approvalStatus: "DRAFT",
          },
        });
        const revision = await tx.productRevision.create({
          data: {
            medicineId: medicine.id,
            companyId,
            brandName: input.brandName,
            genericName: input.genericName,
            dosageForm: input.dosageForm as any,
            strength: input.strength,
            description: input.description ?? null,
            piecesPerStrip: input.piecesPerStrip,
            stripsPerBox: input.stripsPerBox,
            barcode: input.barcode ?? null,
            companySku: input.companySku ?? null,
            category: input.category ?? null,
            status: "DRAFT",
          },
        });
        await tx.medicine.update({ where: { id: medicine.id }, data: { currentRevisionId: revision.id } });
        await writeAudit(tx, medicine.id, companyId, "CREATED", performedById, revision.id);
        return { product: toProductRecord({ ...medicine, currentRevisionId: revision.id }), revision: revision as unknown as ProductRevisionRecord };
      });
    },

    async findById(id) {
      const m = await prisma.medicine.findUnique({ where: { id } });
      return m ? toProductRecord(m) : null;
    },

    async findByCompany(companyId) {
      const list = await prisma.medicine.findMany({ where: { companyId } });
      return list.map(toProductRecord);
    },

    async listPublished(filter) {
      const list = await prisma.medicine.findMany({
        where: { approvalStatus: "PUBLISHED", ...(filter?.companyId ? { companyId: filter.companyId } : {}) },
      });
      return list.map(toProductRecord);
    },

    async saveDraftEdit(medicineId, patch, performedById) {
      return prisma.$transaction(async (tx) => {
        const medicine = await tx.medicine.findUnique({ where: { id: medicineId } });
        if (!medicine) throw new Error("Product not found");
        let revision = medicine.currentRevisionId ? await tx.productRevision.findUnique({ where: { id: medicine.currentRevisionId } }) : null;
        if (!revision || !["DRAFT", "REJECTED"].includes(revision.status)) {
          const base = revision || medicine;
          revision = await tx.productRevision.create({
            data: {
              medicineId,
              companyId: medicine.companyId!,
              brandName: patch.brandName ?? base.brandName,
              genericName: patch.genericName ?? base.genericName,
              dosageForm: (patch.dosageForm ?? base.dosageForm) as any,
              strength: patch.strength ?? base.strength,
              description: patch.description ?? base.description,
              piecesPerStrip: patch.piecesPerStrip ?? base.piecesPerStrip,
              stripsPerBox: patch.stripsPerBox ?? base.stripsPerBox,
              barcode: patch.barcode ?? (base as any).barcode ?? null,
              companySku: patch.companySku ?? (base as any).companySku ?? null,
              category: patch.category ?? (base as any).category ?? null,
              status: "DRAFT",
            },
          });
        } else {
          revision = await tx.productRevision.update({ where: { id: revision.id }, data: patch as any });
        }
        const updatedMedicine = await tx.medicine.update({ where: { id: medicineId }, data: { currentRevisionId: revision.id } });
        await writeAudit(tx, medicineId, medicine.companyId!, "EDITED", performedById, revision.id);
        return { product: toProductRecord(updatedMedicine), revision: revision as unknown as ProductRevisionRecord };
      });
    },

    async submitForApproval(medicineId, performedById) {
      return prisma.$transaction(async (tx) => {
        const medicine = await tx.medicine.findUnique({ where: { id: medicineId } });
        if (!medicine?.currentRevisionId) throw new Error("No revision pending submission");
        const revision = await tx.productRevision.findUnique({ where: { id: medicine.currentRevisionId } });
        if (!revision || !["DRAFT", "REJECTED"].includes(revision.status)) {
          throw new Error("Only a DRAFT or REJECTED revision can be submitted");
        }
        const updatedRevision = await tx.productRevision.update({
          where: { id: revision.id },
          data: { status: "PENDING_APPROVAL", submittedById: performedById },
        });
        const updatedMedicine = await tx.medicine.update({
          where: { id: medicineId },
          data: { approvalStatus: medicine.approvalStatus === "PUBLISHED" ? "PUBLISHED" : "PENDING_APPROVAL" },
        });
        await writeAudit(tx, medicineId, medicine.companyId!, "SUBMITTED", performedById, revision.id);
        return { product: toProductRecord(updatedMedicine), revision: updatedRevision as unknown as ProductRevisionRecord };
      });
    },

    async applyReviewDecision(medicineId, decision, performedById, reason) {
      return prisma.$transaction(async (tx) => {
        const medicine = await tx.medicine.findUnique({ where: { id: medicineId } });
        if (!medicine?.currentRevisionId) throw new Error("No revision pending review");
        const revision = await tx.productRevision.findUnique({ where: { id: medicine.currentRevisionId } });
        if (!revision) throw new Error("Revision not found");
        if (revision.companyId !== medicine.companyId) {
          throw new Error("Revision/company ownership mismatch");
        }
        if (decision === "APPROVED") {
          const updatedMedicine = await tx.medicine.update({
            where: { id: medicineId },
            data: {
              brandName: revision.brandName,
              genericName: revision.genericName,
              dosageForm: revision.dosageForm,
              strength: revision.strength,
              description: revision.description,
              piecesPerStrip: revision.piecesPerStrip,
              stripsPerBox: revision.stripsPerBox,
              approvalStatus: "PUBLISHED",
              currentRevisionId: null,
            },
          });
          const updatedRevision = await tx.productRevision.update({
            where: { id: revision.id },
            data: { status: "APPROVED", decidedById: performedById, decidedAt: new Date() },
          });
          await writeAudit(tx, medicineId, medicine.companyId!, "APPROVED", performedById, revision.id, reason);
          return { product: toProductRecord(updatedMedicine), revision: updatedRevision as unknown as ProductRevisionRecord };
        } else {
          const updatedMedicine = await tx.medicine.update({
            where: { id: medicineId },
            data: { approvalStatus: medicine.approvalStatus === "PUBLISHED" ? "PUBLISHED" : "REJECTED", currentRevisionId: null },
          });
          const updatedRevision = await tx.productRevision.update({
            where: { id: revision.id },
            data: { status: "REJECTED", decidedById: performedById, decidedAt: new Date(), rejectionReason: reason ?? null },
          });
          await writeAudit(tx, medicineId, medicine.companyId!, "REJECTED", performedById, revision.id, reason);
          return { product: toProductRecord(updatedMedicine), revision: updatedRevision as unknown as ProductRevisionRecord };
        }
      });
    },

    async listPendingApproval() {
      const pendingRevisions = await prisma.productRevision.findMany({ where: { status: "PENDING_APPROVAL" } });
      const out: Array<{ product: ProductRecord; revision: ProductRevisionRecord }> = [];
      for (const revision of pendingRevisions) {
        const medicine = await prisma.medicine.findUnique({ where: { id: revision.medicineId } });
        if (medicine && medicine.currentRevisionId === revision.id) {
          out.push({ product: toProductRecord(medicine), revision: revision as unknown as ProductRevisionRecord });
        }
      }
      return out;
    },

    async getRevision(revisionId) {
      const r = await prisma.productRevision.findUnique({ where: { id: revisionId } });
      return (r as unknown as ProductRevisionRecord) || null;
    },

    async listRevisions(medicineId) {
      const list = await prisma.productRevision.findMany({ where: { medicineId }, orderBy: { createdAt: "desc" } });
      return list as unknown as ProductRevisionRecord[];
    },

    async listAudits(medicineId) {
      const list = await prisma.productAudit.findMany({ where: { medicineId }, orderBy: { createdAt: "desc" } });
      return list as any;
    },
  };
}

export function createWholesalePriceRepository(prisma: PrismaClient): WholesalePriceRepository {
  return {
    create: (input) => prisma.wholesalePrice.create({ data: input as any }) as any,
    update: (id, patch) => prisma.wholesalePrice.update({ where: { id }, data: patch as any }) as any,
    deactivate: (id) => prisma.wholesalePrice.update({ where: { id }, data: { isActive: false } }) as any,
    findById: (id) => prisma.wholesalePrice.findUnique({ where: { id } }) as any,
    async listActiveForMedicine(medicineId, channel) {
      const now = new Date();
      return prisma.wholesalePrice.findMany({
        where: {
          medicineId,
          isActive: true,
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
          ...(channel ? { channel } : {}),
        },
      }) as any;
    },
    listForCompany: (companyId) => prisma.wholesalePrice.findMany({ where: { companyId } }) as any,
  };
}

export function createCompanyWarehouseRepository(prisma: PrismaClient): CompanyWarehouseRepository {
  return {
    async receive(input) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.companyWarehouseStock.findUnique({
          where: { companyId_medicineId_batchNumber: { companyId: input.companyId, medicineId: input.medicineId, batchNumber: input.batchNumber } },
        });
        let record;
        if (existing) {
          record = await tx.companyWarehouseStock.update({ where: { id: existing.id }, data: { availableUnits: { increment: input.quantity } } });
        } else {
          record = await tx.companyWarehouseStock.create({
            data: {
              companyId: input.companyId,
              medicineId: input.medicineId,
              batchNumber: input.batchNumber,
              expiryDate: input.expiryDate,
              costPricePerUnit: input.costPricePerUnit,
              availableUnits: input.quantity,
            },
          });
        }
        await tx.inventoryMovement.create({
          data: {
            sourceType: "COMPANY_WAREHOUSE",
            sourceId: record.id,
            medicineId: input.medicineId,
            movementType: "RECEIPT",
            quantityDelta: input.quantity,
            balanceAfterAvailable: record.availableUnits,
            balanceAfterReserved: record.reservedUnits,
            balanceAfterDamaged: record.damagedUnits,
            balanceAfterPending: 0,
            performedById: input.performedById,
          },
        });
        return toWarehouseRecord(record);
      });
    },

    async adjust(input) {
      return prisma.$transaction(async (tx) => {
        let data: any;
        let movementType: string;
        let delta: number;
        if (input.kind === "DAMAGE") {
          const res = await tx.companyWarehouseStock.updateMany({
            where: { id: input.stockId, availableUnits: { gte: input.quantity } },
            data: { availableUnits: { decrement: input.quantity }, damagedUnits: { increment: input.quantity } },
          });
          if (res.count !== 1) throw new InsufficientStockError();
          movementType = "DAMAGE";
          delta = -input.quantity;
        } else if (input.kind === "EXPIRY_WRITE_OFF") {
          const res = await tx.companyWarehouseStock.updateMany({
            where: { id: input.stockId, availableUnits: { gte: input.quantity } },
            data: { availableUnits: { decrement: input.quantity } },
          });
          if (res.count !== 1) throw new InsufficientStockError();
          movementType = "EXPIRY_WRITE_OFF";
          delta = -input.quantity;
        } else {
          if (input.quantity < 0) {
            const res = await tx.companyWarehouseStock.updateMany({
              where: { id: input.stockId, availableUnits: { gte: -input.quantity } },
              data: { availableUnits: { increment: input.quantity } },
            });
            if (res.count !== 1) throw new InsufficientStockError();
          } else {
            await tx.companyWarehouseStock.update({ where: { id: input.stockId }, data: { availableUnits: { increment: input.quantity } } });
          }
          movementType = "ADJUSTMENT";
          delta = input.quantity;
        }
        const record = await tx.companyWarehouseStock.findUnique({ where: { id: input.stockId } });
        if (!record) throw new Error("Warehouse stock not found");
        await tx.inventoryMovement.create({
          data: {
            sourceType: "COMPANY_WAREHOUSE",
            sourceId: record.id,
            medicineId: record.medicineId,
            movementType: movementType as any,
            quantityDelta: delta,
            balanceAfterAvailable: record.availableUnits,
            balanceAfterReserved: record.reservedUnits,
            balanceAfterDamaged: record.damagedUnits,
            balanceAfterPending: 0,
            reason: input.reason,
            performedById: input.performedById,
          },
        });
        return toWarehouseRecord(record);
      });
    },

    async transfer(input) {
      const existingTransfer = await prisma.inventoryMovement.findFirst({
        where: { movementType: "TRANSFER_OUT", referenceId: input.clientRequestId },
      });
      if (existingTransfer) {
        const pendingRow = await prisma.inventoryMovement.findFirst({
          where: { movementType: "TRANSFER_IN_PENDING", referenceId: input.clientRequestId },
        });
        const stock = await prisma.companyWarehouseStock.findUnique({ where: { id: existingTransfer.sourceId } });
        return { batchId: pendingRow?.sourceId || "", warehouseStock: toWarehouseRecord(stock) };
      }

      return prisma.$transaction(async (tx) => {
        const authorization = await tx.companyDepotAuthorization.findUnique({
          where: { companyId_depotId: { companyId: input.companyId, depotId: input.depotId } },
        });
        if (!authorization || authorization.status !== "APPROVED") {
          throw new AuthorizationNotApprovedError();
        }

        const res = await tx.companyWarehouseStock.updateMany({
          where: { id: input.stockId, availableUnits: { gte: input.quantity } },
          data: { availableUnits: { decrement: input.quantity } },
        });
        if (res.count !== 1) throw new InsufficientStockError();
        const stock = await tx.companyWarehouseStock.findUnique({ where: { id: input.stockId } });
        if (!stock) throw new Error("Warehouse stock not found");

        const batch = await tx.batch.create({
          data: {
            batchNumber: input.batchNumber,
            medicineId: input.medicineId,
            depotId: input.depotId,
            manufacturingDate: new Date(),
            expiryDate: input.expiryDate,
            initialLooseUnits: input.quantity,
            availableLooseUnits: 0,
            costPricePerPiece: stock.costPricePerUnit,
            mrpPerPiece: 0,
            pendingReceiptLooseUnits: input.quantity,
            sourceCompanyId: input.companyId,
            receivedFromWarehouseStockId: stock.id,
          },
        });

        await tx.inventoryMovement.create({
          data: {
            sourceType: "COMPANY_WAREHOUSE",
            sourceId: stock.id,
            medicineId: input.medicineId,
            movementType: "TRANSFER_OUT",
            quantityDelta: -input.quantity,
            balanceAfterAvailable: stock.availableUnits,
            balanceAfterReserved: stock.reservedUnits,
            balanceAfterDamaged: stock.damagedUnits,
            balanceAfterPending: 0,
            referenceId: input.clientRequestId,
            performedById: input.performedById,
          },
        });
        await tx.inventoryMovement.create({
          data: {
            sourceType: "DEPOT",
            sourceId: batch.id,
            medicineId: input.medicineId,
            movementType: "TRANSFER_IN_PENDING",
            quantityDelta: input.quantity,
            balanceAfterAvailable: 0,
            balanceAfterReserved: 0,
            balanceAfterDamaged: 0,
            balanceAfterPending: input.quantity,
            referenceId: input.clientRequestId,
            performedById: input.performedById,
          },
        });

        return { batchId: batch.id, warehouseStock: toWarehouseRecord(stock) };
      });
    },

    async findById(id) {
      const s = await prisma.companyWarehouseStock.findUnique({ where: { id } });
      return s ? toWarehouseRecord(s) : null;
    },
    async listForCompany(companyId) {
      const list = await prisma.companyWarehouseStock.findMany({ where: { companyId } });
      return list.map(toWarehouseRecord);
    },
    async listAll(filter) {
      const list = await prisma.companyWarehouseStock.findMany({
        where: { ...(filter?.companyId ? { companyId: filter.companyId } : {}), ...(filter?.medicineId ? { medicineId: filter.medicineId } : {}) },
      });
      return list.map(toWarehouseRecord);
    },
  };
}

export function createDepotInventoryRepository(prisma: PrismaClient): DepotInventoryRepository {
  return {
    async listForDepot(depotId, filter) {
      const list = await prisma.batch.findMany({ where: { depotId, ...(filter?.medicineId ? { medicineId: filter.medicineId } : {}) } });
      return list.map(toBatchView);
    },
    async listAll(filter) {
      const list = await prisma.batch.findMany({
        where: { ...(filter?.depotId ? { depotId: filter.depotId } : {}), ...(filter?.medicineId ? { medicineId: filter.medicineId } : {}) },
      });
      return list.map(toBatchView);
    },
    async findById(id) {
      const b = await prisma.batch.findUnique({ where: { id } });
      return b ? toBatchView(b) : null;
    },
    async adjust(input) {
      return prisma.$transaction(async (tx) => {
        let movementType: string;
        let delta: number;
        if (input.kind === "DAMAGE") {
          const res = await tx.batch.updateMany({
            where: { id: input.batchId, availableLooseUnits: { gte: input.quantity } },
            data: { availableLooseUnits: { decrement: input.quantity }, damagedLooseUnits: { increment: input.quantity } },
          });
          if (res.count !== 1) throw new InsufficientStockError();
          movementType = "DAMAGE";
          delta = -input.quantity;
        } else if (input.kind === "EXPIRY_WRITE_OFF") {
          const res = await tx.batch.updateMany({
            where: { id: input.batchId, availableLooseUnits: { gte: input.quantity } },
            data: { availableLooseUnits: { decrement: input.quantity } },
          });
          if (res.count !== 1) throw new InsufficientStockError();
          movementType = "EXPIRY_WRITE_OFF";
          delta = -input.quantity;
        } else {
          if (input.quantity < 0) {
            const res = await tx.batch.updateMany({
              where: { id: input.batchId, availableLooseUnits: { gte: -input.quantity } },
              data: { availableLooseUnits: { increment: input.quantity } },
            });
            if (res.count !== 1) throw new InsufficientStockError();
          } else {
            await tx.batch.update({ where: { id: input.batchId }, data: { availableLooseUnits: { increment: input.quantity } } });
          }
          movementType = "ADJUSTMENT";
          delta = input.quantity;
        }
        const batch = await tx.batch.findUnique({ where: { id: input.batchId } });
        if (!batch) throw new Error("Batch not found");
        await tx.inventoryMovement.create({
          data: {
            sourceType: "DEPOT",
            sourceId: batch.id,
            medicineId: batch.medicineId,
            movementType: movementType as any,
            quantityDelta: delta,
            balanceAfterAvailable: batch.availableLooseUnits,
            balanceAfterReserved: batch.reservedLooseUnits,
            balanceAfterDamaged: batch.damagedLooseUnits,
            balanceAfterPending: batch.pendingReceiptLooseUnits,
            reason: input.reason,
            performedById: input.performedById,
          },
        });
        return toBatchView(batch);
      });
    },
    async listAlerts(depotId, thresholds) {
      const now = Date.now();
      const nearExpiryDate = new Date(now + thresholds.nearExpiryDays * 24 * 60 * 60 * 1000);
      const batches = await prisma.batch.findMany({ where: { depotId } });
      return {
        lowStock: batches.filter((b) => b.availableLooseUnits > 0 && b.availableLooseUnits <= thresholds.lowStockUnits).map(toBatchView),
        nearExpiry: batches.filter((b) => b.expiryDate <= nearExpiryDate && b.expiryDate.getTime() > now).map(toBatchView),
      };
    },
    async confirmReceipt(input) {
      const alreadyConfirmed = await prisma.inventoryMovement.findFirst({
        where: { movementType: "RECEIPT_CONFIRMED", referenceId: input.batchId },
      });
      const existingBatch = await prisma.batch.findUnique({ where: { id: input.batchId } });
      if (!existingBatch) throw new Error("Batch not found");
      if (alreadyConfirmed) {
        return toBatchView(existingBatch);
      }

      const hadPendingTransfer = await prisma.inventoryMovement.findFirst({
        where: { movementType: "TRANSFER_IN_PENDING", sourceType: "DEPOT", sourceId: input.batchId },
      });
      if (!hadPendingTransfer) throw new NoPendingTransferError();

      const shortfall = existingBatch.pendingReceiptLooseUnits - input.receivedUnits - input.damagedUnits;
      if (shortfall > 0 && !input.reason) throw new ShortReceiptReasonRequiredError();

      return prisma.$transaction(async (tx) => {
        const res = await tx.batch.updateMany({
          where: { id: input.batchId, pendingReceiptLooseUnits: existingBatch.pendingReceiptLooseUnits },
          data: {
            availableLooseUnits: { increment: input.receivedUnits },
            damagedLooseUnits: { increment: input.damagedUnits },
            pendingReceiptLooseUnits: 0,
            receiptConfirmedAt: new Date(),
            receiptConfirmedById: input.performedById,
          },
        });
        if (res.count !== 1) throw new NoPendingTransferError();
        const batch = await tx.batch.findUnique({ where: { id: input.batchId } });
        if (!batch) throw new Error("Batch not found");

        await tx.inventoryMovement.create({
          data: {
            sourceType: "DEPOT",
            sourceId: batch.id,
            medicineId: batch.medicineId,
            movementType: "RECEIPT_CONFIRMED",
            quantityDelta: input.receivedUnits + input.damagedUnits,
            balanceAfterAvailable: batch.availableLooseUnits,
            balanceAfterReserved: batch.reservedLooseUnits,
            balanceAfterDamaged: batch.damagedLooseUnits,
            balanceAfterPending: batch.pendingReceiptLooseUnits,
            referenceId: input.batchId,
            performedById: input.performedById,
          },
        });
        if (shortfall > 0) {
          await tx.inventoryMovement.create({
            data: {
              sourceType: "DEPOT",
              sourceId: batch.id,
              medicineId: batch.medicineId,
              movementType: "SHORT_RECEIPT",
              quantityDelta: -shortfall,
              balanceAfterAvailable: batch.availableLooseUnits,
              balanceAfterReserved: batch.reservedLooseUnits,
              balanceAfterDamaged: batch.damagedLooseUnits,
              balanceAfterPending: batch.pendingReceiptLooseUnits,
              reason: input.reason || null,
              referenceId: input.batchId,
              performedById: input.performedById,
            },
          });
        }
        return toBatchView(batch);
      });
    },
  };
}

export function createInventoryMovementRepository(prisma: PrismaClient): InventoryMovementRepository {
  return {
    listFor: (sourceType, sourceId) =>
      prisma.inventoryMovement.findMany({ where: { sourceType, sourceId }, orderBy: { createdAt: "desc" } }) as any,
    findByReference: (referenceId, movementType) =>
      prisma.inventoryMovement.findFirst({ where: { referenceId, ...(movementType ? { movementType } : {}) } }) as any,
  };
}
