import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.stockId || !body?.quantity || !body?.kind || !body?.reason) {
    return NextResponse.json({ success: false, error: "stockId, quantity, kind, and reason are required." }, { status: 400 });
  }
  if (!["DAMAGE", "EXPIRY_WRITE_OFF", "CORRECTION"].includes(body.kind)) {
    return NextResponse.json({ success: false, error: "kind must be DAMAGE, EXPIRY_WRITE_OFF, or CORRECTION." }, { status: 400 });
  }

  return withRepositories(async (repos) => {
    const stock = await repos.companyWarehouse.findById(body.stockId);
    if (!stock) return NextResponse.json({ success: false, error: "Warehouse stock not found." }, { status: 404 });
    if (!isSuperAdmin(auth.user) && stock.companyId !== auth.user.companyId) {
      return NextResponse.json(
        { success: false, error: "Tenant Isolation Violation: Access denied to foreign company data." },
        { status: 403 }
      );
    }
    try {
      const updated = await repos.companyWarehouse.adjust({
        stockId: body.stockId,
        quantity: body.quantity,
        kind: body.kind,
        reason: body.reason,
        performedById: auth.user.id,
      });
      return NextResponse.json({ success: true, stock: updated });
    } catch (err: any) {
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
  });
}
