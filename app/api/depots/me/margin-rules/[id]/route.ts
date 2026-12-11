import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { recordAdminAction } from "@/lib/admin/recordAdminAction";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ success: false, error: "Request body is required." }, { status: 400 });

  return withRepositories(async (repos) => {
    const rules = await repos.depotMarginRules.listForDepot(auth.user.depotId || "");
    const existing = isSuperAdmin(auth.user) ? { depotId: body.depotId, id: params.id } : rules.find((r) => r.id === params.id);
    if (!existing) return NextResponse.json({ success: false, error: "Margin rule not found." }, { status: 404 });

    const admin = isSuperAdmin(auth.user);
    if (admin && !body?.reason) {
      return NextResponse.json({ success: false, error: "reason is required for a Super Admin action." }, { status: 400 });
    }

    const patch: Record<string, unknown> = {};
    for (const field of ["minimumMarginPercent", "minimumMarginAmount", "handlingFeePerUnit", "isActive"] as const) {
      if (body[field] !== undefined) patch[field] = body[field];
    }
    const rule = await repos.depotMarginRules.update(params.id, patch as any);
    if (admin) {
      await recordAdminAction(repos, auth.user, { action: "UPDATE_MARGIN_RULE", resource: `DepotMarginRule:${params.id}`, targetTenant: { depotId: body.depotId || auth.user.depotId }, reason: body.reason });
    }
    return NextResponse.json({ success: true, rule });
  });
}
