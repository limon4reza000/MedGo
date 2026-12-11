import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";
import { isEntityType, findBusiness, tenantRefFor } from "@/lib/admin/businessLookup";

export async function GET(req: NextRequest, { params }: { params: { entityType: string; id: string } }) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!isEntityType(params.entityType)) {
    return NextResponse.json({ success: false, error: "Unknown entity type." }, { status: 400 });
  }
  const entityType = params.entityType;
  const id = params.id;

  return withRepositories(async (repos) => {
    const business = await findBusiness(repos, entityType, id);
    if (!business) {
      return NextResponse.json({ success: false, error: "Registration not found." }, { status: 404 });
    }
    const ref = tenantRefFor(entityType, id);
    const [documents, history] = await Promise.all([
      repos.businessDocuments.listByTenant(ref),
      repos.businessVerifications.listByTenant(ref),
    ]);
    return NextResponse.json({ success: true, entityType, business, documents, history });
  });
}
