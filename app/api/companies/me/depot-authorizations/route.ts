import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { resolveCompanyScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";

/**
 * Company-initiated authorization request. Admins never "create" a row
 * directly — they only act on an existing one via
 * /api/admin/depot-authorizations/[id]/{approve,reject,suspend,revoke}.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.depotId || typeof body.depotId !== "string") {
    return NextResponse.json({ success: false, error: "depotId is required." }, { status: 400 });
  }

  const scope = resolveCompanyScope(auth.user, body.companyId);
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const authorization = await repos.companyDepotAuthorizations.requestAuthorization(
      scope.companyId,
      body.depotId,
      auth.user.id
    );
    return NextResponse.json({ success: true, authorization }, { status: 201 });
  });
}
