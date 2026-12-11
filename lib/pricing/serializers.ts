/**
 * Single role-aware serializer for wholesale pricing. Cost information
 * (CompanyWarehouseStock.costPricePerUnit) never flows through this file at
 * all — it has its own, separately-restricted read path (companyWarehouse
 * repository, gated to the owning COMPANY_ADMIN / SUPER_ADMIN at the route
 * layer). This file only ever decides which WholesalePrice rows/fields a
 * given caller may see.
 */

import type { WholesalePriceRecord } from "@/lib/db/repositories/types";
import { CanonicalRole, type IAuthUser, toCanonicalRole } from "@/lib/auth/rbac";

export interface PublicSafePrice {
  id: string;
  medicineId: string;
  pricePerPack: number;
  packSize: number;
  unitsPerPack: number;
  currency: string;
  moqPacks: number;
}

/**
 * Pharmacy / public-safe view: customer-facing COMPANY_DIRECT price only
 * (the generally-applicable one), never a specific depot's negotiated
 * DEPOT-channel price and never cost.
 */
export function serializeForPharmacy(prices: WholesalePriceRecord[]): PublicSafePrice[] {
  return prices
    .filter((p) => p.channel === "COMPANY_DIRECT")
    .map((p) => ({
      id: p.id,
      medicineId: p.medicineId,
      pricePerPack: p.pricePerPack,
      packSize: p.packSize,
      unitsPerPack: p.unitsPerPack,
      currency: p.currency,
      moqPacks: p.moqPacks,
    }));
}

/** Depot manager: their own depot's DEPOT-channel price only, same safe field set — never cost, never other depots' prices. */
export function serializeForDepot(prices: WholesalePriceRecord[], depotId: string): PublicSafePrice[] {
  return prices
    .filter((p) => p.channel === "DEPOT" && p.depotId === depotId)
    .map((p) => ({
      id: p.id,
      medicineId: p.medicineId,
      pricePerPack: p.pricePerPack,
      packSize: p.packSize,
      unitsPerPack: p.unitsPerPack,
      currency: p.currency,
      moqPacks: p.moqPacks,
    }));
}

/** Owning company admin / super admin: every channel, full fields (still never cost — that's a separate model/path). */
export function serializeForOwner(prices: WholesalePriceRecord[]): WholesalePriceRecord[] {
  return prices;
}

/**
 * Resolves the correct view for GET /api/medicines/[medicineId]/price given
 * the caller's identity and whether they own the medicine's company. A
 * competitor COMPANY_ADMIN (owningCompanyId !== caller.companyId) gets the
 * exact same payload a pharmacy would — never their own-admin view of a
 * competitor's price internals.
 */
export function serializePriceForCaller(
  prices: WholesalePriceRecord[],
  caller: IAuthUser,
  owningCompanyId: string | null
): PublicSafePrice[] | WholesalePriceRecord[] {
  const canonical = toCanonicalRole(caller.role);
  if (canonical === CanonicalRole.SUPER_ADMIN) return serializeForOwner(prices);
  if (canonical === CanonicalRole.COMPANY_ADMIN && caller.companyId && caller.companyId === owningCompanyId) {
    return serializeForOwner(prices);
  }
  if (canonical === CanonicalRole.DEPOT_MANAGER && caller.depotId) {
    return [...serializeForPharmacy(prices), ...serializeForDepot(prices, caller.depotId)];
  }
  return serializeForPharmacy(prices);
}
