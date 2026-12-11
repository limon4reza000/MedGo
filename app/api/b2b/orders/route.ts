import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { resolvePharmacyScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const scope = resolvePharmacyScope(auth.user, searchParams.get("pharmacyId"));
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const parents = await repos.b2bOrders.listParentsForPharmacy(scope.pharmacyId);
    return NextResponse.json({ success: true, parents });
  });
}
