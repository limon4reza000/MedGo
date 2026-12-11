import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { resolveCompanyScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const scope = resolveCompanyScope(auth.user, searchParams.get("companyId"));
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const products = await repos.products.findByCompany(scope.companyId);
    return NextResponse.json({ success: true, products });
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.brandName || !body?.genericName || !body?.strength || !body?.dosageForm) {
    return NextResponse.json(
      { success: false, error: "brandName, genericName, strength, and dosageForm are required." },
      { status: 400 }
    );
  }

  const scope = resolveCompanyScope(auth.user, body.companyId);
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const { product, revision } = await repos.products.createDraft(
      scope.companyId,
      {
        brandName: body.brandName,
        genericName: body.genericName,
        dosageForm: body.dosageForm,
        strength: body.strength,
        description: body.description ?? null,
        piecesPerStrip: body.piecesPerStrip ?? 10,
        stripsPerBox: body.stripsPerBox ?? 10,
        barcode: body.barcode ?? null,
        companySku: body.companySku ?? null,
        category: body.category ?? null,
      },
      auth.user.id
    );
    return NextResponse.json({ success: true, product, revision }, { status: 201 });
  });
}
