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
  findById(id: string): Promise<CompanyDepotAuthorizationRecord | null>;
  findByPair(companyId: string, depotId: string): Promise<CompanyDepotAuthorizationRecord | null>;
  listByCompany(companyId: string): Promise<CompanyDepotAuthorizationRecord[]>;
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

export interface RepositorySet {
  pharmacies: PharmacyRepository;
  companies: CompanyRepository;
  depots: DepotRepository;
  businessDocuments: BusinessDocumentRepository;
  businessVerifications: BusinessVerificationRepository;
  companyDepotAuthorizations: CompanyDepotAuthorizationRepository;
  otp: OtpRepository;
  users: UserRepository;
  /** "memory" (dev/test, non-durable) or "prisma" (real persistence). */
  backend: "memory" | "prisma";
}
