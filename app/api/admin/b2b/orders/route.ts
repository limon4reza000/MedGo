import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  return withRepositories(async (repos) => {
    const parents = await repos.b2bOrders.listAllParents({ pharmacyId: searchParams.get("pharmacyId") || undefined });
    return NextResponse.json({ success: true, parents });
  });
}
