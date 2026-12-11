import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { resolveDepotScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";
import { recordAdminAction } from "@/lib/admin/recordAdminAction";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const scope = resolveDepotScope(auth.user, searchParams.get("depotId"));
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const rules = await repos.depotMarginRules.listForDepot(scope.depotId);
    return NextResponse.json({ success: true, rules });
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ success: false, error: "Request body is required." }, { status: 400 });

  const scope = resolveDepotScope(auth.user, body.depotId);
  if ("errorResponse" in scope) return scope.errorResponse;

  const admin = isSuperAdmin(auth.user);
  if (admin && !body?.reason) {
    return NextResponse.json({ success: false, error: "reason is required for a Super Admin action." }, { status: 400 });
  }

  return withRepositories(async (repos) => {
    const rule = await repos.depotMarginRules.create({
      depotId: scope.depotId,
      companyId: body.companyId ?? null,
      minimumMarginPercent: body.minimumMarginPercent ?? null,
      minimumMarginAmount: body.minimumMarginAmount ?? null,
      handlingFeePerUnit: body.handlingFeePerUnit ?? 0,
    });
    if (admin) {
      await recordAdminAction(repos, auth.user, { action: "CREATE_MARGIN_RULE", resource: `DepotMarginRule:${rule.id}`, targetTenant: { depotId: scope.depotId }, reason: body.reason });
    }
    return NextResponse.json({ success: true, rule }, { status: 201 });
  });
}
