import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest, { params }: { params: { parentOrderId: string } }) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  return withRepositories(async (repos) => {
    const logs = await repos.sourcingLogs.listForParent(params.parentOrderId);
    return NextResponse.json({ success: true, logs });
  });
}
