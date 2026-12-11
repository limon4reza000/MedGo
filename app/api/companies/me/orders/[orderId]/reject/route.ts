import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { rejectSuborder, SuborderNotFoundError, InvalidSuborderTransitionError } from "@/lib/b2b/supplierActions";
import { recordAdminAction } from "@/lib/admin/recordAdminAction";

export async function POST(req: NextRequest, { params }: { params: { orderId: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => ({}));
  if (!body?.reason) return NextResponse.json({ success: false, error: "reason is required." }, { status: 400 });

  return withRepositories(async (repos) => {
    const order = await repos.b2bOrders.findSuborderById(params.orderId);
    if (!order) return NextResponse.json({ success: false, error: "Order not found." }, { status: 404 });

    const admin = isSuperAdmin(auth.user);
    if (!admin && order.companyId !== auth.user.companyId) {
      return NextResponse.json({ success: false, error: "Tenant Isolation Violation: Access denied to foreign company data." }, { status: 403 });
    }

    try {
      const updated = await rejectSuborder(repos, params.orderId, body.reason, auth.user.id);
      if (admin) {
        await recordAdminAction(repos, auth.user, { action: "REJECT_COMPANY_ORDER", resource: `Order:${params.orderId}`, targetTenant: { companyId: order.companyId! }, reason: body.reason });
      }
      return NextResponse.json({ success: true, order: updated });
    } catch (err: any) {
      if (err instanceof InvalidSuborderTransitionError) return NextResponse.json({ success: false, error: err.message }, { status: 409 });
      if (err instanceof SuborderNotFoundError) return NextResponse.json({ success: false, error: err.message }, { status: 404 });
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
  });
}
