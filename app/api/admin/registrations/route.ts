import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

/**
 * Super-Admin verification queue: a merged, filterable list across
 * pharmacies, companies, and depots. Only SUPER_ADMIN may call this —
 * platform-wide visibility is never granted to a business account.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;
  if (!isSuperAdmin(auth.user)) {
    return NextResponse.json({ success: false, error: "Access denied. Super Admin only." }, { status: 403 });
  }

  const status = new URL(req.url).searchParams.get("status") as any;

  return withRepositories(async (repos) => {
    const [pharmacies, companies, depots] = await Promise.all([
      repos.pharmacies.list(status ? { status } : undefined),
      repos.companies.list(status ? { status } : undefined),
      repos.depots.list(status ? { status } : undefined),
    ]);

    const registrations = [
      ...pharmacies.map((p) => ({ entityType: "pharmacy" as const, id: p.id, name: p.tradeName, status: p.status, createdAt: p.createdAt })),
      ...companies.map((c) => ({ entityType: "company" as const, id: c.id, name: c.name, status: c.status, createdAt: c.createdAt })),
      ...depots.map((d) => ({ entityType: "depot" as const, id: d.id, name: d.name, status: d.status, createdAt: d.createdAt })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const summary = {
      totalPharmacies: pharmacies.length,
      totalCompanies: companies.length,
      totalDepots: depots.length,
      pending: registrations.filter((r) => r.status === "PENDING_VERIFICATION" || r.status === "UNDER_REVIEW").length,
      approved: registrations.filter((r) => r.status === "APPROVED").length,
      rejected: registrations.filter((r) => r.status === "REJECTED").length,
      suspended: registrations.filter((r) => r.status === "SUSPENDED").length,
    };

    return NextResponse.json({ success: true, summary, registrations });
  });
}
