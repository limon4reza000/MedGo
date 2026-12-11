import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

/**
 * Company-initiated request to be authorized against a depot. Never trusts
 * the path's companyId for authorization — the caller must actually be
 * that company's admin (or Super Admin acting on its behalf).
 */
export async function POST(req: NextRequest, { params }: { params: { companyId: string; depotId: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!isSuperAdmin(auth.user) && auth.user.companyId !== params.companyId) {
    return NextResponse.json(
      { success: false, error: "Tenant Isolation Violation: Access denied to foreign company data." },
      { status: 403 }
    );
  }

  return withRepositories(async (repos) => {
    const [company, depot] = await Promise.all([
      repos.companies.findById(params.companyId),
      repos.depots.findById(params.depotId),
    ]);
    if (!company || !depot) {
      return NextResponse.json({ success: false, error: "Company or depot not found." }, { status: 404 });
    }
    if (company.status !== "APPROVED" || depot.status !== "APPROVED") {
      return NextResponse.json(
        { success: false, error: "Both the company and the depot must be fully approved before requesting authorization." },
        { status: 409 }
      );
    }

    const existing = await repos.companyDepotAuthorizations.findByPair(params.companyId, params.depotId);
    if (existing) {
      return NextResponse.json(
        { success: false, error: "An authorization request already exists for this company and depot.", authorization: existing },
        { status: 409 }
      );
    }

    const authorization = await repos.companyDepotAuthorizations.create(params.companyId, params.depotId);
    return NextResponse.json({ success: true, authorization }, { status: 201 });
  });
}
