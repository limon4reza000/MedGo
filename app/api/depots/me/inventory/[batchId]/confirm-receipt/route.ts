import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { NoPendingTransferError, ShortReceiptReasonRequiredError } from "@/lib/db/errors";

export async function POST(req: NextRequest, { params }: { params: { batchId: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (body?.receivedUnits == null || body?.damagedUnits == null) {
    return NextResponse.json({ success: false, error: "receivedUnits and damagedUnits are required." }, { status: 400 });
  }

  return withRepositories(async (repos) => {
    const batch = await repos.depotInventory.findById(params.batchId);
    if (!batch) return NextResponse.json({ success: false, error: "Batch not found." }, { status: 404 });
    if (!isSuperAdmin(auth.user) && batch.depotId !== auth.user.depotId) {
      return NextResponse.json(
        { success: false, error: "Tenant Isolation Violation: Access denied to foreign warehouse depot." },
        { status: 403 }
      );
    }
    try {
      const updated = await repos.depotInventory.confirmReceipt({
        batchId: params.batchId,
        receivedUnits: body.receivedUnits,
        damagedUnits: body.damagedUnits,
        reason: body.reason,
        performedById: auth.user.id,
      });
      return NextResponse.json({ success: true, batch: updated });
    } catch (err: any) {
      if (err instanceof NoPendingTransferError) {
        return NextResponse.json({ success: false, error: err.message }, { status: 409 });
      }
      if (err instanceof ShortReceiptReasonRequiredError) {
        return NextResponse.json({ success: false, error: err.message }, { status: 400 });
      }
      return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
  });
}
