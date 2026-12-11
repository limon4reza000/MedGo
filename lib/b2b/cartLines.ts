import type { RepositorySet } from "@/lib/db/repositories/types";
import type { CartLine } from "@/lib/sourcing/sourcingEngine";
import { normalizeToLooseUnits } from "@/lib/sourcing/moqEngine";

export interface RawCartItem {
  medicineId: string;
  orderedQty: number;
  orderedUnit: "PIECE" | "STRIP" | "BOX";
}

/** Resolves raw cart items (client-supplied quantities only — never a client-supplied price) into server-validated CartLines. */
export async function buildCartLines(repos: RepositorySet, items: RawCartItem[]): Promise<CartLine[]> {
  const lines: CartLine[] = [];
  for (const item of items) {
    const product = await repos.products.findById(item.medicineId);
    if (!product || product.approvalStatus !== "PUBLISHED" || !product.companyId) {
      throw new Error(`Medicine ${item.medicineId} is not a published, company-owned product.`);
    }
    const requestedLooseUnits = normalizeToLooseUnits(product, item.orderedQty, item.orderedUnit);
    const prices = await repos.wholesalePrices.listActiveForMedicine(item.medicineId, "COMPANY_DIRECT" as any);
    const activePrice = prices.find((p) => p.companyId === product.companyId);
    const unitPrice = activePrice ? activePrice.pricePerPack / (activePrice.packSize * activePrice.unitsPerPack) : 0;
    lines.push({ medicineId: item.medicineId, companyId: product.companyId, requestedLooseUnits, companyDirectUnitPrice: unitPrice });
  }
  return lines;
}
