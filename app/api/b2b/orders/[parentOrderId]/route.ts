import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest, { params }: { params: { parentOrderId: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  return withRepositories(async (repos) => {
    const parent = await repos.b2bOrders.findParentById(params.parentOrderId);
    if (!parent) return NextResponse.json({ success: false, error: "Parent order not found." }, { status: 404 });
    if (!isSuperAdmin(auth.user) && parent.pharmacyId !== auth.user.pharmacyId) {
      return NextResponse.json(
        { success: false, error: "Tenant Isolation Violation: Access denied to foreign pharmacy data." },
        { status: 403 }
      );
    }
    return NextResponse.json({ success: true, parent });
  });
}
