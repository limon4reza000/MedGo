import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

/**
 * Lists this company's CompanyDepotAuthorization records (pending, approved,
 * revoked, etc). Deliberately a separate path from the pre-existing
 * GET /api/companies/[companyId]/depots (which lists depots a company's
 * MPOs cover, backed by lib/mockDb) — this endpoint is Phase 2's real,
 * FK-based authorization list and must not collide with or replace that
 * pre-existing route.
 */
export async function GET(req: NextRequest, { params }: { params: { companyId: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!isSuperAdmin(auth.user) && auth.user.companyId !== params.companyId) {
    return NextResponse.json(
      { success: false, error: "Tenant Isolation Violation: Access denied to foreign company data." },
      { status: 403 }
    );
  }

  return withRepositories(async (repos) => {
    const authorizations = await repos.companyDepotAuthorizations.listByCompany(params.companyId);
    return NextResponse.json({ success: true, authorizations });
  });
}
