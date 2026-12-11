import type { RepositorySet } from "@/lib/db/repositories/types";
import type { IAuthUser } from "@/lib/auth/rbac";

/**
 * Writes one AuditLog row for every Super Admin action that scopes itself
 * into another tenant's resource — no silent impersonation. Call this from
 * every admin-scoped mutating route, never from a read-only oversight route.
 */
export async function recordAdminAction(
  repos: RepositorySet,
  admin: IAuthUser,
  input: { action: string; resource: string; targetTenant: { pharmacyId?: string; companyId?: string; depotId?: string }; reason: string }
): Promise<void> {
  await repos.auditLog.record({
    userId: admin.id,
    action: input.action,
    resource: input.resource,
    metadata: { actingAdminId: admin.id, targetTenant: input.targetTenant, reason: input.reason },
  });
}
