import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { resolveCompanyScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";
import { recordAdminAction } from "@/lib/admin/recordAdminAction";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const scope = resolveCompanyScope(auth.user, searchParams.get("companyId"));
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const rules = await repos.moqRules.listForCompany(scope.companyId);
    return NextResponse.json({ success: true, rules });
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ success: false, error: "Request body is required." }, { status: 400 });

  const scope = resolveCompanyScope(auth.user, body.companyId);
  if ("errorResponse" in scope) return scope.errorResponse;

  const admin = isSuperAdmin(auth.user);
  if (admin && !body?.reason) {
    return NextResponse.json({ success: false, error: "reason is required for a Super Admin action." }, { status: 400 });
  }

  return withRepositories(async (repos) => {
    const rule = await repos.moqRules.create({
      companyId: scope.companyId,
      medicineId: body.medicineId ?? null,
      minOrderAmount: body.minOrderAmount ?? null,
      minQuantityUnits: body.minQuantityUnits ?? null,
      packMultiple: body.packMultiple ?? null,
      channel: body.channel ?? null,
    });
    if (admin) {
      await recordAdminAction(repos, auth.user, { action: "CREATE_MOQ_RULE", resource: `MoqRule:${rule.id}`, targetTenant: { companyId: scope.companyId }, reason: body.reason });
    }
    return NextResponse.json({ success: true, rule }, { status: 201 });
  });
}
