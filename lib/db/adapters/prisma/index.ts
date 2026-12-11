/**
 * Real persistence adapter. Only instantiated by lib/db/getRepositories.ts
 * when DATABASE_URL is configured. Implements the exact same
 * RepositorySet contract as lib/db/adapters/memory — route handlers and
 * tests written against that contract work unchanged against this adapter.
 */

import { PrismaClient } from "@prisma/client";
import type {
  RepositorySet,
  PharmacyRepository,
  CompanyRepository,
  DepotRepository,
  BusinessDocumentRepository,
  BusinessVerificationRepository,
  CompanyDepotAuthorizationRepository,
  OtpRepository,
  UserRepository,
} from "../../repositories/types";
import {
  createProductRepository,
  createWholesalePriceRepository,
  createCompanyWarehouseRepository,
  createDepotInventoryRepository,
  createInventoryMovementRepository,
} from "./phase3";
import {
  createMoqRuleRepository,
  createDepotMarginRuleRepository,
  createDepotSellingPriceRepository,
  createReservationRepository,
  createCreditHoldRepository,
  createSourcingDecisionLogRepository,
  createB2BOrderRepository,
  createInvoiceRepository,
  createLedgerRepository,
  createAuditLogRepository,
} from "./phase4";

const globalForPrisma = globalThis as unknown as { medgoPrismaClient?: PrismaClient };

function getClient(): PrismaClient {
  if (!globalForPrisma.medgoPrismaClient) {
    globalForPrisma.medgoPrismaClient = new PrismaClient();
  }
  return globalForPrisma.medgoPrismaClient;
}

function nextSequentialCode(prefix: string, count: number): string {
  return `${prefix}-${String(count + 1).padStart(4, "0")}`;
}

// Phase 4 — Pharmacy.creditLimit/currentBalance are Decimal in Prisma;
// checkout's credit-hold arithmetic needs plain JS numbers, not Decimal.js
// objects, so every read path normalizes through this helper.
function toPharmacyRecord(p: any): any {
  if (!p) return p;
  return { ...p, creditLimit: Number(p.creditLimit), currentBalance: Number(p.currentBalance) };
}

function createPharmacyRepository(prisma: PrismaClient): PharmacyRepository {
  return {
    async create(input) {
      const count = await prisma.pharmacy.count();
      const record = await prisma.pharmacy.create({
        data: { ...input, code: nextSequentialCode("PHARM", count), status: "DRAFT" },
      });
      return toPharmacyRecord(record);
    },
    findById: async (id) => toPharmacyRecord(await prisma.pharmacy.findUnique({ where: { id } })),
    findByOwnerId: async (ownerId) => {
      const owner = await prisma.user.findUnique({ where: { id: ownerId } });
      if (!owner?.pharmacyId) return null;
      return toPharmacyRecord(await prisma.pharmacy.findUnique({ where: { id: owner.pharmacyId } }));
    },
    findByUniqueField: async (field, value) => toPharmacyRecord(await prisma.pharmacy.findFirst({ where: { [field]: value } })),
    updateStatus: async (id, status) => toPharmacyRecord(await prisma.pharmacy.update({ where: { id }, data: { status } })),
    update: async (id, patch) => toPharmacyRecord(await prisma.pharmacy.update({ where: { id }, data: patch as any })),
    list: async (filter) => (await prisma.pharmacy.findMany({ where: filter?.status ? { status: filter.status } : undefined })).map(toPharmacyRecord),
  };
}

function createCompanyRepository(prisma: PrismaClient): CompanyRepository {
  return {
    async create(input) {
      const count = await prisma.company.count();
      return prisma.company.create({
        data: { ...input, code: nextSequentialCode("COMP", count), status: "DRAFT" },
      }) as any;
    },
    findById: (id) => prisma.company.findUnique({ where: { id } }) as any,
    findByName: (name) => prisma.company.findFirst({ where: { name: { equals: name } } }) as any,
    updateStatus: (id, status) => prisma.company.update({ where: { id }, data: { status } }) as any,
    update: (id, patch) => prisma.company.update({ where: { id }, data: patch as any }) as any,
    list: (filter) => prisma.company.findMany({ where: filter?.status ? { status: filter.status } : undefined }) as any,
  };
}

function createDepotRepository(prisma: PrismaClient): DepotRepository {
  return {
    async create(input) {
      const count = await prisma.depot.count();
      return prisma.depot.create({
        data: { ...input, code: nextSequentialCode("DEPOT", count), status: "DRAFT" },
      }) as any;
    },
    findById: (id) => prisma.depot.findUnique({ where: { id } }) as any,
    findByManagerId: (managerId) => prisma.depot.findFirst({ where: { managerId } }) as any,
    updateStatus: (id, status) => prisma.depot.update({ where: { id }, data: { status } }) as any,
    update: (id, patch) => prisma.depot.update({ where: { id }, data: patch as any }) as any,
    list: (filter) => prisma.depot.findMany({ where: filter?.status ? { status: filter.status } : undefined }) as any,
  };
}

function createBusinessDocumentRepository(prisma: PrismaClient): BusinessDocumentRepository {
  return {
    create: (input) => prisma.businessDocument.create({ data: { ...input, status: "PENDING" } }) as any,
    findById: (id) => prisma.businessDocument.findUnique({ where: { id } }) as any,
    listByTenant: (ref) =>
      prisma.businessDocument.findMany({
        where: {
          pharmacyId: ref.pharmacyId,
          companyId: ref.companyId,
          depotId: ref.depotId,
        },
      }) as any,
    updateStatus: (id, status, opts) =>
      prisma.businessDocument.update({
        where: { id },
        data: {
          status,
          rejectionReason: opts?.rejectionReason,
          reviewedById: opts?.reviewedById,
          reviewedAt: new Date(),
        },
      }) as any,
    delete: async (id) => {
      await prisma.businessDocument.delete({ where: { id } });
    },
  };
}

function createBusinessVerificationRepository(prisma: PrismaClient): BusinessVerificationRepository {
  return {
    create: (input) => prisma.businessVerification.create({ data: input }) as any,
    listByTenant: (ref) =>
      prisma.businessVerification.findMany({
        where: { pharmacyId: ref.pharmacyId, companyId: ref.companyId, depotId: ref.depotId },
        orderBy: { createdAt: "desc" },
      }) as any,
  };
}

function createCompanyDepotAuthorizationRepository(prisma: PrismaClient): CompanyDepotAuthorizationRepository {
  return {
    create: (companyId, depotId) =>
      prisma.companyDepotAuthorization.create({ data: { companyId, depotId, status: "PENDING" } }) as any,
    async requestAuthorization(companyId, depotId, requestedById) {
      const existing = await prisma.companyDepotAuthorization.findUnique({ where: { companyId_depotId: { companyId, depotId } } });
      if (existing) return existing as any;
      return prisma.companyDepotAuthorization.create({
        data: { companyId, depotId, status: "PENDING", requestedById },
      }) as any;
    },
    findById: (id) => prisma.companyDepotAuthorization.findUnique({ where: { id } }) as any,
    findByPair: (companyId, depotId) =>
      prisma.companyDepotAuthorization.findUnique({ where: { companyId_depotId: { companyId, depotId } } }) as any,
    listByCompany: (companyId) => prisma.companyDepotAuthorization.findMany({ where: { companyId } }) as any,
    listByDepot: (depotId) => prisma.companyDepotAuthorization.findMany({ where: { depotId } }) as any,
    updateStatus: (id, status, decidedById) =>
      prisma.companyDepotAuthorization.update({
        where: { id },
        data: { status, decidedById, decidedAt: new Date() },
      }) as any,
  };
}

function createOtpRepository(prisma: PrismaClient): OtpRepository {
  return {
    async upsertForSend(target, purpose, codeHash, expiresAt) {
      const existing = await prisma.oTPVerification.findFirst({
        where: { target: target.toLowerCase(), purpose },
        orderBy: { createdAt: "desc" },
      });
      if (existing) {
        return prisma.oTPVerification.update({
          where: { id: existing.id },
          data: { codeHash, expiresAt, attempts: 0, lastSentAt: new Date(), verifiedAt: null, consumedAt: null, lockedUntil: null },
        }) as any;
      }
      return prisma.oTPVerification.create({
        data: { target: target.toLowerCase(), purpose, codeHash, expiresAt },
      }) as any;
    },
    findActive: (target, purpose) =>
      prisma.oTPVerification.findFirst({ where: { target: target.toLowerCase(), purpose }, orderBy: { createdAt: "desc" } }) as any,
    incrementAttempts: (id) => prisma.oTPVerification.update({ where: { id }, data: { attempts: { increment: 1 } } }) as any,
    lock: (id, until) => prisma.oTPVerification.update({ where: { id }, data: { lockedUntil: until, attempts: 0 } }) as any,
    markVerified: (id) => prisma.oTPVerification.update({ where: { id }, data: { verifiedAt: new Date() } }) as any,
    markConsumed: (id) => prisma.oTPVerification.update({ where: { id }, data: { consumedAt: new Date() } }) as any,
  };
}

function createUserRepository(prisma: PrismaClient): UserRepository {
  return {
    create: (input) => prisma.user.create({ data: input as any }) as any,
    findById: (id) => prisma.user.findUnique({ where: { id } }) as any,
    findByEmail: (email) => prisma.user.findUnique({ where: { email } }) as any,
    findByPhone: (phone) => prisma.user.findUnique({ where: { phone } }) as any,
    update: (id, patch) => prisma.user.update({ where: { id }, data: patch as any }) as any,
  };
}

export function createPrismaRepositorySet(): RepositorySet {
  const prisma = getClient();
  return {
    pharmacies: createPharmacyRepository(prisma),
    companies: createCompanyRepository(prisma),
    depots: createDepotRepository(prisma),
    businessDocuments: createBusinessDocumentRepository(prisma),
    businessVerifications: createBusinessVerificationRepository(prisma),
    companyDepotAuthorizations: createCompanyDepotAuthorizationRepository(prisma),
    otp: createOtpRepository(prisma),
    users: createUserRepository(prisma),
    products: createProductRepository(prisma),
    wholesalePrices: createWholesalePriceRepository(prisma),
    companyWarehouse: createCompanyWarehouseRepository(prisma),
    depotInventory: createDepotInventoryRepository(prisma),
    inventoryMovements: createInventoryMovementRepository(prisma),
    moqRules: createMoqRuleRepository(prisma),
    depotMarginRules: createDepotMarginRuleRepository(prisma),
    depotSellingPrices: createDepotSellingPriceRepository(prisma),
    b2bOrders: createB2BOrderRepository(prisma),
    sourcingLogs: createSourcingDecisionLogRepository(prisma),
    reservations: createReservationRepository(prisma),
    creditHolds: createCreditHoldRepository(prisma),
    invoices: createInvoiceRepository(prisma),
    ledger: createLedgerRepository(prisma),
    auditLog: createAuditLogRepository(prisma),
    backend: "prisma",
  };
}
