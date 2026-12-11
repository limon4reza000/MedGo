import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  return withRepositories(async (repos) => {
    const authorization = await repos.companyDepotAuthorizations.findById(params.id);
    if (!authorization) {
      return NextResponse.json({ success: false, error: "Authorization request not found." }, { status: 404 });
    }
    const updated = await repos.companyDepotAuthorizations.updateStatus(params.id, "SUSPENDED" as any, auth.user.id);
    return NextResponse.json({ success: true, authorization: updated });
  });
}
