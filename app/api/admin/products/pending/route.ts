import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  return withRepositories(async (repos) => {
    const pending = await repos.products.listPendingApproval();
    return NextResponse.json({ success: true, pending });
  });
}
