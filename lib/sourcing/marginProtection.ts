import type { RepositorySet } from "@/lib/db/repositories/types";

export interface AllocatableLot {
  costPricePerPiece: number;
  availableLooseUnits: number;
}

/**
 * Conservative cost basis: the HIGHEST cost among lots that could actually
 * be allocated for this request (never the cheapest or an average) —
 * guarantees the margin floor holds even in the worst case FEFO could pull
 * from.
 */
export function highestAllocatableCost(lots: AllocatableLot[]): number {
  const eligible = lots.filter((l) => l.availableLooseUnits > 0);
  if (eligible.length === 0) return 0;
  return Math.max(...eligible.map((l) => l.costPricePerPiece));
}

/** Normalizes a pack-based selling price to a per-loose-unit price so cost (per-piece) and price (per-pack) are compared consistently. */
export function perUnitSellingPrice(pricePerPack: number, packSize: number, unitsPerPack: number): number {
  const totalUnits = packSize * unitsPerPack;
  if (totalUnits <= 0) return pricePerPack;
  return pricePerPack / totalUnits;
}

export interface MarginValidationResult {
  ok: boolean;
  effectiveCostPerUnit: number;
  sellingPricePerUnit: number;
  reason?: string;
}

export function validateMargin(
  sellingPricePerUnit: number,
  effectiveCostPerUnit: number,
  rule: { minimumMarginPercent: number | null; minimumMarginAmount: number | null; handlingFeePerUnit: number } | null
): MarginValidationResult {
  const cost = effectiveCostPerUnit + (rule?.handlingFeePerUnit || 0);
  const marginAmount = sellingPricePerUnit - cost;
  const marginPercent = cost > 0 ? (marginAmount / cost) * 100 : marginAmount > 0 ? 100 : 0;

  if (rule?.minimumMarginPercent != null && marginPercent < rule.minimumMarginPercent) {
    return { ok: false, effectiveCostPerUnit: cost, sellingPricePerUnit, reason: `Margin ${marginPercent.toFixed(2)}% is below the required ${rule.minimumMarginPercent}%.` };
  }
  if (rule?.minimumMarginAmount != null && marginAmount < rule.minimumMarginAmount) {
    return { ok: false, effectiveCostPerUnit: cost, sellingPricePerUnit, reason: `Margin amount ${marginAmount.toFixed(2)} is below the required ${rule.minimumMarginAmount}.` };
  }
  if (sellingPricePerUnit < cost) {
    return { ok: false, effectiveCostPerUnit: cost, sellingPricePerUnit, reason: "Selling price is below acquisition cost." };
  }
  return { ok: true, effectiveCostPerUnit: cost, sellingPricePerUnit };
}

/** Full check: loads the depot's applicable margin rule and its allocatable batch lots for this medicine, then validates. */
export async function validateDepotSellingPrice(
  repos: RepositorySet,
  depotId: string,
  companyId: string,
  medicineId: string,
  pricePerPack: number,
  packSize: number,
  unitsPerPack: number
): Promise<MarginValidationResult> {
  const [rule, batches] = await Promise.all([
    repos.depotMarginRules.findApplicable(depotId, companyId),
    repos.depotInventory.listForDepot(depotId, { medicineId }),
  ]);
  const lots = batches
    .filter((b) => b.sourceCompanyId === companyId)
    .map((b) => ({ costPricePerPiece: b.costPricePerPiece, availableLooseUnits: b.availableLooseUnits }));
  const effectiveCost = highestAllocatableCost(lots);
  const sellingPerUnit = perUnitSellingPrice(pricePerPack, packSize, unitsPerPack);
  return validateMargin(sellingPerUnit, effectiveCost, rule);
}
