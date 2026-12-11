import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest, { params }: { params: { medicineId: string } }) {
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
    return NextResponse.json({ success: true, product });
  });
}

export async function PATCH(req: NextRequest, { params }: { params: { medicineId: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ success: false, error: "Request body is required." }, { status: 400 });

  return withRepositories(async (repos) => {
    const product = await repos.products.findById(params.medicineId);
    if (!product) return NextResponse.json({ success: false, error: "Product not found." }, { status: 404 });
    if (!isSuperAdmin(auth.user) && product.companyId !== auth.user.companyId) {
      return NextResponse.json(
        { success: false, error: "Tenant Isolation Violation: Access denied to foreign company data." },
        { status: 403 }
      );
    }
    const allowedFields = [
      "brandName",
      "genericName",
      "dosageForm",
      "strength",
      "description",
      "piecesPerStrip",
      "stripsPerBox",
      "barcode",
      "companySku",
      "category",
    ] as const;
    const patch: Record<string, unknown> = {};
    for (const field of allowedFields) {
      if (body[field] !== undefined) patch[field] = body[field];
    }
    const result = await repos.products.saveDraftEdit(params.medicineId, patch as any, auth.user.id);
    return NextResponse.json({ success: true, ...result });
  });
}
