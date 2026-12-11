import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";

/** Platform-wide cross-company listing — distinct from "act as company X via ?companyId=" on companies/me/warehouse-stock. */
export async function GET(req: NextRequest) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  return withRepositories(async (repos) => {
    const stock = await repos.companyWarehouse.listAll({
      companyId: searchParams.get("companyId") || undefined,
      medicineId: searchParams.get("medicineId") || undefined,
    });
    return NextResponse.json({ success: true, stock });
  });
}
