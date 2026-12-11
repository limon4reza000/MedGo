/**
 * ⚠ DEVELOPMENT / TEST ONLY — NOT PRODUCTION-READY PERSISTENCE ⚠
 *
 * Every repository below is backed by a plain in-memory Map. Data survives
 * Next.js dev-server hot-reloads (via the globalThis pattern, same trick
 * already used by lib/auth/sessionStore.ts and lib/auth/otpStore.ts) but is
 * COMPLETELY LOST on a full process restart. There is no disk write, no
 * replication, no backup.
 *
 * This adapter must never be selected in production — see
 * lib/db/getRepositories.ts, which throws PersistenceNotConfiguredError
 * instead of silently falling back to this file when NODE_ENV=production
 * and no DATABASE_URL is set.
 *
 * It also never stores raw document bytes or login credentials beyond what
 * Phase 1 already keeps in sessionStore/otpStore — uploaded file content
 * always goes through lib/storage/documentStorage.ts to disk, addressed
 * here only by its opaque storageKey.
 */

import { randomBytes } from "crypto";
import type {
  BusinessStatus,
  DocumentStatus,
  AuthorizationStatus,
} from "@prisma/client";
import type {
  RepositorySet,
  PharmacyRecord,
  PharmacyCreateInput,
  PharmacyRepository,
  CompanyRecord,
  CompanyCreateInput,
  CompanyRepository,
  DepotRecord,
  DepotCreateInput,
  DepotRepository,
  BusinessDocumentRecord,
  BusinessDocumentCreateInput,
  BusinessDocumentRepository,
  BusinessVerificationRecord,
  BusinessVerificationCreateInput,
  BusinessVerificationRepository,
  CompanyDepotAuthorizationRecord,
  CompanyDepotAuthorizationRepository,
  OtpRecordDTO,
  OtpRepository,
  UserRecord,
  UserCreateInput,
  UserRepository,
  TenantRef,
} from "../../repositories/types";
import {
  getPhase3Store,
  createProductRepository,
  createWholesalePriceRepository,
  createCompanyWarehouseRepository,
  createDepotInventoryRepository,
  createInventoryMovementRepository,
} from "./phase3";
import {
  getPhase4Store,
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

function id(prefix: string): string {
  return `${prefix}-${randomBytes(9).toString("hex")}`;
}

function sequentialCode(prefix: string, counter: Map<string, number>): string {
  const n = (counter.get(prefix) || 0) + 1;
  counter.set(prefix, n);
  return `${prefix}-${String(n).padStart(4, "0")}`;
}

interface MemoryStore {
  pharmacies: Map<string, PharmacyRecord>;
  companies: Map<string, CompanyRecord>;
  depots: Map<string, DepotRecord>;
  documents: Map<string, BusinessDocumentRecord>;
  verifications: Map<string, BusinessVerificationRecord>;
  authorizations: Map<string, CompanyDepotAuthorizationRecord>;
  otps: Map<string, OtpRecordDTO>;
  users: Map<string, UserRecord>;
  codeCounters: Map<string, number>;
}

const globalForMemoryDb = globalThis as unknown as { medgoMemoryDb?: MemoryStore };

function getStore(): MemoryStore {
  if (!globalForMemoryDb.medgoMemoryDb) {
    globalForMemoryDb.medgoMemoryDb = {
      pharmacies: new Map(),
      companies: new Map(),
      depots: new Map(),
      documents: new Map(),
      verifications: new Map(),
      authorizations: new Map(),
      otps: new Map(),
      users: new Map(),
      codeCounters: new Map(),
    };
  }
  return globalForMemoryDb.medgoMemoryDb;
}

function matchesTenant(ref: TenantRef, row: { pharmacyId?: string | null; companyId?: string | null; depotId?: string | null }): boolean {
  if (ref.pharmacyId && row.pharmacyId !== ref.pharmacyId) return false;
  if (ref.companyId && row.companyId !== ref.companyId) return false;
  if (ref.depotId && row.depotId !== ref.depotId) return false;
  return true;
}

function createPharmacyRepository(store: MemoryStore): PharmacyRepository {
  return {
    async create(input: PharmacyCreateInput): Promise<PharmacyRecord> {
      const now = new Date();
      const record: PharmacyRecord = {
        id: id("pharm"),
        code: sequentialCode("PHARM", store.codeCounters),
        status: "DRAFT" as BusinessStatus,
        taxId: null,
        email: null,
        upazila: null,
        postalCode: null,
        logoUrl: null,
        latitude: null,
        longitude: null,
        depotId: null,
        creditLimit: 50000.0,
        currentBalance: 0.0,
        createdAt: now,
        updatedAt: now,
        ...input,
      };
      store.pharmacies.set(record.id, record);
      return record;
    },
    async findById(idVal) {
      return store.pharmacies.get(idVal) || null;
    },
    async findByOwnerId() {
      // Ownership is resolved via the User.pharmacyId relation at the caller
      // level in the memory adapter demo; left unimplemented intentionally
      // since route handlers resolve pharmacyId from the session, not this.
      return null;
    },
    async findByUniqueField(field, value) {
      for (const p of store.pharmacies.values()) {
        if (field === "phone" && p.phone === value) return p;
        if (field === "email" && p.email === value) return p;
        if (field === "drugLicenseNo" && p.drugLicenseNo === value) return p;
      }
      return null;
    },
    async updateStatus(idVal, status) {
      const existing = store.pharmacies.get(idVal);
      if (!existing) throw new Error("Pharmacy not found");
      const updated = { ...existing, status, updatedAt: new Date() };
      store.pharmacies.set(idVal, updated);
      return updated;
    },
    async update(idVal, patch) {
      const existing = store.pharmacies.get(idVal);
      if (!existing) throw new Error("Pharmacy not found");
      const updated = { ...existing, ...patch, updatedAt: new Date() };
      store.pharmacies.set(idVal, updated);
      return updated;
    },
    async list(filter) {
      const all = Array.from(store.pharmacies.values());
      return filter?.status ? all.filter((p) => p.status === filter.status) : all;
    },
  };
}

function createCompanyRepository(store: MemoryStore): CompanyRepository {
  return {
    async create(input: CompanyCreateInput): Promise<CompanyRecord> {
      const now = new Date();
      const record: CompanyRecord = {
        id: id("comp"),
        code: sequentialCode("COMP", store.codeCounters),
        status: "DRAFT" as BusinessStatus,
        upazila: null,
        businessType: null,
        createdAt: now,
        updatedAt: now,
        ...input,
      };
      store.companies.set(record.id, record);
      return record;
    },
    async findById(idVal) {
      return store.companies.get(idVal) || null;
    },
    async findByName(name) {
      const lower = name.trim().toLowerCase();
      for (const c of store.companies.values()) {
        if (c.name.trim().toLowerCase() === lower) return c;
      }
      return null;
    },
    async updateStatus(idVal, status) {
      const existing = store.companies.get(idVal);
      if (!existing) throw new Error("Company not found");
      const updated = { ...existing, status, updatedAt: new Date() };
      store.companies.set(idVal, updated);
      return updated;
    },
    async update(idVal, patch) {
      const existing = store.companies.get(idVal);
      if (!existing) throw new Error("Company not found");
      const updated = { ...existing, ...patch, updatedAt: new Date() };
      store.companies.set(idVal, updated);
      return updated;
    },
    async list(filter) {
      const all = Array.from(store.companies.values());
      return filter?.status ? all.filter((c) => c.status === filter.status) : all;
    },
  };
}

function createDepotRepository(store: MemoryStore): DepotRepository {
  return {
    async create(input: DepotCreateInput): Promise<DepotRecord> {
      const now = new Date();
      const record: DepotRecord = {
        id: id("depot"),
        code: sequentialCode("DEPOT", store.codeCounters),
        status: "DRAFT" as BusinessStatus,
        contactEmail: null,
        managerFullName: null,
        district: null,
        upazila: null,
        latitude: null,
        longitude: null,
        managerId: null,
        createdAt: now,
        updatedAt: now,
        ...input,
      };
      store.depots.set(record.id, record);
      return record;
    },
    async findById(idVal) {
      return store.depots.get(idVal) || null;
    },
    async findByManagerId(managerId) {
      for (const d of store.depots.values()) {
        if (d.managerId === managerId) return d;
      }
      return null;
    },
    async updateStatus(idVal, status) {
      const existing = store.depots.get(idVal);
      if (!existing) throw new Error("Depot not found");
      const updated = { ...existing, status, updatedAt: new Date() };
      store.depots.set(idVal, updated);
      return updated;
    },
    async update(idVal, patch) {
      const existing = store.depots.get(idVal);
      if (!existing) throw new Error("Depot not found");
      const updated = { ...existing, ...patch, updatedAt: new Date() };
      store.depots.set(idVal, updated);
      return updated;
    },
    async list(filter) {
      const all = Array.from(store.depots.values());
      return filter?.status ? all.filter((d) => d.status === filter.status) : all;
    },
  };
}

function createBusinessDocumentRepository(store: MemoryStore): BusinessDocumentRepository {
  return {
    async create(input: BusinessDocumentCreateInput): Promise<BusinessDocumentRecord> {
      const record: BusinessDocumentRecord = {
        id: id("doc"),
        status: "PENDING" as DocumentStatus,
        rejectionReason: null,
        expiresAt: null,
        uploadedAt: new Date(),
        reviewedAt: null,
        reviewedById: null,
        documentNumber: null,
        ...input,
      };
      store.documents.set(record.id, record);
      return record;
    },
    async findById(idVal) {
      return store.documents.get(idVal) || null;
    },
    async listByTenant(ref) {
      return Array.from(store.documents.values()).filter((d) => matchesTenant(ref, d));
    },
    async updateStatus(idVal, status, opts) {
      const existing = store.documents.get(idVal);
      if (!existing) throw new Error("Document not found");
      const updated: BusinessDocumentRecord = {
        ...existing,
        status,
        rejectionReason: opts?.rejectionReason ?? existing.rejectionReason,
        reviewedById: opts?.reviewedById ?? existing.reviewedById,
        reviewedAt: new Date(),
      };
      store.documents.set(idVal, updated);
      return updated;
    },
    async delete(idVal) {
      store.documents.delete(idVal);
    },
  };
}

function createBusinessVerificationRepository(store: MemoryStore): BusinessVerificationRepository {
  return {
    async create(input: BusinessVerificationCreateInput): Promise<BusinessVerificationRecord> {
      const record: BusinessVerificationRecord = {
        id: id("verif"),
        createdAt: new Date(),
        reason: null,
        pharmacyId: null,
        companyId: null,
        depotId: null,
        ...input,
      };
      store.verifications.set(record.id, record);
      return record;
    },
    async listByTenant(ref) {
      return Array.from(store.verifications.values())
        .filter((v) => matchesTenant(ref, v))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
  };
}

function createCompanyDepotAuthorizationRepository(store: MemoryStore): CompanyDepotAuthorizationRepository {
  return {
    async create(companyId, depotId) {
      const record: CompanyDepotAuthorizationRecord = {
        id: id("auth"),
        companyId,
        depotId,
        status: "PENDING" as AuthorizationStatus,
        requestedAt: new Date(),
        decidedAt: null,
        decidedById: null,
      };
      store.authorizations.set(record.id, record);
      return record;
    },
    async findById(idVal) {
      return store.authorizations.get(idVal) || null;
    },
    async findByPair(companyId, depotId) {
      for (const a of store.authorizations.values()) {
        if (a.companyId === companyId && a.depotId === depotId) return a;
      }
      return null;
    },
    async requestAuthorization(companyId, depotId, requestedById) {
      const existing = Array.from(store.authorizations.values()).find((a) => a.companyId === companyId && a.depotId === depotId);
      if (existing) return existing;
      const record: CompanyDepotAuthorizationRecord = {
        id: id("auth"),
        companyId,
        depotId,
        status: "PENDING" as AuthorizationStatus,
        requestedAt: new Date(),
        decidedAt: null,
        decidedById: null,
      };
      store.authorizations.set(record.id, record);
      return record;
    },
    async listByCompany(companyId) {
      return Array.from(store.authorizations.values()).filter((a) => a.companyId === companyId);
    },
    async listByDepot(depotId) {
      return Array.from(store.authorizations.values()).filter((a) => a.depotId === depotId);
    },
    async updateStatus(idVal, status, decidedById) {
      const existing = store.authorizations.get(idVal);
      if (!existing) throw new Error("Authorization not found");
      const updated: CompanyDepotAuthorizationRecord = {
        ...existing,
        status,
        decidedById,
        decidedAt: new Date(),
      };
      store.authorizations.set(idVal, updated);
      return updated;
    },
  };
}

function createOtpRepository(store: MemoryStore): OtpRepository {
  const key = (target: string, purpose: string) => `${target.toLowerCase()}::${purpose}`;
  return {
    async upsertForSend(target, purpose, codeHash, expiresAt) {
      const k = key(target, purpose);
      const record: OtpRecordDTO = {
        id: id("otp"),
        target: target.toLowerCase(),
        purpose,
        codeHash,
        expiresAt,
        attempts: 0,
        maxAttempts: 5,
        lastSentAt: new Date(),
        verifiedAt: null,
        consumedAt: null,
        lockedUntil: null,
      };
      store.otps.set(k, record);
      return record;
    },
    async findActive(target, purpose) {
      return store.otps.get(key(target, purpose)) || null;
    },
    async incrementAttempts(idVal) {
      for (const [k, rec] of store.otps.entries()) {
        if (rec.id === idVal) {
          const updated = { ...rec, attempts: rec.attempts + 1 };
          store.otps.set(k, updated);
          return updated;
        }
      }
      throw new Error("OTP record not found");
    },
    async lock(idVal, until) {
      for (const [k, rec] of store.otps.entries()) {
        if (rec.id === idVal) {
          const updated = { ...rec, lockedUntil: until, attempts: 0 };
          store.otps.set(k, updated);
          return updated;
        }
      }
      throw new Error("OTP record not found");
    },
    async markVerified(idVal) {
      for (const [k, rec] of store.otps.entries()) {
        if (rec.id === idVal) {
          const updated = { ...rec, verifiedAt: new Date() };
          store.otps.set(k, updated);
          return updated;
        }
      }
      throw new Error("OTP record not found");
    },
    async markConsumed(idVal) {
      for (const [k, rec] of store.otps.entries()) {
        if (rec.id === idVal) {
          const updated = { ...rec, consumedAt: new Date() };
          store.otps.set(k, updated);
          return updated;
        }
      }
      throw new Error("OTP record not found");
    },
  };
}

function createUserRepository(store: MemoryStore): UserRepository {
  return {
    async create(input: UserCreateInput): Promise<UserRecord> {
      const now = new Date();
      const record: UserRecord = {
        id: id("user"),
        isActive: true,
        isEmailVerified: false,
        pharmacyId: null,
        companyId: null,
        depotManagedId: null,
        createdAt: now,
        updatedAt: now,
        ...input,
      };
      store.users.set(record.id, record);
      return record;
    },
    async findById(idVal) {
      return store.users.get(idVal) || null;
    },
    async findByEmail(email) {
      const lower = email.toLowerCase();
      for (const u of store.users.values()) {
        if (u.email.toLowerCase() === lower) return u;
      }
      return null;
    },
    async findByPhone(phone) {
      for (const u of store.users.values()) {
        if (u.phone === phone) return u;
      }
      return null;
    },
    async update(idVal, patch) {
      const existing = store.users.get(idVal);
      if (!existing) throw new Error("User not found");
      const updated = { ...existing, ...patch, updatedAt: new Date() };
      store.users.set(idVal, updated);
      return updated;
    },
  };
}

let warned = false;

export function createMemoryRepositorySet(): RepositorySet {
  if (!warned) {
    // eslint-disable-next-line no-console
    console.warn(
      "⚠ MedGo: using the in-memory repository adapter (lib/db/adapters/memory). " +
        "This is a DEVELOPMENT/TEST ONLY data store — all registrations, documents, " +
        "and verification history are lost on a full process restart. " +
        "Configure DATABASE_URL and the Prisma adapter before deploying to production."
    );
    warned = true;
  }
  const store = getStore();
  const authorizations = createCompanyDepotAuthorizationRepository(store);
  const phase3Store = getPhase3Store();
  return {
    pharmacies: createPharmacyRepository(store),
    companies: createCompanyRepository(store),
    depots: createDepotRepository(store),
    businessDocuments: createBusinessDocumentRepository(store),
    businessVerifications: createBusinessVerificationRepository(store),
    companyDepotAuthorizations: authorizations,
    otp: createOtpRepository(store),
    users: createUserRepository(store),
    products: createProductRepository(phase3Store),
    wholesalePrices: createWholesalePriceRepository(phase3Store),
    companyWarehouse: createCompanyWarehouseRepository(phase3Store, authorizations),
    depotInventory: createDepotInventoryRepository(phase3Store),
    inventoryMovements: createInventoryMovementRepository(phase3Store),
    moqRules: createMoqRuleRepository(getPhase4Store()),
    depotMarginRules: createDepotMarginRuleRepository(getPhase4Store()),
    depotSellingPrices: createDepotSellingPriceRepository(getPhase4Store()),
    b2bOrders: createB2BOrderRepository(getPhase4Store()),
    sourcingLogs: createSourcingDecisionLogRepository(getPhase4Store()),
    reservations: createReservationRepository(getPhase4Store()),
    creditHolds: createCreditHoldRepository(getPhase4Store()),
    invoices: createInvoiceRepository(getPhase4Store()),
    ledger: createLedgerRepository(getPhase4Store()),
    auditLog: createAuditLogRepository(getPhase4Store()),
    backend: "memory",
  };
}
