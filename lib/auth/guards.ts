import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@/types/domain";
import { IAuthUser, SEED_USERS, Permission, hasPermission, CanonicalRole, toCanonicalRole } from "./rbac";
import { getSession } from "./sessionStore";

export const SESSION_COOKIE_NAME = "medgo_session";

/**
 * Extracts and verifies the authenticated user from cookies or Authorization header.
 *
 * The bearer/cookie token is an opaque, high-entropy value with no embedded
 * identity (see lib/auth/sessionStore.ts) — it is looked up against the
 * server-side session store, which resolves it to a userId. That userId is
 * then resolved against the real user directory (SEED_USERS today; Prisma
 * `User` once Phase 2 lands persistence). There is deliberately no fallback
 * path that fabricates a user from token contents: an unresolvable session
 * or user id means "not authenticated," full stop.
 */
export function resolveUser(req: NextRequest): IAuthUser | null {
  const token =
    req.cookies.get(SESSION_COOKIE_NAME)?.value ||
    req.headers.get("Authorization")?.replace("Bearer ", "");

  const session = getSession(token);
  if (!session) {
    return null;
  }

  const user = SEED_USERS.find((u) => u.id === session.userId);
  if (!user) {
    return null;
  }

  return { ...user, token };
}

/**
 * Requires a valid authenticated session. Use this instead of calling
 * `resolveUser` directly in route handlers so every protected route returns
 * a consistent 401 shape when there is no session.
 */
export function requireAuthenticatedUser(
  req: NextRequest
): { user: IAuthUser } | { errorResponse: NextResponse } {
  const user = resolveUser(req);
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

/**
 * Blocks commercial operations for a business account that isn't active.
 * Today this only checks `isVerified` (always true for seed accounts), but
 * it is the hook Phase 2's real DRAFT/SUBMITTED/APPROVED/SUSPENDED
 * verification lifecycle plugs into — call sites don't need to change when
 * that lands.
 */
export function requireActiveBusiness(
  user: IAuthUser
): { ok: true } | { errorResponse: NextResponse } {
  if (user.isVerified === false) {
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          error: "This business account is not verified or has been suspended. Restricted commercial operations are unavailable.",
          code: "BUSINESS_NOT_ACTIVE",
        },
        { status: 403 }
      ),
    };
  }
  return { ok: true };
}

/**
 * Enforces that the request has one of the allowed roles.
 */
export function requireRole(
  req: NextRequest,
  allowedRoles: UserRole[]
): { user: IAuthUser } | { errorResponse: NextResponse } {
  const user = resolveUser(req);
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Authentication required. Please sign in to proceed." },
        { status: 401 }
      ),
    };
  }

  if (toCanonicalRole(user.role) === CanonicalRole.SUPER_ADMIN) {
    return { user };
  }

  if (!allowedRoles.includes(user.role)) {
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          error: `Access denied. Role ${user.role} does not possess authorization for this action.`,
          requiredRoles: allowedRoles,
        },
        { status: 403 }
      ),
    };
  }

  return { user };
}

/**
 * Enforces that the request possesses a specific granular permission
 */
export function requirePermission(
  req: NextRequest,
  permission: Permission
): { user: IAuthUser } | { errorResponse: NextResponse } {
  const user = resolveUser(req);
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Authentication required. Please sign in to proceed." },
        { status: 401 }
      ),
    };
  }

  if (!hasPermission(user.role, permission)) {
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          error: `Insufficient permissions. Action requires permission: ${permission}.`,
          code: "INSUFFICIENT_PERMISSIONS",
        },
        { status: 403 }
      ),
    };
  }

  return { user };
}

/**
 * Multi-Tenant Data Isolation Guard.
 *
 * Denies access whenever the authenticated user is not SUPER_ADMIN-canonical
 * and a requested tenant id does not exactly match the user's own. Unlike
 * the previous version, this also denies when the user has NO id of the
 * relevant kind at all (e.g. a Company Admin with no pharmacyId requesting
 * pharmacy-scoped data) — a missing id must never be treated as "no
 * restriction applies."
 */
export function enforceTenantBoundary(
  user: IAuthUser,
  target: { pharmacyId?: string; companyId?: string; depotId?: string }
): { isAllowed: boolean; error?: string } {
  if (toCanonicalRole(user.role) === CanonicalRole.SUPER_ADMIN) {
    return { isAllowed: true };
  }

  if (target.pharmacyId && user.pharmacyId !== target.pharmacyId) {
    return {
      isAllowed: false,
      error: "Tenant Isolation Violation: Access denied to foreign pharmacy data.",
    };
  }

  if (target.companyId && user.companyId !== target.companyId) {
    return {
      isAllowed: false,
      error: "Tenant Isolation Violation: Access denied to foreign manufacturer orders.",
    };
  }

  if (target.depotId && user.depotId !== target.depotId) {
    return {
      isAllowed: false,
      error: "Tenant Isolation Violation: Access denied to foreign warehouse depot.",
    };
  }

  return { isAllowed: true };
}

/**
 * Resolves the pharmacyId a request is authorized to act on. Never trusts a
 * client-supplied pharmacyId for a non-admin user — it is only accepted if
 * it exactly matches the authenticated user's own pharmacyId, otherwise the
 * request is rejected outright (rather than silently substituted) so
 * cross-tenant attempts are visible as 403s, not quietly ignored.
 */
export function resolvePharmacyScope(
  user: IAuthUser,
  requestedPharmacyId?: string | null
): { pharmacyId: string } | { errorResponse: NextResponse } {
  if (toCanonicalRole(user.role) === CanonicalRole.SUPER_ADMIN) {
    const id = requestedPharmacyId || user.pharmacyId;
    if (!id) {
      return {
        errorResponse: NextResponse.json(
          { success: false, error: "pharmacyId is required for this request." },
          { status: 400 }
        ),
      };
    }
    return { pharmacyId: id };
  }

  if (!user.pharmacyId) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "This account is not associated with a pharmacy." },
        { status: 403 }
      ),
    };
  }

  if (requestedPharmacyId && requestedPharmacyId !== user.pharmacyId) {
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          error: "Tenant Isolation Violation: Access denied to foreign pharmacy data.",
          code: "TENANT_ISOLATION_VIOLATION",
        },
        { status: 403 }
      ),
    };
  }

  return { pharmacyId: user.pharmacyId };
}

/** Same contract as resolvePharmacyScope, for company-scoped resources. */
export function resolveCompanyScope(
  user: IAuthUser,
  requestedCompanyId?: string | null
): { companyId: string } | { errorResponse: NextResponse } {
  if (toCanonicalRole(user.role) === CanonicalRole.SUPER_ADMIN) {
    const id = requestedCompanyId || user.companyId;
    if (!id) {
      return {
        errorResponse: NextResponse.json(
          { success: false, error: "companyId is required for this request." },
          { status: 400 }
        ),
      };
    }
    return { companyId: id };
  }

  if (!user.companyId) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "This account is not associated with a pharmaceutical company." },
        { status: 403 }
      ),
    };
  }

  if (requestedCompanyId && requestedCompanyId !== user.companyId) {
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          error: "Tenant Isolation Violation: Access denied to foreign company data.",
          code: "TENANT_ISOLATION_VIOLATION",
        },
        { status: 403 }
      ),
    };
  }

  return { companyId: user.companyId };
}

/** Same contract as resolvePharmacyScope, for depot-scoped resources. */
export function resolveDepotScope(
  user: IAuthUser,
  requestedDepotId?: string | null
): { depotId: string } | { errorResponse: NextResponse } {
  if (toCanonicalRole(user.role) === CanonicalRole.SUPER_ADMIN) {
    const id = requestedDepotId || user.depotId;
    if (!id) {
      return {
        errorResponse: NextResponse.json(
          { success: false, error: "depotId is required for this request." },
          { status: 400 }
        ),
      };
    }
    return { depotId: id };
  }

  if (!user.depotId) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "This account is not associated with a depot." },
        { status: 403 }
      ),
    };
  }

  if (requestedDepotId && requestedDepotId !== user.depotId) {
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          error: "Tenant Isolation Violation: Access denied to foreign warehouse depot.",
          code: "TENANT_ISOLATION_VIOLATION",
        },
        { status: 403 }
      ),
    };
  }

  return { depotId: user.depotId };
}
