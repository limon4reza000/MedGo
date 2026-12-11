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
