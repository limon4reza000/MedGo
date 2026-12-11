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
  SupplierType,
  ParentOrderStatus,
  OrderStatus,
  StockLockStatus,
  CreditHoldStatus,
  CreditHoldAllocationStatus,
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
  /** Phase 4 — these already existed on the Prisma Pharmacy model (Phase 1) but were never exposed through this repository interface until the credit-hold checkout needed them. */
  creditLimit: number;
  currentBalance: number;
  createdAt: Date;
  updatedAt: Date;
}

export type PharmacyCreateInput = Omit<
  PharmacyRecord,
  "id" | "code" | "status" | "createdAt" | "updatedAt" | "taxId" | "email" | "upazila" | "postalCode" | "logoUrl" | "latitude" | "longitude" | "depotId" | "creditLimit" | "currentBalance"
> &
  Partial<Pick<PharmacyRecord, "taxId" | "email" | "upazila" | "postalCode" | "logoUrl" | "latitude" | "longitude" | "depotId" | "creditLimit" | "currentBalance">>;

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
  /** Phase 4 — the depot's own acquisition cost for this lot, copied from CompanyWarehouseStock.costPricePerUnit at transfer time. Never exposed to pharmacies/competitors. */
  costPricePerPiece: number;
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

// -----------------------------------------------------------------------------
// PHASE 4 — smart B2B ordering, MOQ, sourcing, reservation, credit hold
// -----------------------------------------------------------------------------

export interface MoqRuleRecord {
  id: string;
  companyId: string;
  medicineId: string | null;
  minOrderAmount: number | null;
  minQuantityUnits: number | null;
  packMultiple: number | null;
  channel: PriceChannel | null;
  isActive: boolean;
}

export type MoqRuleCreateInput = Omit<MoqRuleRecord, "id" | "isActive"> & Partial<Pick<MoqRuleRecord, "isActive">>;

export interface MoqRuleRepository {
  create(input: MoqRuleCreateInput): Promise<MoqRuleRecord>;
  update(id: string, patch: Partial<MoqRuleRecord>): Promise<MoqRuleRecord>;
  findById(id: string): Promise<MoqRuleRecord | null>;
  /** The product-specific rule if one exists, else the company-wide default (medicineId: null), else null. */
  findApplicable(companyId: string, medicineId: string, channel?: PriceChannel): Promise<MoqRuleRecord | null>;
  listForCompany(companyId: string): Promise<MoqRuleRecord[]>;
}

export interface DepotMarginRuleRecord {
  id: string;
  depotId: string;
  companyId: string | null;
  minimumMarginPercent: number | null;
  minimumMarginAmount: number | null;
  handlingFeePerUnit: number;
  isActive: boolean;
}

export type DepotMarginRuleCreateInput = Omit<DepotMarginRuleRecord, "id" | "isActive" | "handlingFeePerUnit"> &
  Partial<Pick<DepotMarginRuleRecord, "isActive" | "handlingFeePerUnit">>;

export interface DepotMarginRuleRepository {
  create(input: DepotMarginRuleCreateInput): Promise<DepotMarginRuleRecord>;
  update(id: string, patch: Partial<DepotMarginRuleRecord>): Promise<DepotMarginRuleRecord>;
  findApplicable(depotId: string, companyId: string): Promise<DepotMarginRuleRecord | null>;
  listForDepot(depotId: string): Promise<DepotMarginRuleRecord[]>;
}

export interface DepotSellingPriceRecord {
  id: string;
  depotId: string;
  companyId: string;
  medicineId: string;
  pricePerPack: number;
  packSize: number;
  unitsPerPack: number;
  currency: string;
  moqPacks: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  isActive: boolean;
}

export type DepotSellingPriceCreateInput = Omit<
  DepotSellingPriceRecord,
  "id" | "currency" | "moqPacks" | "isActive" | "effectiveFrom" | "effectiveTo"
> &
  Partial<Pick<DepotSellingPriceRecord, "currency" | "moqPacks" | "isActive" | "effectiveFrom" | "effectiveTo">>;

export interface DepotSellingPriceRepository {
  create(input: DepotSellingPriceCreateInput): Promise<DepotSellingPriceRecord>;
  update(id: string, patch: Partial<DepotSellingPriceRecord>): Promise<DepotSellingPriceRecord>;
  findById(id: string): Promise<DepotSellingPriceRecord | null>;
  listActiveForMedicine(medicineId: string, depotId?: string): Promise<DepotSellingPriceRecord[]>;
  listForDepot(depotId: string): Promise<DepotSellingPriceRecord[]>;
}

export interface OrderItemRecord {
  id: string;
  orderId: string;
  medicineId: string;
  orderedQty: number;
  looseUnitsBilled: number;
  unitTradePrice: number;
  netItemTotal: number;
}

export interface SuborderRecord {
  id: string;
  orderNumber: string;
  pharmacyId: string;
  depotId: string | null;
  companyId: string | null;
  supplierType: SupplierType;
  parentOrderId: string | null;
  placedById: string;
  status: OrderStatus;
  netPayableAmount: number;
  grossAmount: number;
  supplierAcceptedAt: Date | null;
  supplierRejectedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  items: OrderItemRecord[];
}

export interface ParentOrderRecord {
  id: string;
  orderNumber: string;
  pharmacyId: string;
  placedById: string;
  status: ParentOrderStatus;
  grandTotal: number;
  clientRequestId: string;
  createdAt: Date;
  suborders: SuborderRecord[];
}

export interface CreateSuborderInput {
  pharmacyId: string;
  placedById: string;
  supplierType: SupplierType;
  depotId?: string | null;
  companyId?: string | null;
  grossAmount: number;
  netPayableAmount: number;
  items: Array<{ medicineId: string; orderedQty: number; looseUnitsBilled: number; unitTradePrice: number; netItemTotal: number }>;
}

export interface B2BOrderRepository {
  /** Atomically creates the ParentOrder + all suborders + OrderItems. Does not touch stock/credit (callers reserve/hold first). */
  createParentOrder(input: {
    pharmacyId: string;
    placedById: string;
    clientRequestId: string;
    grandTotal: number;
    suborders: CreateSuborderInput[];
  }): Promise<ParentOrderRecord>;
  findParentByClientRequestId(clientRequestId: string): Promise<ParentOrderRecord | null>;
  findParentById(id: string): Promise<ParentOrderRecord | null>;
  listParentsForPharmacy(pharmacyId: string): Promise<ParentOrderRecord[]>;
  listAllParents(filter?: { pharmacyId?: string }): Promise<ParentOrderRecord[]>;
  findSuborderById(id: string): Promise<SuborderRecord | null>;
  listSubordersForCompany(companyId: string, filter?: { status?: OrderStatus }): Promise<SuborderRecord[]>;
  listSubordersForDepot(depotId: string, filter?: { status?: OrderStatus }): Promise<SuborderRecord[]>;
  listAllSuborders(filter?: { companyId?: string; depotId?: string }): Promise<SuborderRecord[]>;
  /** Transitions a suborder's status and recalculates the parent's derived status in the same call. */
  updateSuborderStatus(
    id: string,
    status: OrderStatus,
    extra?: { rejectionReason?: string }
  ): Promise<SuborderRecord>;
  recalculateParentStatus(parentOrderId: string): Promise<ParentOrderRecord>;
}

export interface SourcingDecisionLogRepository {
  record(input: {
    parentOrderId: string;
    medicineId: string;
    selectedSourceType: string;
    selectedSourceId: string;
    reason: string;
    alternativesConsidered: unknown;
  }): Promise<void>;
  listForParent(parentOrderId: string): Promise<
    Array<{ id: string; medicineId: string; selectedSourceType: string; selectedSourceId: string; reason: string; alternativesConsidered: unknown; createdAt: Date }>
  >;
}

export interface ReservationRecord {
  id: string;
  lockToken: string;
  orderId: string | null;
  orderItemId: string | null;
  medicineId: string;
  sourceType: InventorySourceType;
  sourceId: string;
  quantityReserved: number;
  status: StockLockStatus;
  expiresAt: Date;
}

export interface ReservationRepository {
  /**
   * Reserve: available -qty, reserved +qty on the named source row,
   * performed atomically with the StockReservation row write. Idempotent on
   * lockToken — a retried call with the same token returns the existing
   * reservation instead of double-reserving.
   */
  reserve(input: {
    lockToken: string;
    medicineId: string;
    sourceType: InventorySourceType;
    sourceId: string;
    quantity: number;
    expiresAt: Date;
    orderItemId?: string;
  }): Promise<ReservationRecord>;
  /** Commit: reserved -qty only. available was already decremented at reserve time and is never touched again here. */
  commit(reservationId: string): Promise<ReservationRecord>;
  /** Release (reject/cancel/expire): reserved -qty, available +qty (restored). Idempotent — a no-op if already released/expired/committed. */
  release(reservationId: string, reason: "REJECTED" | "CANCELLED" | "EXPIRED"): Promise<ReservationRecord>;
  /**
   * Corrected cancellation/reversal path for a reservation that has
   * ALREADY been committed (stock was allocated, order accepted). `commit`
   * only ever decremented `reserved` (available was already decremented at
   * reserve time and never touched again by commit) — so reversing a
   * committed reservation must explicitly restore `available` by the full
   * quantity, which `release` deliberately does NOT do for a COMMITTED row
   * (release is a no-op on anything other than ACTIVE, by design, to avoid
   * double-restoring an already-committed/released reservation). Idempotent:
   * a no-op if the reservation is not currently COMMITTED.
   */
  reverseCommitted(reservationId: string): Promise<ReservationRecord>;
  findById(id: string): Promise<ReservationRecord | null>;
  findByOrderItemId(orderItemId: string): Promise<ReservationRecord | null>;
  listByOrderId(orderId: string): Promise<ReservationRecord[]>;
  attachOrder(reservationId: string, orderId: string): Promise<ReservationRecord>;
}

export interface CreditHoldRecord {
  id: string;
  pharmacyId: string;
  parentOrderId: string;
  amount: number;
  status: CreditHoldStatus;
}

export interface CreditHoldAllocationRecord {
  id: string;
  creditHoldId: string;
  orderId: string;
  amount: number;
  status: CreditHoldAllocationStatus;
}

export interface CreditHoldRepository {
  /** Sum of amount across this pharmacy's ACTIVE/PARTIALLY_RELEASED holds — what an effective-available-credit check must subtract. Informational only (e.g. for display) — createHoldWithAllocations re-checks this itself, inside its own lock, so this read alone is never the basis for a pass/fail decision. */
  sumActiveForPharmacy(pharmacyId: string): Promise<number>;
  /**
   * Atomically (locked on pharmacyId): re-reads the current sum of active
   * holds, checks `sum + amount <= availableCreditLimit`, and only then
   * creates the hold plus one CreditHoldAllocation per suborder — all
   * inside the same critical section, which is what actually prevents two
   * concurrent checkouts from each passing an independent, stale check.
   * Throws InsufficientCreditError (lib/db/errors.ts) if the check fails;
   * creates nothing in that case.
   */
  createHoldWithAllocations(input: {
    pharmacyId: string;
    parentOrderId: string;
    amount: number;
    availableCreditLimit: number;
    allocations: Array<{ orderId: string; amount: number }>;
  }): Promise<CreditHoldRecord>;
  /** Consume (on suborder invoiced): marks that suborder's allocation CONSUMED exactly once; no-op if already consumed/released. */
  consumeAllocation(orderId: string): Promise<CreditHoldAllocationRecord>;
  /** Release (on suborder reject/cancel/unfulfilled remainder): marks that suborder's allocation RELEASED exactly once; no-op if already applied. */
  releaseAllocation(orderId: string): Promise<CreditHoldAllocationRecord>;
  findByParentOrderId(parentOrderId: string): Promise<CreditHoldRecord | null>;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  orderId: string;
  pharmacyId: string;
  netPayable: number;
  dueDate: Date;
}

export interface LedgerTransactionRecord {
  id: string;
  pharmacyId: string;
  orderId: string | null;
  transactionType: string;
  amount: number;
  previousBalance: number;
  newBalance: number;
  referenceNumber: string;
}

export interface InvoiceRepository {
  /** Gives the existing-but-unused Invoice model its first real write path: one invoice per suborder, created when that suborder is accepted/invoiced. */
  createForSuborder(input: { orderId: string; pharmacyId: string; companyName: string; netPayable: number }): Promise<InvoiceRecord>;
}

export interface LedgerRepository {
  /** Gives the existing-but-unused LedgerTransaction model its first real write path. previousBalance/newBalance are read-then-written atomically by the caller's lock, same pharmacyId lock the credit hold uses. */
  createDebit(input: { pharmacyId: string; orderId: string; amount: number; previousBalance: number }): Promise<LedgerTransactionRecord>;
  createAdjustment(input: { pharmacyId: string; orderId: string; amount: number; previousBalance: number; notes: string }): Promise<LedgerTransactionRecord>;
}

export interface AuditLogRepository {
  record(input: { userId: string; action: string; resource: string; metadata?: unknown }): Promise<void>;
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
  moqRules: MoqRuleRepository;
  depotMarginRules: DepotMarginRuleRepository;
  depotSellingPrices: DepotSellingPriceRepository;
  b2bOrders: B2BOrderRepository;
  sourcingLogs: SourcingDecisionLogRepository;
  reservations: ReservationRepository;
  creditHolds: CreditHoldRepository;
  invoices: InvoiceRepository;
  ledger: LedgerRepository;
  auditLog: AuditLogRepository;
  /** "memory" (dev/test, non-durable) or "prisma" (real persistence). */
  backend: "memory" | "prisma";
}
