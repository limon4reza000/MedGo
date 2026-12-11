/**
 * Additive authentication helpers for Phase 2.
 *
 * Phase 1's `resolveUser` (lib/auth/guards.ts) only resolves identity
 * against `SEED_USERS`, an in-memory demo array — it has no knowledge of
 * accounts created through Phase 2 registration, which live in the
 * repository layer (lib/db/getRepositories.ts). Rather than changing
 * `resolveUser`'s signature (synchronous, called from ~20 existing Phase 1
 * routes) this module adds a parallel async resolver that checks both
 * sources, so newly registered pharmacy/company/depot accounts can log in
 * and use their own profile/verification endpoints without touching any
 * existing Phase 1 route or test.
 */

import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "./guards";
import { getSession } from "./sessionStore";
import { getRepositories } from "../db/getRepositories";
import { SEED_USERS, IAuthUser, CanonicalRole, toCanonicalRole } from "./rbac";
import { UserRole } from "@/types/domain";

export async function resolveUserAsync(req: NextRequest): Promise<IAuthUser | null> {
  const token =
    req.cookies.get(SESSION_COOKIE_NAME)?.value ||
    req.headers.get("Authorization")?.replace("Bearer ", "");

  const session = getSession(token);
  if (!session) return null;

  const seedUser = SEED_USERS.find((u) => u.id === session.userId);
  if (seedUser) return { ...seedUser, token };

  const repos = getRepositories();
  const user = await repos.users.findById(session.userId);
  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    phone: user.phone,
    email: user.email,
    fullName: user.fullName,
    role: user.role as unknown as UserRole,
    pharmacyId: user.pharmacyId || undefined,
    companyId: user.companyId || undefined,
    depotId: user.depotManagedId || undefined,
    isVerified: true,
    token,
  };
}

export async function requireAuthenticatedUserAsync(
  req: NextRequest
): Promise<{ user: IAuthUser } | { errorResponse: NextResponse }> {
  const user = await resolveUserAsync(req);
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Authentication required. Please sign in to proceed." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export function isSuperAdmin(user: IAuthUser): boolean {
  return toCanonicalRole(user.role) === CanonicalRole.SUPER_ADMIN;
}
