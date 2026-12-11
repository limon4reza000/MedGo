import { PersistenceNotConfiguredError } from "./errors";
import type { RepositorySet } from "./repositories/types";
import { createMemoryRepositorySet } from "./adapters/memory";
import { createPrismaRepositorySet } from "./adapters/prisma";

/**
 * Single selection point for Phase 2 persistence.
 *
 *   DATABASE_URL set              -> Prisma adapter (real persistence).
 *   DATABASE_URL unset, non-prod  -> in-memory adapter (dev/test only, see
 *                                    lib/db/adapters/memory/index.ts for why
 *                                    this is never production-safe).
 *   DATABASE_URL unset, prod      -> throws PersistenceNotConfiguredError.
 *                                    Route handlers must catch this and
 *                                    return 503, never fall back silently.
 */
export function getRepositories(): RepositorySet {
  const hasDatabaseUrl = !!process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0;

  if (hasDatabaseUrl) {
    return createPrismaRepositorySet();
  }

  if (process.env.NODE_ENV === "production") {
    throw new PersistenceNotConfiguredError();
  }

  return createMemoryRepositorySet();
}

export { PersistenceNotConfiguredError };
