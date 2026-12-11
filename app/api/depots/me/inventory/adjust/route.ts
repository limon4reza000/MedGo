import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.batchId || !body?.quantity || !body?.kind || !body?.reason) {
    return NextResponse.json({ success: false, error: "batchId, quantity, kind, and reason are required." }, { status: 400 });
  }
  if (!["DAMAGE", "EXPIRY_WRITE_OFF", "CORRECTION"].includes(body.kind)) {
    return NextResponse.json({ success: false, error: "kind must be DAMAGE, EXPIRY_WRITE_OFF, or CORRECTION." }, { status: 400 });
  }

  return withRepositories(async (repos) => {
    const batch = await repos.depotInventory.findById(body.batchId);
    if (!batch) return NextResponse.json({ success: false, error: "Batch not found." }, { status: 404 });
    if (!isSuperAdmin(auth.user) && batch.depotId !== auth.user.depotId) {
      return NextResponse.json(
        { success: false, error: "Tenant Isolation Violation: Access denied to foreign warehouse depot." },
        { status: 403 }
      );
    }
    try {
      const updated = await repos.depotInventory.adjust({
        batchId: body.batchId,
        quantity: body.quantity,
        kind: body.kind,
        reason: body.reason,
        performedById: auth.user.id,
      });
      return NextResponse.json({ success: true, batch: updated });
    } catch (err: any) {
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
  });
}
