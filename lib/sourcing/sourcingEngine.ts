import type { RepositorySet } from "@/lib/db/repositories/types";
import { GeoRoutingEngine } from "@/services/geoRoutingEngine";
import { evaluateProductLevelMoq, evaluateCompanyWideMoq, type CompanyWideMoqLine } from "./moqEngine";
import { highestAllocatableCost, perUnitSellingPrice, validateMargin } from "./marginProtection";

export interface CartLine {
  medicineId: string;
  companyId: string;
  requestedLooseUnits: number;
  companyDirectUnitPrice: number; // per-loose-unit COMPANY_DIRECT price, server-resolved
}

export interface SourceAllocation {
  sourceType: "COMPANY_DIRECT" | "DEPOT";
  companyId: string;
  depotId?: string;
  quantity: number;
  unitPrice: number; // per loose unit
}

export interface LineSourcingResult {
  medicineId: string;
  companyId: string;
  allocations: SourceAllocation[];
  unfulfilledQuantity: number;
  decisionReason: string;
  alternativesConsidered: unknown[];
}

const SCORE_WEIGHTS = { price: 0.5, distance: 0.3, quantity: 0.2 };

interface DepotCandidate {
  depotId: string;
  distanceKm: number;
  availableQty: number;
  pricePerUnit: number;
  marginOk: boolean;
  marginReason?: string;
}

async function findEligibleDepots(
  repos: RepositorySet,
  pharmacy: { latitude: number | null; longitude: number | null },
  companyId: string,
  medicineId: string
): Promise<DepotCandidate[]> {
  const authorizations = (await repos.companyDepotAuthorizations.listByCompany(companyId)).filter((a) => a.status === "APPROVED");
  const candidates: DepotCandidate[] = [];

  for (const auth of authorizations) {
    const depot = await repos.depots.findById(auth.depotId);
    if (!depot) continue;
    if (pharmacy.latitude == null || pharmacy.longitude == null || depot.latitude == null || depot.longitude == null) continue;

    const distanceKm = GeoRoutingEngine.calculateHaversineDistance(
      pharmacy.latitude,
      pharmacy.longitude,
      Number(depot.latitude),
      Number(depot.longitude)
    );

    const batches = await repos.depotInventory.listForDepot(depot.id, { medicineId });
    const relevantBatches = batches.filter((b) => b.sourceCompanyId === companyId);
    const availableQty = relevantBatches.reduce((sum, b) => sum + b.availableLooseUnits, 0);
    if (availableQty <= 0) continue;

    const prices = await repos.depotSellingPrices.listActiveForMedicine(medicineId, depot.id);
    const activePrice = prices.find((p) => p.companyId === companyId);
    if (!activePrice) continue; // depot has no valid selling price for this product

    const effectiveCost = highestAllocatableCost(relevantBatches.map((b) => ({ costPricePerPiece: b.costPricePerPiece, availableLooseUnits: b.availableLooseUnits })));
    const sellingPerUnit = perUnitSellingPrice(activePrice.pricePerPack, activePrice.packSize, activePrice.unitsPerPack);
    const rule = await repos.depotMarginRules.findApplicable(depot.id, companyId);
    const margin = validateMargin(sellingPerUnit, effectiveCost, rule);
    if (!margin.ok) {
      candidates.push({ depotId: depot.id, distanceKm, availableQty, pricePerUnit: sellingPerUnit, marginOk: false, marginReason: margin.reason });
      continue; // excluded from allocation, but recorded as a considered-and-rejected alternative
    }

    candidates.push({ depotId: depot.id, distanceKm, availableQty, pricePerUnit: sellingPerUnit, marginOk: true });
  }

  return candidates;
}

function scoreDepot(candidate: DepotCandidate, allCandidates: DepotCandidate[]): number {
  const eligible = allCandidates.filter((c) => c.marginOk);
  const maxPrice = Math.max(...eligible.map((c) => c.pricePerUnit), 1);
  const maxDistance = Math.max(...eligible.map((c) => c.distanceKm), 1);
  const maxQty = Math.max(...eligible.map((c) => c.availableQty), 1);
  const priceRank = 1 - candidate.pricePerUnit / maxPrice; // cheaper = higher score
  const distanceRank = 1 - candidate.distanceKm / maxDistance; // closer = higher score
  const qtyRank = candidate.availableQty / maxQty; // more available = higher score
  return SCORE_WEIGHTS.price * priceRank + SCORE_WEIGHTS.distance * distanceRank + SCORE_WEIGHTS.quantity * qtyRank;
}

/**
 * Resolves sourcing for a full cart. MOQ is evaluated company-wide (once,
 * all-or-nothing, never against a reduced remainder) before any allocation
 * happens, per the approved plan — this is what prevents splitting from
 * bypassing MOQ.
 */
export async function resolveSourcingPlan(
  repos: RepositorySet,
  pharmacy: { latitude: number | null; longitude: number | null },
  lines: CartLine[]
): Promise<LineSourcingResult[]> {
  // Step 1: product-level MOQ per line, grouped by company for step 2.
  const productLevel = await Promise.all(
    lines.map(async (line) => {
      const result = await evaluateProductLevelMoq(repos, line.companyId, line.medicineId, line.requestedLooseUnits);
      return { line, passes: result.passes, reason: result.reason };
    })
  );

  const byCompany = new Map<string, typeof productLevel>();
  for (const entry of productLevel) {
    const arr = byCompany.get(entry.line.companyId) || [];
    arr.push(entry);
    byCompany.set(entry.line.companyId, arr);
  }

  const companyWideEligibility = new Map<string, boolean>();
  for (const [companyId, entries] of byCompany) {
    const moqLines: CompanyWideMoqLine[] = entries.map((e) => ({
      medicineId: e.line.medicineId,
      passedProductLevel: e.passes,
      lineValueCompanyDirect: e.passes ? e.line.requestedLooseUnits * e.line.companyDirectUnitPrice : 0,
    }));
    const result = await evaluateCompanyWideMoq(repos, companyId, moqLines);
    companyWideEligibility.set(companyId, result.passes);
  }

  const results: LineSourcingResult[] = [];

  for (const entry of productLevel) {
    const { line, passes: productLevelPasses } = entry;
    const companyWidePasses = companyWideEligibility.get(line.companyId) ?? true;
    const eligibleForCompanyDirect = productLevelPasses && companyWidePasses;

    let remaining = line.requestedLooseUnits;
    const allocations: SourceAllocation[] = [];
    const alternatives: unknown[] = [];
    let reason = "";

    if (eligibleForCompanyDirect) {
      const warehouseStock = await repos.companyWarehouse.listAll({ companyId: line.companyId, medicineId: line.medicineId });
      // FEFO: earliest expiry first.
      const sorted = [...warehouseStock].sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime());
      const companyAvailable = sorted.reduce((sum, s) => sum + s.availableUnits, 0);
      const companyTake = Math.min(remaining, companyAvailable);
      if (companyTake > 0) {
        allocations.push({ sourceType: "COMPANY_DIRECT", companyId: line.companyId, quantity: companyTake, unitPrice: line.companyDirectUnitPrice });
        remaining -= companyTake;
        reason += `Company-direct MOQ passed; allocated ${companyTake} units from company warehouse (FEFO). `;
      } else {
        reason += "Company-direct MOQ passed but no company warehouse stock available. ";
      }
    } else {
      reason += entry.reason ? `${entry.reason} Redirected entirely to depot sourcing. ` : "Company-wide MOQ not met; redirected entirely to depot sourcing. ";
    }

    if (remaining > 0) {
      const depotCandidates = await findEligibleDepots(repos, pharmacy, line.companyId, line.medicineId);
      alternatives.push(...depotCandidates);
      const eligible = depotCandidates.filter((c) => c.marginOk);
      const ranked = eligible.sort((a, b) => scoreDepot(b, eligible) - scoreDepot(a, eligible));

      for (const depot of ranked) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, depot.availableQty);
        if (take <= 0) continue;
        allocations.push({ sourceType: "DEPOT", companyId: line.companyId, depotId: depot.depotId, quantity: take, unitPrice: depot.pricePerUnit });
        remaining -= take;
        reason += `Allocated ${take} units from depot ${depot.depotId} (distance ${depot.distanceKm}km, price ${depot.pricePerUnit}/unit, score-ranked). `;
      }
    }

    results.push({
      medicineId: line.medicineId,
      companyId: line.companyId,
      allocations,
      unfulfilledQuantity: remaining,
      decisionReason: reason.trim(),
      alternativesConsidered: alternatives,
    });
  }

  return results;
}
