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
    const existing = await repos.moqRules.findById(params.id);
    if (!existing) return NextResponse.json({ success: false, error: "MOQ rule not found." }, { status: 404 });

    const admin = isSuperAdmin(auth.user);
    if (!admin && existing.companyId !== auth.user.companyId) {
      return NextResponse.json({ success: false, error: "Tenant Isolation Violation: Access denied to foreign company data." }, { status: 403 });
    }
    if (admin && !body?.reason) {
      return NextResponse.json({ success: false, error: "reason is required for a Super Admin action." }, { status: 400 });
    }

    const patch: Record<string, unknown> = {};
    for (const field of ["minOrderAmount", "minQuantityUnits", "packMultiple", "channel", "isActive"] as const) {
      if (body[field] !== undefined) patch[field] = body[field];
    }
    const rule = await repos.moqRules.update(params.id, patch as any);
    if (admin) {
      await recordAdminAction(repos, auth.user, { action: "UPDATE_MOQ_RULE", resource: `MoqRule:${params.id}`, targetTenant: { companyId: existing.companyId }, reason: body.reason });
    }
    return NextResponse.json({ success: true, rule });
  });
}
