import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { AuthorizationNotApprovedError, InsufficientStockError } from "@/lib/db/errors";

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.stockId || !body?.depotId || !body?.quantity || !body?.batchNumber || !body?.expiryDate || !body?.clientRequestId) {
    return NextResponse.json(
      { success: false, error: "stockId, depotId, quantity, batchNumber, expiryDate, and clientRequestId are required." },
      { status: 400 }
    );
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
      const result = await repos.companyWarehouse.transfer({
        companyId: stock.companyId,
        medicineId: stock.medicineId,
        depotId: body.depotId,
        stockId: body.stockId,
        quantity: body.quantity,
        batchNumber: body.batchNumber,
        expiryDate: new Date(body.expiryDate),
        performedById: auth.user.id,
        clientRequestId: body.clientRequestId,
      });
      return NextResponse.json({ success: true, ...result }, { status: 201 });
    } catch (err: any) {
      if (err instanceof AuthorizationNotApprovedError) {
        return NextResponse.json({ success: false, error: err.message }, { status: 403 });
      }
      if (err instanceof InsufficientStockError) {
        return NextResponse.json({ success: false, error: err.message }, { status: 409 });
      }
      return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
  });
}
