import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";

/** Platform-wide cross-depot listing — distinct from "act as depot X via ?depotId=" on depots/me/inventory. */
export async function GET(req: NextRequest) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  return withRepositories(async (repos) => {
    const batches = await repos.depotInventory.listAll({
      depotId: searchParams.get("depotId") || undefined,
      medicineId: searchParams.get("medicineId") || undefined,
    });
    return NextResponse.json({ success: true, batches });
  });
}
