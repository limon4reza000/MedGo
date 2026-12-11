import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

/**
 * Single combined timeline of ProductAudit rows + ProductRevision records —
 * deliberately one endpoint, not two overlapping "reviews" and "revisions"
 * routes, per the API-consistency correction.
 */
export async function GET(req: NextRequest, { params }: { params: { medicineId: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  return withRepositories(async (repos) => {
    const product = await repos.products.findById(params.medicineId);
    if (!product) return NextResponse.json({ success: false, error: "Product not found." }, { status: 404 });
    if (!isSuperAdmin(auth.user) && product.companyId !== auth.user.companyId) {
      return NextResponse.json(
        { success: false, error: "Tenant Isolation Violation: Access denied to foreign company data." },
        { status: 403 }
      );
    }
    const [audits, revisions] = await Promise.all([
      repos.products.listAudits(params.medicineId),
      repos.products.listRevisions(params.medicineId),
    ]);
    return NextResponse.json({ success: true, audits, revisions });
  });
}
