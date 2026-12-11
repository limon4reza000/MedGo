import { NextResponse } from "next/server";
import { getRepositories, PersistenceNotConfiguredError } from "./getRepositories";
import type { RepositorySet } from "./repositories/types";

/**
 * Wraps a route handler body with repository access, guaranteeing that a
 * production deployment with no DATABASE_URL fails safely (503) instead of
 * silently running on the in-memory adapter.
 */
export async function withRepositories<T>(
  handler: (repos: RepositorySet) => Promise<T>
): Promise<T | NextResponse> {
  let repos: RepositorySet;
  try {
    repos = getRepositories();
  } catch (err) {
    if (err instanceof PersistenceNotConfiguredError) {
      return NextResponse.json(
        {
          success: false,
          error: "Persistent database is not configured. Registration and verification are unavailable.",
          code: "PERSISTENCE_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }
    throw err;
  }
  return handler(repos);
}
