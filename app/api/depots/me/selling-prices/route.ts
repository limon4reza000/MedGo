import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { resolveDepotScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";
import { recordAdminAction } from "@/lib/admin/recordAdminAction";
import { validateDepotSellingPrice } from "@/lib/sourcing/marginProtection";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const scope = resolveDepotScope(auth.user, searchParams.get("depotId"));
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const prices = await repos.depotSellingPrices.listForDepot(scope.depotId);
    return NextResponse.json({ success: true, prices });
  });
}

/**
 * Narrowly scoped: a depot may only price a (companyId, medicineId) pair it
 * is APPROVED-authorized for and has at least one confirmed, received batch
 * of. Margin floor enforced using the highest-cost allocatable lot.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.companyId || !body?.medicineId || body.pricePerPack == null || !body.packSize || !body.unitsPerPack) {
    return NextResponse.json({ success: false, error: "companyId, medicineId, pricePerPack, packSize, and unitsPerPack are required." }, { status: 400 });
  }

  const scope = resolveDepotScope(auth.user, body.depotId);
  if ("errorResponse" in scope) return scope.errorResponse;

  const admin = isSuperAdmin(auth.user);
  if (admin && !body?.reason) {
    return NextResponse.json({ success: false, error: "reason is required for a Super Admin action." }, { status: 400 });
  }

  return withRepositories(async (repos) => {
    const authorization = await repos.companyDepotAuthorizations.findByPair(body.companyId, scope.depotId);
    if (!authorization || authorization.status !== "APPROVED") {
      return NextResponse.json({ success: false, error: "No APPROVED authorization exists between this company and depot." }, { status: 403 });
    }
    const batches = await repos.depotInventory.listForDepot(scope.depotId, { medicineId: body.medicineId });
    const hasReceivedStock = batches.some((b) => b.sourceCompanyId === body.companyId && b.receiptConfirmedAt !== null);
    if (!hasReceivedStock) {
      return NextResponse.json({ success: false, error: "This depot has not received any confirmed stock of this product from this company." }, { status: 400 });
    }

    const margin = await validateDepotSellingPrice(repos, scope.depotId, body.companyId, body.medicineId, body.pricePerPack, body.packSize, body.unitsPerPack);
    if (!margin.ok) {
      return NextResponse.json({ success: false, error: margin.reason }, { status: 400 });
    }

    const price = await repos.depotSellingPrices.create({
      depotId: scope.depotId,
      companyId: body.companyId,
      medicineId: body.medicineId,
      pricePerPack: body.pricePerPack,
      packSize: body.packSize,
      unitsPerPack: body.unitsPerPack,
      currency: body.currency ?? "BDT",
      moqPacks: body.moqPacks ?? 1,
    });
    if (admin) {
      await recordAdminAction(repos, auth.user, { action: "CREATE_DEPOT_SELLING_PRICE", resource: `DepotSellingPrice:${price.id}`, targetTenant: { depotId: scope.depotId }, reason: body.reason });
    }
    return NextResponse.json({ success: true, price }, { status: 201 });
  });
}
