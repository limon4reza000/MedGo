import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { pharmacyId, companyId, depotId } = auth.user;
  if (!pharmacyId && !companyId && !depotId) {
    return NextResponse.json(
      { success: false, error: "This account is not associated with any business entity." },
      { status: 403 }
    );
  }

  return withRepositories(async (repos) => {
    const documents = await repos.businessDocuments.listByTenant({ pharmacyId, companyId, depotId });
    return NextResponse.json({ success: true, documents });
  });
}
