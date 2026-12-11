/**
 * ⚠ DEVELOPMENT / TEST ONLY — see lib/db/adapters/memory/index.ts's header.
 *
 * Phase 3 memory-adapter repositories: product ownership/revision/approval,
 * wholesale pricing, company warehouse stock, depot inventory (transfer +
 * receipt confirmation), and the InventoryMovement audit log.
 *
 * IMPORTANT SCOPE NOTE: the "batches" collection here is created and owned
 * exclusively by Phase 3's own transfer flow (one transfer == one new Batch
 * row, per the approved plan). It has nothing to do with lib/mockDb.ts's
 * pre-existing Batch array, which Phase 1/2 order allocation reads from —
 * that array and its StockReservation/reservedLooseUnits mechanics are not
 * touched, read, or duplicated by anything in this file.
 */

import { randomBytes } from "crypto";
import type { AuthorizationStatus } from "@prisma/client";
import {
  AuthorizationNotApprovedError,
  InsufficientStockError,
  NoPendingTransferError,
  ShortReceiptReasonRequiredError,
} from "../../errors";
import type {
  ProductRecord,
  ProductRevisionRecord,
  ProductRevisionInput,
  ProductAuditRecord,
  ProductRepository,
  WholesalePriceRecord,
  WholesalePriceCreateInput,
  WholesalePriceRepository,
  CompanyWarehouseStockRecord,
  CompanyWarehouseRepository,
  DepotBatchView,
  DepotInventoryRepository,
  InventoryMovementRecord,
  InventoryMovementRepository,
  CompanyDepotAuthorizationRepository,
} from "../../repositories/types";
import { withInventoryLock } from "../../../inventory/lock";

function id(prefix: string): string {
  return `${prefix}-${randomBytes(9).toString("hex")}`;
}

export interface Phase3Store {
  products: Map<string, ProductRecord>;
  revisions: Map<string, ProductRevisionRecord>;
  audits: Map<string, ProductAuditRecord>;
  prices: Map<string, WholesalePriceRecord>;
  warehouseStock: Map<string, CompanyWarehouseStockRecord>;
  batches: Map<string, DepotBatchView>;
  movements: Map<string, InventoryMovementRecord>;
  productCodeCounter: { n: number };
}

const globalForPhase3 = globalThis as unknown as { medgoPhase3Store?: Phase3Store };

export function getPhase3Store(): Phase3Store {
  if (!globalForPhase3.medgoPhase3Store) {
    globalForPhase3.medgoPhase3Store = {
      products: new Map(),
      revisions: new Map(),
      audits: new Map(),
      prices: new Map(),
      warehouseStock: new Map(),
      batches: new Map(),
      movements: new Map(),
      productCodeCounter: { n: 0 },
    };
  }
  return globalForPhase3.medgoPhase3Store;
}

function recordMovement(
  store: Phase3Store,
  input: Omit<InventoryMovementRecord, "id" | "createdAt">
): InventoryMovementRecord {
  const record: InventoryMovementRecord = { id: id("mvmt"), createdAt: new Date(), ...input };
  store.movements.set(record.id, record);
  return record;
}

// ---------------------------------------------------------------------------
// ProductRepository
// ---------------------------------------------------------------------------

export function createProductRepository(store: Phase3Store): ProductRepository {
  function writeAudit(medicineId: string, companyId: string, action: ProductAuditRecord["action"], performedById: string, revisionId?: string | null, reason?: string) {
    const record: ProductAuditRecord = {
      id: id("paudit"),
      medicineId,
      revisionId: revisionId ?? null,
      companyId,
      action,
      performedById,
      reason: reason ?? null,
      createdAt: new Date(),
    };
    store.audits.set(record.id, record);
    return record;
  }

  return {
    async createDraft(companyId, input, performedById) {
      const now = new Date();
      store.productCodeCounter.n += 1;
      const product: ProductRecord = {
        id: id("med"),
        code: `MED-P3-${String(store.productCodeCounter.n).padStart(5, "0")}`,
        companyId,
        brandName: input.brandName,
        genericName: input.genericName,
        dosageForm: input.dosageForm,
        strength: input.strength,
        manufacturer: companyId,
        description: input.description ?? null,
        piecesPerStrip: input.piecesPerStrip,
        stripsPerBox: input.stripsPerBox,
        mrpPerPiece: 0,
        tradePricePerPiece: 0,
        approvalStatus: "DRAFT" as any,
        currentRevisionId: null,
        createdAt: now,
        updatedAt: now,
      };
      const revision: ProductRevisionRecord = {
        id: id("rev"),
        medicineId: product.id,
        companyId,
        ...input,
        description: input.description ?? null,
        barcode: input.barcode ?? null,
        companySku: input.companySku ?? null,
        category: input.category ?? null,
        status: "DRAFT" as any,
        submittedById: null,
        decidedById: null,
        decidedAt: null,
        rejectionReason: null,
        createdAt: now,
        updatedAt: now,
      };
      product.currentRevisionId = revision.id;
      store.products.set(product.id, product);
      store.revisions.set(revision.id, revision);
      writeAudit(product.id, companyId, "CREATED" as any, performedById, revision.id);
      return { product, revision };
    },

    async findById(productId) {
      return store.products.get(productId) || null;
    },

    async findByCompany(companyId) {
      return Array.from(store.products.values()).filter((p) => p.companyId === companyId);
    },

    async listPublished(filter) {
      return Array.from(store.products.values()).filter(
        (p) => p.approvalStatus === ("PUBLISHED" as any) && (!filter?.companyId || p.companyId === filter.companyId)
      );
    },

    async saveDraftEdit(medicineId, patch, performedById) {
      const product = store.products.get(medicineId);
      if (!product) throw new Error("Product not found");
      let revision = product.currentRevisionId ? store.revisions.get(product.currentRevisionId) : undefined;
      const now = new Date();
      if (!revision || !["DRAFT", "REJECTED"].includes(revision.status)) {
        // Editing a PUBLISHED product (or one with no revision at all) stages
        // a brand-new DRAFT revision — the live Medicine snapshot above is
        // never touched by this call.
        const base: ProductRevisionInput = revision
          ? {
              brandName: revision.brandName,
              genericName: revision.genericName,
              dosageForm: revision.dosageForm,
              strength: revision.strength,
              description: revision.description,
              piecesPerStrip: revision.piecesPerStrip,
              stripsPerBox: revision.stripsPerBox,
              barcode: revision.barcode,
              companySku: revision.companySku,
              category: revision.category,
            }
          : {
              brandName: product.brandName,
              genericName: product.genericName,
              dosageForm: product.dosageForm,
              strength: product.strength,
              description: product.description,
              piecesPerStrip: product.piecesPerStrip,
              stripsPerBox: product.stripsPerBox,
            };
        revision = {
          id: id("rev"),
          medicineId,
          companyId: product.companyId!,
          ...base,
          ...patch,
          status: "DRAFT" as any,
          submittedById: null,
          decidedById: null,
          decidedAt: null,
          rejectionReason: null,
          createdAt: now,
          updatedAt: now,
        } as ProductRevisionRecord;
      } else {
        revision = { ...revision, ...patch, updatedAt: now };
      }
      store.revisions.set(revision.id, revision);
      product.currentRevisionId = revision.id;
      product.updatedAt = now;
      store.products.set(product.id, product);
      writeAudit(medicineId, product.companyId!, "EDITED" as any, performedById, revision.id);
      return { product, revision };
    },

    async submitForApproval(medicineId, performedById) {
      const product = store.products.get(medicineId);
      if (!product) throw new Error("Product not found");
      if (!product.currentRevisionId) throw new Error("No revision pending submission");
      const revision = store.revisions.get(product.currentRevisionId);
      if (!revision) throw new Error("Revision not found");
      if (!["DRAFT", "REJECTED"].includes(revision.status)) {
        throw new Error("Only a DRAFT or REJECTED revision can be submitted");
      }
      const updated: ProductRevisionRecord = { ...revision, status: "PENDING_APPROVAL" as any, submittedById: performedById, updatedAt: new Date() };
      store.revisions.set(updated.id, updated);
      product.approvalStatus = (product.approvalStatus === "PUBLISHED" ? "PUBLISHED" : "PENDING_APPROVAL") as any;
      store.products.set(product.id, product);
      writeAudit(medicineId, product.companyId!, "SUBMITTED" as any, performedById, revision.id);
      return { product, revision: updated };
    },

    async applyReviewDecision(medicineId, decision, performedById, reason) {
      const product = store.products.get(medicineId);
      if (!product) throw new Error("Product not found");
      if (!product.currentRevisionId) throw new Error("No revision pending review");
      const revision = store.revisions.get(product.currentRevisionId);
      if (!revision) throw new Error("Revision not found");
      if (revision.companyId !== product.companyId) {
        // Ownership check per the approved plan: a revision must belong to
        // the same company as its parent Medicine before any decision applies.
        throw new Error("Revision/company ownership mismatch");
      }
      const now = new Date();
      if (decision === "APPROVED") {
        Object.assign(product, {
          brandName: revision.brandName,
          genericName: revision.genericName,
          dosageForm: revision.dosageForm,
          strength: revision.strength,
          description: revision.description,
          piecesPerStrip: revision.piecesPerStrip,
          stripsPerBox: revision.stripsPerBox,
          approvalStatus: "PUBLISHED" as any,
          currentRevisionId: null,
          updatedAt: now,
        });
        const updatedRevision: ProductRevisionRecord = { ...revision, status: "APPROVED" as any, decidedById: performedById, decidedAt: now, updatedAt: now };
        store.revisions.set(updatedRevision.id, updatedRevision);
        store.products.set(product.id, product);
        writeAudit(medicineId, product.companyId!, "APPROVED" as any, performedById, revision.id, reason);
        return { product, revision: updatedRevision };
      } else {
        // Rejected: live Medicine snapshot (if any) is left completely
        // untouched. The rejected revision stays in history permanently,
        // unmodified beyond its own status/decision fields.
        product.approvalStatus = (product.approvalStatus === "PUBLISHED" ? "PUBLISHED" : "REJECTED") as any;
        product.currentRevisionId = null;
        product.updatedAt = now;
        store.products.set(product.id, product);
        const updatedRevision: ProductRevisionRecord = {
          ...revision,
          status: "REJECTED" as any,
          decidedById: performedById,
          decidedAt: now,
          rejectionReason: reason ?? null,
          updatedAt: now,
        };
        store.revisions.set(updatedRevision.id, updatedRevision);
        writeAudit(medicineId, product.companyId!, "REJECTED" as any, performedById, revision.id, reason);
        return { product, revision: updatedRevision };
      }
    },

    async listPendingApproval() {
      const out: Array<{ product: ProductRecord; revision: ProductRevisionRecord }> = [];
      for (const product of store.products.values()) {
        if (!product.currentRevisionId) continue;
        const revision = store.revisions.get(product.currentRevisionId);
        if (revision && revision.status === ("PENDING_APPROVAL" as any)) {
          out.push({ product, revision });
        }
      }
      return out;
    },

    async getRevision(revisionId) {
      return store.revisions.get(revisionId) || null;
    },

    async listRevisions(medicineId) {
      return Array.from(store.revisions.values())
        .filter((r) => r.medicineId === medicineId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },

    async listAudits(medicineId) {
      return Array.from(store.audits.values())
        .filter((a) => a.medicineId === medicineId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
  };
}

// ---------------------------------------------------------------------------
// WholesalePriceRepository
// ---------------------------------------------------------------------------

export function createWholesalePriceRepository(store: Phase3Store): WholesalePriceRepository {
  return {
    async create(input: WholesalePriceCreateInput) {
      const now = new Date();
      const record: WholesalePriceRecord = {
        id: id("price"),
        currency: "BDT",
        moqPacks: 1,
        isActive: true,
        effectiveFrom: now,
        effectiveTo: null,
        depotId: null,
        createdAt: now,
        updatedAt: now,
        ...input,
      };
      store.prices.set(record.id, record);
      return record;
    },
    async update(priceId, patch) {
      const existing = store.prices.get(priceId);
      if (!existing) throw new Error("Price not found");
      const updated = { ...existing, ...patch, updatedAt: new Date() };
      store.prices.set(priceId, updated);
      return updated;
    },
    async deactivate(priceId) {
      const existing = store.prices.get(priceId);
      if (!existing) throw new Error("Price not found");
      const updated = { ...existing, isActive: false, updatedAt: new Date() };
      store.prices.set(priceId, updated);
      return updated;
    },
    async findById(priceId) {
      return store.prices.get(priceId) || null;
    },
    async listActiveForMedicine(medicineId, channel) {
      const now = new Date();
      return Array.from(store.prices.values()).filter(
        (p) =>
          p.medicineId === medicineId &&
          p.isActive &&
          p.effectiveFrom <= now &&
          (!p.effectiveTo || p.effectiveTo >= now) &&
          (!channel || p.channel === channel)
      );
    },
    async listForCompany(companyId) {
      return Array.from(store.prices.values()).filter((p) => p.companyId === companyId);
    },
  };
}

// ---------------------------------------------------------------------------
// CompanyWarehouseRepository + DepotInventoryRepository share counter logic
// ---------------------------------------------------------------------------

export function createCompanyWarehouseRepository(
  store: Phase3Store,
  authorizations: CompanyDepotAuthorizationRepository
): CompanyWarehouseRepository {
  return {
    async receive(input) {
      return withInventoryLock([`warehouse:${input.companyId}:${input.medicineId}:${input.batchNumber}`], async () => {
        let existing: CompanyWarehouseStockRecord | undefined;
        for (const s of store.warehouseStock.values()) {
          if (s.companyId === input.companyId && s.medicineId === input.medicineId && s.batchNumber === input.batchNumber) {
            existing = s;
            break;
          }
        }
        const now = new Date();
        let record: CompanyWarehouseStockRecord;
        if (existing) {
          record = { ...existing, availableUnits: existing.availableUnits + input.quantity, updatedAt: now };
        } else {
          record = {
            id: id("whs"),
            companyId: input.companyId,
            medicineId: input.medicineId,
            batchNumber: input.batchNumber,
            expiryDate: input.expiryDate,
            costPricePerUnit: input.costPricePerUnit,
            availableUnits: input.quantity,
            reservedUnits: 0,
            damagedUnits: 0,
            createdAt: now,
            updatedAt: now,
          };
        }
        store.warehouseStock.set(record.id, record);
        recordMovement(store, {
          sourceType: "COMPANY_WAREHOUSE" as any,
          sourceId: record.id,
          medicineId: input.medicineId,
          movementType: "RECEIPT" as any,
          quantityDelta: input.quantity,
          balanceAfterAvailable: record.availableUnits,
          balanceAfterReserved: record.reservedUnits,
          balanceAfterDamaged: record.damagedUnits,
          balanceAfterPending: 0,
          reason: null,
          referenceId: null,
          performedById: input.performedById,
        });
        return record;
      });
    },

    async adjust(input) {
      return withInventoryLock([`warehouse-row:${input.stockId}`], async () => {
        const existing = store.warehouseStock.get(input.stockId);
        if (!existing) throw new Error("Warehouse stock not found");
        let updated: CompanyWarehouseStockRecord;
        let movementType: "DAMAGE" | "EXPIRY_WRITE_OFF" | "ADJUSTMENT";
        if (input.kind === "DAMAGE") {
          if (existing.availableUnits < input.quantity) throw new InsufficientStockError();
          updated = { ...existing, availableUnits: existing.availableUnits - input.quantity, damagedUnits: existing.damagedUnits + input.quantity, updatedAt: new Date() };
          movementType = "DAMAGE";
        } else if (input.kind === "EXPIRY_WRITE_OFF") {
          if (existing.availableUnits < input.quantity) throw new InsufficientStockError();
          updated = { ...existing, availableUnits: existing.availableUnits - input.quantity, updatedAt: new Date() };
          movementType = "EXPIRY_WRITE_OFF";
        } else {
          if (existing.availableUnits + input.quantity < 0) throw new InsufficientStockError();
          updated = { ...existing, availableUnits: existing.availableUnits + input.quantity, updatedAt: new Date() };
          movementType = "ADJUSTMENT";
        }
        store.warehouseStock.set(updated.id, updated);
        recordMovement(store, {
          sourceType: "COMPANY_WAREHOUSE" as any,
          sourceId: updated.id,
          medicineId: updated.medicineId,
          movementType: movementType as any,
          quantityDelta: input.kind === "CORRECTION" ? input.quantity : -input.quantity,
          balanceAfterAvailable: updated.availableUnits,
          balanceAfterReserved: updated.reservedUnits,
          balanceAfterDamaged: updated.damagedUnits,
          balanceAfterPending: 0,
          reason: input.reason,
          referenceId: null,
          performedById: input.performedById,
        });
        return updated;
      });
    },

    async transfer(input) {
      // Duplicate-request protection: a retried call with the same
      // clientRequestId returns the original TRANSFER_OUT's result instead
      // of creating a second transfer.
      const existingTransfer = Array.from(store.movements.values()).find(
        (m) => m.movementType === ("TRANSFER_OUT" as any) && m.referenceId === input.clientRequestId
      );
      if (existingTransfer) {
        // referenceId uniquely identifies the attempt; sourceId on the
        // TRANSFER_OUT row is the warehouse stock id, so look up the paired
        // TRANSFER_IN_PENDING row for the batch id instead.
        const pendingRow = Array.from(store.movements.values()).find(
          (m) => m.movementType === ("TRANSFER_IN_PENDING" as any) && m.referenceId === input.clientRequestId
        );
        const existingStock = store.warehouseStock.get(existingTransfer.sourceId)!;
        return { batchId: pendingRow?.sourceId || "", warehouseStock: existingStock };
      }

      const newBatchId = id("batch");
      return withInventoryLock([`warehouse-row:${input.stockId}`, `batch:${newBatchId}`], async () => {
        const authorization = await authorizations.findByPair(input.companyId, input.depotId);
        if (!authorization || authorization.status !== ("APPROVED" as AuthorizationStatus)) {
          throw new AuthorizationNotApprovedError();
        }
        const stock = store.warehouseStock.get(input.stockId);
        if (!stock) throw new Error("Warehouse stock not found");
        if (stock.availableUnits < input.quantity) throw new InsufficientStockError();

        const updatedStock: CompanyWarehouseStockRecord = { ...stock, availableUnits: stock.availableUnits - input.quantity, updatedAt: new Date() };
        store.warehouseStock.set(updatedStock.id, updatedStock);

        const batch: DepotBatchView = {
          id: newBatchId,
          depotId: input.depotId,
          medicineId: input.medicineId,
          batchNumber: input.batchNumber,
          expiryDate: input.expiryDate,
          availableLooseUnits: 0,
          reservedLooseUnits: 0,
          damagedLooseUnits: 0,
          pendingReceiptLooseUnits: input.quantity,
          sourceCompanyId: input.companyId,
          receiptConfirmedAt: null,
          costPricePerPiece: stock.costPricePerUnit,
        };
        store.batches.set(batch.id, batch);

        recordMovement(store, {
          sourceType: "COMPANY_WAREHOUSE" as any,
          sourceId: updatedStock.id,
          medicineId: input.medicineId,
          movementType: "TRANSFER_OUT" as any,
          quantityDelta: -input.quantity,
          balanceAfterAvailable: updatedStock.availableUnits,
          balanceAfterReserved: updatedStock.reservedUnits,
          balanceAfterDamaged: updatedStock.damagedUnits,
          balanceAfterPending: 0,
          reason: null,
          referenceId: input.clientRequestId,
          performedById: input.performedById,
        });
        recordMovement(store, {
          sourceType: "DEPOT" as any,
          sourceId: batch.id,
          medicineId: input.medicineId,
          movementType: "TRANSFER_IN_PENDING" as any,
          quantityDelta: input.quantity,
          balanceAfterAvailable: 0,
          balanceAfterReserved: 0,
          balanceAfterDamaged: 0,
          balanceAfterPending: batch.pendingReceiptLooseUnits,
          reason: null,
          referenceId: input.clientRequestId,
          performedById: input.performedById,
        });

        return { batchId: batch.id, warehouseStock: updatedStock };
      });
    },

    async findById(stockId) {
      return store.warehouseStock.get(stockId) || null;
    },
    async listForCompany(companyId) {
      return Array.from(store.warehouseStock.values()).filter((s) => s.companyId === companyId);
    },
    async listAll(filter) {
      return Array.from(store.warehouseStock.values()).filter(
        (s) => (!filter?.companyId || s.companyId === filter.companyId) && (!filter?.medicineId || s.medicineId === filter.medicineId)
      );
    },
  };
}

export function createDepotInventoryRepository(store: Phase3Store): DepotInventoryRepository {
  return {
    async listForDepot(depotId, filter) {
      return Array.from(store.batches.values()).filter((b) => b.depotId === depotId && (!filter?.medicineId || b.medicineId === filter.medicineId));
    },
    async listAll(filter) {
      return Array.from(store.batches.values()).filter(
        (b) => (!filter?.depotId || b.depotId === filter.depotId) && (!filter?.medicineId || b.medicineId === filter.medicineId)
      );
    },
    async findById(batchId) {
      return store.batches.get(batchId) || null;
    },
    async adjust(input) {
      return withInventoryLock([`batch:${input.batchId}`], async () => {
        const existing = store.batches.get(input.batchId);
        if (!existing) throw new Error("Batch not found");
        let updated: DepotBatchView;
        let movementType: "DAMAGE" | "EXPIRY_WRITE_OFF" | "ADJUSTMENT";
        if (input.kind === "DAMAGE") {
          if (existing.availableLooseUnits < input.quantity) throw new InsufficientStockError();
          updated = { ...existing, availableLooseUnits: existing.availableLooseUnits - input.quantity, damagedLooseUnits: existing.damagedLooseUnits + input.quantity };
          movementType = "DAMAGE";
        } else if (input.kind === "EXPIRY_WRITE_OFF") {
          if (existing.availableLooseUnits < input.quantity) throw new InsufficientStockError();
          updated = { ...existing, availableLooseUnits: existing.availableLooseUnits - input.quantity };
          movementType = "EXPIRY_WRITE_OFF";
        } else {
          if (existing.availableLooseUnits + input.quantity < 0) throw new InsufficientStockError();
          updated = { ...existing, availableLooseUnits: existing.availableLooseUnits + input.quantity };
          movementType = "ADJUSTMENT";
        }
        store.batches.set(updated.id, updated);
        recordMovement(store, {
          sourceType: "DEPOT" as any,
          sourceId: updated.id,
          medicineId: updated.medicineId,
          movementType: movementType as any,
          quantityDelta: input.kind === "CORRECTION" ? input.quantity : -input.quantity,
          balanceAfterAvailable: updated.availableLooseUnits,
          balanceAfterReserved: updated.reservedLooseUnits,
          balanceAfterDamaged: updated.damagedLooseUnits,
          balanceAfterPending: updated.pendingReceiptLooseUnits,
          reason: input.reason,
          referenceId: null,
          performedById: input.performedById,
        });
        return updated;
      });
    },
    async listAlerts(depotId, thresholds) {
      const now = Date.now();
      const nearExpiryMs = thresholds.nearExpiryDays * 24 * 60 * 60 * 1000;
      const batches = Array.from(store.batches.values()).filter((b) => b.depotId === depotId);
      return {
        lowStock: batches.filter((b) => b.availableLooseUnits > 0 && b.availableLooseUnits <= thresholds.lowStockUnits),
        nearExpiry: batches.filter((b) => b.expiryDate.getTime() - now <= nearExpiryMs && b.expiryDate.getTime() > now),
      };
    },
    async confirmReceipt(input) {
      return withInventoryLock([`batch:${input.batchId}`], async () => {
        // Idempotency: an existing RECEIPT_CONFIRMED movement for this batch
        // means this call has already succeeded — return the current batch
        // state unchanged, never re-mutate or double-write.
        const alreadyConfirmed = Array.from(store.movements.values()).find(
          (m) => m.movementType === ("RECEIPT_CONFIRMED" as any) && m.referenceId === input.batchId
        );
        const batch = store.batches.get(input.batchId);
        if (!batch) throw new Error("Batch not found");
        if (alreadyConfirmed) {
          return batch;
        }

        const hadPendingTransfer = Array.from(store.movements.values()).some(
          (m) => m.movementType === ("TRANSFER_IN_PENDING" as any) && m.sourceType === ("DEPOT" as any) && m.sourceId === input.batchId
        );
        if (!hadPendingTransfer) {
          // pendingReceiptLooseUnits === 0 is never, by itself, treated as
          // proof of prior confirmation — this is the real check.
          throw new NoPendingTransferError();
        }

        const shortfall = batch.pendingReceiptLooseUnits - input.receivedUnits - input.damagedUnits;
        if (shortfall > 0 && !input.reason) {
          throw new ShortReceiptReasonRequiredError();
        }

        const updated: DepotBatchView = {
          ...batch,
          availableLooseUnits: batch.availableLooseUnits + input.receivedUnits,
          damagedLooseUnits: batch.damagedLooseUnits + input.damagedUnits,
          pendingReceiptLooseUnits: 0,
          receiptConfirmedAt: new Date(),
        };
        store.batches.set(updated.id, updated);

        recordMovement(store, {
          sourceType: "DEPOT" as any,
          sourceId: updated.id,
          medicineId: updated.medicineId,
          movementType: "RECEIPT_CONFIRMED" as any,
          quantityDelta: input.receivedUnits + input.damagedUnits,
          balanceAfterAvailable: updated.availableLooseUnits,
          balanceAfterReserved: updated.reservedLooseUnits,
          balanceAfterDamaged: updated.damagedLooseUnits,
          balanceAfterPending: updated.pendingReceiptLooseUnits,
          reason: null,
          referenceId: input.batchId,
          performedById: input.performedById,
        });

        if (shortfall > 0) {
          recordMovement(store, {
            sourceType: "DEPOT" as any,
            sourceId: updated.id,
            medicineId: updated.medicineId,
            movementType: "SHORT_RECEIPT" as any,
            quantityDelta: -shortfall,
            balanceAfterAvailable: updated.availableLooseUnits,
            balanceAfterReserved: updated.reservedLooseUnits,
            balanceAfterDamaged: updated.damagedLooseUnits,
            balanceAfterPending: updated.pendingReceiptLooseUnits,
            reason: input.reason || null,
            referenceId: input.batchId,
            performedById: input.performedById,
          });
        }

        return updated;
      });
    },
  };
}

export function createInventoryMovementRepository(store: Phase3Store): InventoryMovementRepository {
  return {
    async listFor(sourceType, sourceId) {
      return Array.from(store.movements.values())
        .filter((m) => m.sourceType === sourceType && m.sourceId === sourceId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    async findByReference(referenceId, movementType) {
      for (const m of store.movements.values()) {
        if (m.referenceId === referenceId && (!movementType || m.movementType === movementType)) return m;
      }
      return null;
    },
  };
}
