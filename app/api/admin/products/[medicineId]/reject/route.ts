import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";

export async function POST(req: NextRequest, { params }: { params: { medicineId: string } }) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.reason || typeof body.reason !== "string") {
    return NextResponse.json({ success: false, error: "A rejection reason is required." }, { status: 400 });
  }

  return withRepositories(async (repos) => {
    try {
      const result = await repos.products.applyReviewDecision(params.medicineId, "REJECTED", auth.user.id, body.reason);
      return NextResponse.json({ success: true, ...result });
    } catch (err: any) {
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
  });
}
