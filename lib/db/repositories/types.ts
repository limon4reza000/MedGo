/**
 * Phase 2 repository contracts.
 *
 * These interfaces are the ONLY thing API route handlers depend on. Two
 * implementations exist per repository:
 *   - lib/db/adapters/memory/*  — dev/test only, Map-backed, data lost on
 *     every full process restart. Never used in production (see
 *     lib/db/getRepositories.ts).
 *   - lib/db/adapters/prisma/*  — real persistence via PrismaClient, used
 *     whenever DATABASE_URL is configured.
 *
 * Swapping the adapter never changes a route handler or a test written
 * against these interfaces — only lib/db/getRepositories.ts's selection
 * logic changes.
 */

import type {
  BusinessStatus,
  DocumentStatus,
  DocumentType,
  AuthorizationStatus,
  VerificationAction,
  OtpPurpose,
  UserRole,
  ProductApprovalStatus,
  RevisionStatus,
  ProductAuditAction,
  PriceChannel,
  InventorySourceType,
  InventoryMovementType,
} from "@prisma/client";

export interface PharmacyRecord {
  id: string;
  code: string;
  tradeName: string;
  ownerName: string;
  drugLicenseNo: string;
  taxId: string | null;
  phone: string;
  email: string | null;
  address: string;
  thana: string;
  district: string;
  upazila: string | null;
  postalCode: string | null;
  logoUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  depotId: string | null;
  status: BusinessStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type PharmacyCreateInput = Omit<
  PharmacyRecord,
  "id" | "code" | "status" | "createdAt" | "updatedAt" | "taxId" | "email" | "upazila" | "postalCode" | "logoUrl" | "latitude" | "longitude" | "depotId"
> &
  Partial<Pick<PharmacyRecord, "taxId" | "email" | "upazila" | "postalCode" | "logoUrl" | "latitude" | "longitude" | "depotId">>;

export interface PharmacyRepository {
  create(input: PharmacyCreateInput): Promise<PharmacyRecord>;
  findById(id: string): Promise<PharmacyRecord | null>;
  findByOwnerId(ownerId: string): Promise<PharmacyRecord | null>;
  findByUniqueField(field: "phone" | "email" | "drugLicenseNo", value: string): Promise<PharmacyRecord | null>;
  updateStatus(id: string, status: BusinessStatus): Promise<PharmacyRecord>;
  update(id: string, patch: Partial<PharmacyRecord>): Promise<PharmacyRecord>;
  list(filter?: { status?: BusinessStatus }): Promise<PharmacyRecord[]>;
}

export interface CompanyRecord {
  id: string;
  code: string;
  name: string;
  businessType: string | null;
  address: string;
  district: string;
  upazila: string | null;
  status: BusinessStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type CompanyCreateInput = Omit<CompanyRecord, "id" | "code" | "status" | "createdAt" | "updatedAt" | "upazila" | "businessType"> &
  Partial<Pick<CompanyRecord, "upazila" | "businessType">>;

export interface CompanyRepository {
  create(input: CompanyCreateInput): Promise<CompanyRecord>;
  findById(id: string): Promise<CompanyRecord | null>;
  findByName(name: string): Promise<CompanyRecord | null>;
  updateStatus(id: string, status: BusinessStatus): Promise<CompanyRecord>;
  update(id: string, patch: Partial<CompanyRecord>): Promise<CompanyRecord>;
  list(filter?: { status?: BusinessStatus }): Promise<CompanyRecord[]>;
}

export interface DepotRecord {
  id: string;
  code: string;
  name: string;
  region: string;
  address: string;
  contactNo: string;
  contactEmail: string | null;
  managerFullName: string | null;
  district: string | null;
  upazila: string | null;
  latitude: number | null;
  longitude: number | null;
  managerId: string | null;
  status: BusinessStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type DepotCreateInput = Omit<
  DepotRecord,
  "id" | "code" | "status" | "createdAt" | "updatedAt" | "contactEmail" | "managerFullName" | "district" | "upazila" | "latitude" | "longitude" | "managerId"
> &
  Partial<Pick<DepotRecord, "contactEmail" | "managerFullName" | "district" | "upazila" | "latitude" | "longitude" | "managerId">>;

export interface DepotRepository {
  create(input: DepotCreateInput): Promise<DepotRecord>;
  findById(id: string): Promise<DepotRecord | null>;
  findByManagerId(managerId: string): Promise<DepotRecord | null>;
  updateStatus(id: string, status: BusinessStatus): Promise<DepotRecord>;
  update(id: string, patch: Partial<DepotRecord>): Promise<DepotRecord>;
  list(filter?: { status?: BusinessStatus }): Promise<DepotRecord[]>;
}

export type TenantRef = { pharmacyId?: string; companyId?: string; depotId?: string };

export interface BusinessDocumentRecord {
  id: string;
  pharmacyId: string | null;
  companyId: string | null;
  depotId: string | null;
  type: DocumentType;
  documentNumber: string | null;
  storageKey: string;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  status: DocumentStatus;
  rejectionReason: string | null;
  expiresAt: Date | null;
  uploadedAt: Date;
  reviewedAt: Date | null;
  reviewedById: string | null;
}

export type BusinessDocumentCreateInput = Omit<
  BusinessDocumentRecord,
  "id" | "status" | "rejectionReason" | "expiresAt" | "uploadedAt" | "reviewedAt" | "reviewedById" | "documentNumber"
> &
  Partial<Pick<BusinessDocumentRecord, "expiresAt" | "documentNumber">>;

export interface BusinessDocumentRepository {
  create(input: BusinessDocumentCreateInput): Promise<BusinessDocumentRecord>;
  findById(id: string): Promise<BusinessDocumentRecord | null>;
  listByTenant(ref: TenantRef): Promise<BusinessDocumentRecord[]>;
  updateStatus(
    id: string,
    status: DocumentStatus,
    opts?: { rejectionReason?: string; reviewedById?: string }
  ): Promise<BusinessDocumentRecord>;
  delete(id: string): Promise<void>;
}

export interface BusinessVerificationRecord {
  id: string;
  pharmacyId: string | null;
  companyId: string | null;
  depotId: string | null;
  action: VerificationAction;
  reason: string | null;
  performedById: string;
  createdAt: Date;
}

export type BusinessVerificationCreateInput = Omit<
  BusinessVerificationRecord,
  "id" | "createdAt" | "reason" | "pharmacyId" | "companyId" | "depotId"
> &
  Partial<Pick<BusinessVerificationRecord, "reason" | "pharmacyId" | "companyId" | "depotId">>;

export interface BusinessVerificationRepository {
  create(input: BusinessVerificationCreateInput): Promise<BusinessVerificationRecord>;
  listByTenant(ref: TenantRef): Promise<BusinessVerificationRecord[]>;
}

export interface CompanyDepotAuthorizationRecord {
  id: string;
  companyId: string;
  depotId: string;
  status: AuthorizationStatus;
  requestedAt: Date;
  decidedAt: Date | null;
  decidedById: string | null;
}

export interface CompanyDepotAuthorizationRepository {
  create(companyId: string, depotId: string): Promise<CompanyDepotAuthorizationRecord>;
  /** Company-initiated request — distinct from the admin-only `create` above used by legacy direct grants. */
  requestAuthorization(companyId: string, depotId: string, requestedById: string): Promise<CompanyDepotAuthorizationRecord>;
  findById(id: string): Promise<CompanyDepotAuthorizationRecord | null>;
  findByPair(companyId: string, depotId: string): Promise<CompanyDepotAuthorizationRecord | null>;
  listByCompany(companyId: string): Promise<CompanyDepotAuthorizationRecord[]>;
  listByDepot(depotId: string): Promise<CompanyDepotAuthorizationRecord[]>;
  updateStatus(
    id: string,
    status: AuthorizationStatus,
    decidedById: string
  ): Promise<CompanyDepotAuthorizationRecord>;
}

export interface OtpRecordDTO {
  id: string;
  target: string;
  purpose: OtpPurpose;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  maxAttempts: number;
  lastSentAt: Date;
  verifiedAt: Date | null;
  consumedAt: Date | null;
  lockedUntil: Date | null;
}

export interface OtpRepository {
  upsertForSend(target: string, purpose: OtpPurpose, codeHash: string, expiresAt: Date): Promise<OtpRecordDTO>;
  findActive(target: string, purpose: OtpPurpose): Promise<OtpRecordDTO | null>;
  incrementAttempts(id: string): Promise<OtpRecordDTO>;
  lock(id: string, until: Date): Promise<OtpRecordDTO>;
  markVerified(id: string): Promise<OtpRecordDTO>;
  markConsumed(id: string): Promise<OtpRecordDTO>;
}

export interface UserRecord {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  isEmailVerified: boolean;
  pharmacyId: string | null;
  companyId: string | null;
  depotManagedId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UserCreateInput = Omit<
  UserRecord,
  "id" | "isActive" | "isEmailVerified" | "createdAt" | "updatedAt" | "pharmacyId" | "companyId" | "depotManagedId"
> &
  Partial<Pick<UserRecord, "pharmacyId" | "companyId" | "depotManagedId" | "isEmailVerified">>;

export interface UserRepository {
  create(input: UserCreateInput): Promise<UserRecord>;
  findById(id: string): Promise<UserRecord | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  findByPhone(phone: string): Promise<UserRecord | null>;
  update(id: string, patch: Partial<UserRecord>): Promise<UserRecord>;
}

// -----------------------------------------------------------------------------
// PHASE 3 — product ownership, revision/approval, pricing, inventory
// -----------------------------------------------------------------------------

export interface ProductRecord {
  id: string;
  code: string;
  companyId: string | null;
  brandName: string;
  genericName: string;
  dosageForm: string;
  strength: string;
  manufacturer: string;
  description: string | null;
  piecesPerStrip: number;
  stripsPerBox: number;
  mrpPerPiece: number;
  tradePricePerPiece: number;
  approvalStatus: ProductApprovalStatus;
  currentRevisionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductRevisionInput {
  brandName: string;
  genericName: string;
  dosageForm: string;
  strength: string;
  description?: string | null;
  piecesPerStrip: number;
  stripsPerBox: number;
  barcode?: string | null;
  companySku?: string | null;
  category?: string | null;
}

export interface ProductRevisionRecord extends ProductRevisionInput {
  id: string;
  medicineId: string;
  companyId: string;
  status: RevisionStatus;
  submittedById: string | null;
  decidedById: string | null;
  decidedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductAuditRecord {
  id: string;
  medicineId: string;
  revisionId: string | null;
  companyId: string;
  action: ProductAuditAction;
  performedById: string;
  reason: string | null;
  createdAt: Date;
}

export interface ProductRepository {
  /** Creates a new Medicine owned by companyId, status DRAFT, and writes a CREATED audit row. */
  createDraft(companyId: string, input: ProductRevisionInput, performedById: string): Promise<{ product: ProductRecord; revision: ProductRevisionRecord }>;
  findById(id: string): Promise<ProductRecord | null>;
  findByCompany(companyId: string): Promise<ProductRecord[]>;
  listPublished(filter?: { companyId?: string }): Promise<ProductRecord[]>;
  /** Edits an existing product's catalog fields via a new/updated DRAFT revision; writes an EDITED audit row. */
  saveDraftEdit(medicineId: string, patch: Partial<ProductRevisionInput>, performedById: string): Promise<{ product: ProductRecord; revision: ProductRevisionRecord }>;
  /** Moves the product's current DRAFT/REJECTED revision to PENDING_APPROVAL; writes a SUBMITTED audit row. */
  submitForApproval(medicineId: string, performedById: string): Promise<{ product: ProductRecord; revision: ProductRevisionRecord }>;
  /** Approves/rejects the medicine's currentRevisionId. On approval, copies revision fields onto the live Medicine snapshot. */
  applyReviewDecision(medicineId: string, decision: "APPROVED" | "REJECTED", performedById: string, reason?: string): Promise<{ product: ProductRecord; revision: ProductRevisionRecord }>;
  listPendingApproval(): Promise<Array<{ product: ProductRecord; revision: ProductRevisionRecord }>>;
  getRevision(revisionId: string): Promise<ProductRevisionRecord | null>;
  listRevisions(medicineId: string): Promise<ProductRevisionRecord[]>;
  listAudits(medicineId: string): Promise<ProductAuditRecord[]>;
}

export interface WholesalePriceRecord {
  id: string;
  medicineId: string;
  companyId: string;
  channel: PriceChannel;
  depotId: string | null;
  pricePerPack: number;
  packSize: number;
  unitsPerPack: number;
  currency: string;
  moqPacks: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type WholesalePriceCreateInput = Omit<WholesalePriceRecord, "id" | "createdAt" | "updatedAt" | "currency" | "moqPacks" | "isActive" | "effectiveFrom" | "effectiveTo" | "depotId"> &
  Partial<Pick<WholesalePriceRecord, "currency" | "moqPacks" | "isActive" | "effectiveFrom" | "effectiveTo" | "depotId">>;

export interface WholesalePriceRepository {
  create(input: WholesalePriceCreateInput): Promise<WholesalePriceRecord>;
  update(id: string, patch: Partial<WholesalePriceRecord>): Promise<WholesalePriceRecord>;
  deactivate(id: string): Promise<WholesalePriceRecord>;
  findById(id: string): Promise<WholesalePriceRecord | null>;
  listActiveForMedicine(medicineId: string, channel?: PriceChannel): Promise<WholesalePriceRecord[]>;
  listForCompany(companyId: string): Promise<WholesalePriceRecord[]>;
}

export interface CompanyWarehouseStockRecord {
  id: string;
  companyId: string;
  medicineId: string;
  batchNumber: string;
  expiryDate: Date;
  costPricePerUnit: number;
  availableUnits: number;
  reservedUnits: number;
  damagedUnits: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface InventoryMovementRecord {
  id: string;
  sourceType: InventorySourceType;
  sourceId: string;
  medicineId: string;
  movementType: InventoryMovementType;
  quantityDelta: number;
  balanceAfterAvailable: number;
  balanceAfterReserved: number;
  balanceAfterDamaged: number;
  balanceAfterPending: number;
  reason: string | null;
  referenceId: string | null;
  performedById: string;
  createdAt: Date;
}

export interface CompanyWarehouseRepository {
  receive(input: {
    companyId: string;
    medicineId: string;
    batchNumber: string;
    expiryDate: Date;
    costPricePerUnit: number;
    quantity: number;
    performedById: string;
  }): Promise<CompanyWarehouseStockRecord>;
  adjust(input: {
    stockId: string;
    quantity: number;
    kind: "DAMAGE" | "EXPIRY_WRITE_OFF" | "CORRECTION";
    reason: string;
    performedById: string;
  }): Promise<CompanyWarehouseStockRecord>;
  /**
   * Atomically: decrements warehouse availableUnits, creates a new depot
   * Batch with pendingReceiptLooseUnits = quantity, and writes the matching
   * TRANSFER_OUT / TRANSFER_IN_PENDING InventoryMovement pair. Duplicate
   * calls sharing the same clientRequestId return the original result.
   * Rejects (throws AuthorizationNotApprovedError) unless the company has an
   * APPROVED CompanyDepotAuthorization for depotId.
   */
  transfer(input: {
    companyId: string;
    medicineId: string;
    depotId: string;
    stockId: string;
    quantity: number;
    batchNumber: string;
    expiryDate: Date;
    performedById: string;
    clientRequestId: string;
  }): Promise<{ batchId: string; warehouseStock: CompanyWarehouseStockRecord }>;
  findById(id: string): Promise<CompanyWarehouseStockRecord | null>;
  listForCompany(companyId: string): Promise<CompanyWarehouseStockRecord[]>;
  listAll(filter?: { companyId?: string; medicineId?: string }): Promise<CompanyWarehouseStockRecord[]>;
}

export interface DepotBatchView {
  id: string;
  depotId: string;
  medicineId: string;
  batchNumber: string;
  expiryDate: Date;
  availableLooseUnits: number;
  reservedLooseUnits: number;
  damagedLooseUnits: number;
  pendingReceiptLooseUnits: number;
  sourceCompanyId: string | null;
  receiptConfirmedAt: Date | null;
}

export interface DepotInventoryRepository {
  listForDepot(depotId: string, filter?: { medicineId?: string }): Promise<DepotBatchView[]>;
  listAll(filter?: { depotId?: string; medicineId?: string }): Promise<DepotBatchView[]>;
  findById(id: string): Promise<DepotBatchView | null>;
  adjust(input: {
    batchId: string;
    quantity: number;
    kind: "DAMAGE" | "EXPIRY_WRITE_OFF" | "CORRECTION";
    reason: string;
    performedById: string;
  }): Promise<DepotBatchView>;
  listAlerts(depotId: string, thresholds: { lowStockUnits: number; nearExpiryDays: number }): Promise<{
    lowStock: DepotBatchView[];
    nearExpiry: DepotBatchView[];
  }>;
  /**
   * Idempotent: looks up an existing RECEIPT_CONFIRMED movement referencing
   * this batchId first and returns its result unchanged if found. If none
   * is found and no TRANSFER_IN_PENDING movement exists for this batch
   * either, throws NoPendingTransferError (never treats
   * pendingReceiptLooseUnits === 0 alone as proof of prior confirmation).
   * Requires `reason` whenever receivedUnits + damagedUnits < pending.
   */
  confirmReceipt(input: {
    batchId: string;
    receivedUnits: number;
    damagedUnits: number;
    reason?: string;
    performedById: string;
  }): Promise<DepotBatchView>;
}

export interface InventoryMovementRepository {
  listFor(sourceType: InventorySourceType, sourceId: string): Promise<InventoryMovementRecord[]>;
  findByReference(referenceId: string, movementType?: InventoryMovementType): Promise<InventoryMovementRecord | null>;
}

export interface RepositorySet {
  pharmacies: PharmacyRepository;
  companies: CompanyRepository;
  depots: DepotRepository;
  businessDocuments: BusinessDocumentRepository;
  businessVerifications: BusinessVerificationRepository;
  companyDepotAuthorizations: CompanyDepotAuthorizationRepository;
  otp: OtpRepository;
  users: UserRepository;
  products: ProductRepository;
  wholesalePrices: WholesalePriceRepository;
  companyWarehouse: CompanyWarehouseRepository;
  depotInventory: DepotInventoryRepository;
  inventoryMovements: InventoryMovementRepository;
  /** "memory" (dev/test, non-durable) or "prisma" (real persistence). */
  backend: "memory" | "prisma";
}
