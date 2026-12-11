/**
 * Thrown when a production deployment has no DATABASE_URL configured and
 * therefore no durable persistence backend. Registration and verification
 * routes must catch this and fail closed (503), never silently falling back
 * to the in-memory adapter in production.
 */
export class PersistenceNotConfiguredError extends Error {
  constructor() {
    super("Persistent database is not configured. This operation is unavailable.");
    this.name = "PersistenceNotConfiguredError";
  }
}

/** Thrown when a warehouse transfer is attempted without an APPROVED CompanyDepotAuthorization for the target depot. */
export class AuthorizationNotApprovedError extends Error {
  constructor() {
    super("No APPROVED authorization exists between this company and depot.");
    this.name = "AuthorizationNotApprovedError";
  }
}

/** Thrown by confirmReceipt when a batchId has no matching TRANSFER_IN_PENDING movement and no prior confirmation — never inferred from a zero counter alone. */
export class NoPendingTransferError extends Error {
  constructor() {
    super("No pending transfer exists for this batch.");
    this.name = "NoPendingTransferError";
  }
}

/** Thrown when a warehouse/depot stock mutation would drive availableUnits below zero. */
export class InsufficientStockError extends Error {
  constructor() {
    super("Insufficient available stock for this operation.");
    this.name = "InsufficientStockError";
  }
}

/** Thrown when a short receipt is reported without a required reason. */
export class ShortReceiptReasonRequiredError extends Error {
  constructor() {
    super("A reason is required when confirming a short receipt.");
    this.name = "ShortReceiptReasonRequiredError";
  }
}

/**
 * Phase 4 — thrown by CreditHoldRepository.createHoldWithAllocations when
 * the atomic (locked) effective-available-credit check fails. Shared here
 * (not in lib/b2b/checkout.ts) so both the memory and Prisma adapters can
 * throw the exact same error type regardless of which one performs the
 * actual locked check.
 */
export class InsufficientCreditError extends Error {
  constructor() {
    super("This checkout would exceed the pharmacy's available credit.");
    this.name = "InsufficientCreditError";
  }
}
