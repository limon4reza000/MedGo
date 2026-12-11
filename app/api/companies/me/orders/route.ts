import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { resolveCompanyScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const scope = resolveCompanyScope(auth.user, searchParams.get("companyId"));
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const orders = await repos.b2bOrders.listSubordersForCompany(scope.companyId, { status: (searchParams.get("status") as any) || undefined });
    return NextResponse.json({ success: true, orders });
  });
}
