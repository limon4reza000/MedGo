import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!auth.user.pharmacyId) {
    return NextResponse.json({ success: false, error: "This account is not associated with a pharmacy." }, { status: 403 });
  }

  return withRepositories(async (repos) => {
    const [pharmacy, documents, history] = await Promise.all([
      repos.pharmacies.findById(auth.user.pharmacyId!),
      repos.businessDocuments.listByTenant({ pharmacyId: auth.user.pharmacyId! }),
      repos.businessVerifications.listByTenant({ pharmacyId: auth.user.pharmacyId! }),
    ]);
    if (!pharmacy) {
      return NextResponse.json({ success: false, error: "Pharmacy not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true, status: pharmacy.status, documents, history });
  });
}
