import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";

/** Read-only, SUPER_ADMIN-only. Returns both pricing types side by side, clearly labeled. No reason required (read-only). */
export async function GET(req: NextRequest) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const companyId = searchParams.get("companyId") || undefined;
  const depotId = searchParams.get("depotId") || undefined;
  const medicineId = searchParams.get("medicineId") || undefined;

  return withRepositories(async (repos) => {
    const companyPrices = companyId ? await repos.wholesalePrices.listForCompany(companyId) : [];
    const depotPrices = depotId ? await repos.depotSellingPrices.listForDepot(depotId) : medicineId ? await repos.depotSellingPrices.listActiveForMedicine(medicineId) : [];

    return NextResponse.json({
      success: true,
      companyBasePrices: companyPrices
        .filter((p) => !medicineId || p.medicineId === medicineId)
        .map((p) => ({ type: "COMPANY_BASE", ...p })),
      depotSellingPrices: depotPrices.map((p) => ({ type: "DEPOT_SELLING", ...p })),
    });
  });
}
