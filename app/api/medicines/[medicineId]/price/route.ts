import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { serializePriceForCaller } from "@/lib/pricing/serializers";

/**
 * Single endpoint for all callers — serialization varies by caller, never a
 * separate per-role route. Cost fields never appear here regardless of
 * caller: this endpoint only ever reads WholesalePrice, never
 * CompanyWarehouseStock.
 */
export async function GET(req: NextRequest, { params }: { params: { medicineId: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  return withRepositories(async (repos) => {
    const product = await repos.products.findById(params.medicineId);
    if (!product || product.approvalStatus !== "PUBLISHED") {
      return NextResponse.json({ success: false, error: "Product not found or not published." }, { status: 404 });
    }
    const prices = await repos.wholesalePrices.listActiveForMedicine(params.medicineId);
    const view = serializePriceForCaller(prices, auth.user, product.companyId);
    return NextResponse.json({ success: true, prices: view });
  });
}
