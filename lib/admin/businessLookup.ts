import type { BusinessStatus } from "@prisma/client";
import type { RepositorySet, TenantRef } from "../db/repositories/types";

export type EntityType = "pharmacy" | "company" | "depot";

export function isEntityType(value: string): value is EntityType {
  return value === "pharmacy" || value === "company" || value === "depot";
}

export function tenantRefFor(entityType: EntityType, id: string): TenantRef {
  if (entityType === "pharmacy") return { pharmacyId: id };
  if (entityType === "company") return { companyId: id };
  return { depotId: id };
}

/** Full triple (with explicit nulls) for models whose create input requires all three FK columns, e.g. BusinessVerification/BusinessDocument. */
export function verificationFkFor(entityType: EntityType, id: string): { pharmacyId: string | null; companyId: string | null; depotId: string | null } {
  return {
    pharmacyId: entityType === "pharmacy" ? id : null,
    companyId: entityType === "company" ? id : null,
    depotId: entityType === "depot" ? id : null,
  };
}

export async function findBusiness(repos: RepositorySet, entityType: EntityType, id: string) {
  if (entityType === "pharmacy") return repos.pharmacies.findById(id);
  if (entityType === "company") return repos.companies.findById(id);
  return repos.depots.findById(id);
}

export async function updateBusinessStatus(
  repos: RepositorySet,
  entityType: EntityType,
  id: string,
  status: BusinessStatus
) {
  if (entityType === "pharmacy") return repos.pharmacies.updateStatus(id, status);
  if (entityType === "company") return repos.companies.updateStatus(id, status);
  return repos.depots.updateStatus(id, status);
}
