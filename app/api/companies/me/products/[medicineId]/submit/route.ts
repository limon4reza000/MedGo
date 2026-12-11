import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function POST(req: NextRequest, { params }: { params: { medicineId: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  return withRepositories(async (repos) => {
    const product = await repos.products.findById(params.medicineId);
    if (!product) return NextResponse.json({ success: false, error: "Product not found." }, { status: 404 });
    if (!isSuperAdmin(auth.user) && product.companyId !== auth.user.companyId) {
      return NextResponse.json(
        { success: false, error: "Tenant Isolation Violation: Access denied to foreign company data." },
        { status: 403 }
      );
    }
    try {
      const result = await repos.products.submitForApproval(params.medicineId, auth.user.id);
      return NextResponse.json({ success: true, ...result });
    } catch (err: any) {
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
  });
}
