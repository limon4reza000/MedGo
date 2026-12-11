import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { serializePriceForCaller } from "@/lib/pricing/serializers";

const LOW_STOCK_THRESHOLD = 50;

/**
 * Read-only Phase 3 catalog integration for pharmacies. PUBLISHED products
 * only. Availability is a simple enum derived purely from
 * availableLooseUnits summed across a medicine's depot batches — NOT
 * filtered on receiptConfirmedAt, since legacy/pre-Phase-3 batches
 * legitimately have that field null while already carrying real available
 * stock. A pending (unconfirmed) transfer can never inflate this figure:
 * its units live in pendingReceiptLooseUnits, never in availableLooseUnits,
 * until confirmReceipt moves them. No raw quantity, no depot breakdown, no
 * reserved/damaged/pending counts, and no cost figure are ever returned —
 * only the enum. No checkout, cart, MOQ, or sourcing logic here — that is
 * Phase 4 scope.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  return withRepositories(async (repos) => {
    const products = await repos.products.listPublished();
    const results = await Promise.all(
      products.map(async (product) => {
        const [prices, batches] = await Promise.all([
          repos.wholesalePrices.listActiveForMedicine(product.id),
          repos.depotInventory.listAll({ medicineId: product.id }),
        ]);
        const totalAvailable = batches.reduce((sum, b) => sum + b.availableLooseUnits, 0);
        const availability: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" =
          totalAvailable === 0 ? "OUT_OF_STOCK" : totalAvailable <= LOW_STOCK_THRESHOLD ? "LOW_STOCK" : "IN_STOCK";
        return {
          id: product.id,
          code: product.code,
          brandName: product.brandName,
          genericName: product.genericName,
          dosageForm: product.dosageForm,
          strength: product.strength,
          manufacturer: product.manufacturer,
          availability,
          prices: serializePriceForCaller(prices, auth.user, product.companyId),
        };
      })
    );
    return NextResponse.json({ success: true, medicines: results });
  });
}
