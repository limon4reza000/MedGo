import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { resolveCompanyScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const scope = resolveCompanyScope(auth.user, searchParams.get("companyId"));
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const prices = await repos.wholesalePrices.listForCompany(scope.companyId);
    return NextResponse.json({ success: true, prices });
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.medicineId || !body?.channel || body.pricePerPack == null || !body.packSize || !body.unitsPerPack) {
    return NextResponse.json(
      { success: false, error: "medicineId, channel, pricePerPack, packSize, and unitsPerPack are required." },
      { status: 400 }
    );
  }
  if (body.channel === "DEPOT" && !body.depotId) {
    return NextResponse.json({ success: false, error: "depotId is required for a DEPOT-channel price." }, { status: 400 });
  }

  const scope = resolveCompanyScope(auth.user, body.companyId);
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const product = await repos.products.findById(body.medicineId);
    if (!product || (!isSuperAdmin(auth.user) && product.companyId !== scope.companyId)) {
      return NextResponse.json({ success: false, error: "This product does not belong to your company." }, { status: 403 });
    }

    if (body.channel === "DEPOT") {
      const authorization = await repos.companyDepotAuthorizations.findByPair(scope.companyId, body.depotId);
      if (!authorization || authorization.status !== "APPROVED") {
        return NextResponse.json(
          { success: false, error: "No APPROVED authorization exists between this company and depot." },
          { status: 403 }
        );
      }
    }

    const price = await repos.wholesalePrices.create({
      medicineId: body.medicineId,
      companyId: scope.companyId,
      channel: body.channel,
      depotId: body.channel === "DEPOT" ? body.depotId : null,
      pricePerPack: body.pricePerPack,
      packSize: body.packSize,
      unitsPerPack: body.unitsPerPack,
      currency: body.currency ?? "BDT",
      moqPacks: body.moqPacks ?? 1,
      effectiveFrom: body.effectiveFrom ? new Date(body.effectiveFrom) : new Date(),
      effectiveTo: body.effectiveTo ? new Date(body.effectiveTo) : null,
      isActive: body.isActive ?? true,
    });
    return NextResponse.json({ success: true, price }, { status: 201 });
  });
}
