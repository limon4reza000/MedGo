import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { cancelParentOrder } from "@/lib/b2b/supplierActions";

export async function POST(req: NextRequest, { params }: { params: { parentOrderId: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => ({}));
  if (isSuperAdmin(auth.user) && !body?.reason) {
    return NextResponse.json({ success: false, error: "reason is required for a Super Admin cancellation." }, { status: 400 });
  }

  return withRepositories(async (repos) => {
    const parent = await repos.b2bOrders.findParentById(params.parentOrderId);
    if (!parent) return NextResponse.json({ success: false, error: "Parent order not found." }, { status: 404 });
    if (!isSuperAdmin(auth.user) && parent.pharmacyId !== auth.user.pharmacyId) {
      return NextResponse.json(
        { success: false, error: "Tenant Isolation Violation: Access denied to foreign pharmacy data." },
        { status: 403 }
      );
    }
    try {
      await cancelParentOrder(repos, params.parentOrderId, body?.reason || "Cancelled by pharmacy");
      const updated = await repos.b2bOrders.findParentById(params.parentOrderId);
      return NextResponse.json({ success: true, parent: updated });
    } catch (err: any) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
  });
}
