import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { resolveCompanyScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const scope = resolveCompanyScope(auth.user, searchParams.get("companyId"));
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const stock = await repos.companyWarehouse.listForCompany(scope.companyId);
    // costPricePerUnit is only ever safe to return here because this route
    // is already scoped to the owning company admin / super admin via
    // resolveCompanyScope above — never reused for a pharmacy/depot-facing
    // read path.
    return NextResponse.json({ success: true, stock });
  });
}

/** Create/receive is the create action for a batchNumber+medicine+company row — no separate "receive" route. */
export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.medicineId || !body?.batchNumber || !body?.expiryDate || body.costPricePerUnit == null || !body.quantity) {
    return NextResponse.json(
      { success: false, error: "medicineId, batchNumber, expiryDate, costPricePerUnit, and quantity are required." },
      { status: 400 }
    );
  }

  const scope = resolveCompanyScope(auth.user, body.companyId);
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const product = await repos.products.findById(body.medicineId);
    if (!product || (!isSuperAdmin(auth.user) && product.companyId !== scope.companyId)) {
      return NextResponse.json({ success: false, error: "This product does not belong to your company." }, { status: 403 });
    }
    const stock = await repos.companyWarehouse.receive({
      companyId: scope.companyId,
      medicineId: body.medicineId,
      batchNumber: body.batchNumber,
      expiryDate: new Date(body.expiryDate),
      costPricePerUnit: body.costPricePerUnit,
      quantity: body.quantity,
      performedById: auth.user.id,
    });
    return NextResponse.json({ success: true, stock }, { status: 201 });
  });
}
