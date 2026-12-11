import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!auth.user.companyId) {
    return NextResponse.json({ success: false, error: "This account is not associated with a company." }, { status: 403 });
  }

  return withRepositories(async (repos) => {
    const [company, documents, history] = await Promise.all([
      repos.companies.findById(auth.user.companyId!),
      repos.businessDocuments.listByTenant({ companyId: auth.user.companyId! }),
      repos.businessVerifications.listByTenant({ companyId: auth.user.companyId! }),
    ]);
    if (!company) {
      return NextResponse.json({ success: false, error: "Company not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true, status: company.status, documents, history });
  });
}
