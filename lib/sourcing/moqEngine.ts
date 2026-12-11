import type { RepositorySet, MoqRuleRecord } from "@/lib/db/repositories/types";

/** Converts a packaging-hierarchy quantity (PIECE/STRIP/BOX) into a canonical loose-unit count, same conversion PackagingEngine already does for the legacy flow. */
export function normalizeToLooseUnits(
  medicine: { piecesPerStrip: number; stripsPerBox: number },
  orderedQty: number,
  orderedUnit: "PIECE" | "STRIP" | "BOX"
): number {
  if (orderedUnit === "PIECE") return orderedQty;
  if (orderedUnit === "STRIP") return orderedQty * medicine.piecesPerStrip;
  return orderedQty * medicine.piecesPerStrip * medicine.stripsPerBox;
}

export interface ProductLevelMoqResult {
  passes: boolean;
  rule: MoqRuleRecord | null;
  reason?: string;
}

/** Step 1 (per-product): pack-multiple + product-specific/company-default minimum quantity, in normalized loose-unit space. */
export async function evaluateProductLevelMoq(
  repos: RepositorySet,
  companyId: string,
  medicineId: string,
  requestedLooseUnits: number,
  channel: "COMPANY_DIRECT" = "COMPANY_DIRECT"
): Promise<ProductLevelMoqResult> {
  const rule = await repos.moqRules.findApplicable(companyId, medicineId, channel as any);
  if (!rule) return { passes: true, rule: null };

  if (rule.packMultiple && requestedLooseUnits % rule.packMultiple !== 0) {
    return { passes: false, rule, reason: `Quantity must be a multiple of ${rule.packMultiple}.` };
  }
  if (rule.minQuantityUnits && requestedLooseUnits < rule.minQuantityUnits) {
    return { passes: false, rule, reason: `Minimum quantity for this product is ${rule.minQuantityUnits} units.` };
  }
  return { passes: true, rule };
}

export interface CompanyWideMoqLine {
  medicineId: string;
  passedProductLevel: boolean;
  lineValueCompanyDirect: number;
}

export interface CompanyWideMoqResult {
  passes: boolean;
  rule: MoqRuleRecord | null;
  reason?: string;
}

/**
 * Step 2 (company-wide, all-or-nothing): sums the COMPANY_DIRECT value of
 * every line that already passed its own product-level gate. If the sum
 * fails the company's default minOrderAmount, ALL of those lines are
 * redirected to depots together — never a partial subset, and never
 * re-evaluated against a reduced/leftover remainder after splitting.
 */
export async function evaluateCompanyWideMoq(
  repos: RepositorySet,
  companyId: string,
  lines: CompanyWideMoqLine[]
): Promise<CompanyWideMoqResult> {
  const rule = await repos.moqRules.findApplicable(companyId, "__company_wide__", "COMPANY_DIRECT" as any);
  // findApplicable falls back to the company-wide default (medicineId: null)
  // when no exact medicineId match exists — "__company_wide__" never
  // matches a real medicineId, so this always resolves to the default rule.
  if (!rule || !rule.minOrderAmount) return { passes: true, rule: rule || null };

  const sum = lines.filter((l) => l.passedProductLevel).reduce((acc, l) => acc + l.lineValueCompanyDirect, 0);
  if (sum < rule.minOrderAmount) {
    return { passes: false, rule, reason: `Combined company-direct order total (${sum}) is below the minimum order amount (${rule.minOrderAmount}).` };
  }
  return { passes: true, rule };
}
