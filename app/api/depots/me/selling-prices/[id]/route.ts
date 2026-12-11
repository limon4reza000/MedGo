import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { recordAdminAction } from "@/lib/admin/recordAdminAction";
import { validateDepotSellingPrice } from "@/lib/sourcing/marginProtection";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ success: false, error: "Request body is required." }, { status: 400 });

  return withRepositories(async (repos) => {
    const existing = await repos.depotSellingPrices.findById(params.id);
    if (!existing) return NextResponse.json({ success: false, error: "Depot selling price not found." }, { status: 404 });

    const admin = isSuperAdmin(auth.user);
    if (!admin && existing.depotId !== auth.user.depotId) {
      return NextResponse.json({ success: false, error: "Tenant Isolation Violation: Access denied to foreign warehouse depot." }, { status: 403 });
    }
    if (admin && !body?.reason) {
      return NextResponse.json({ success: false, error: "reason is required for a Super Admin action." }, { status: 400 });
    }

    const nextPricePerPack = body.pricePerPack ?? existing.pricePerPack;
    const nextPackSize = body.packSize ?? existing.packSize;
    const nextUnitsPerPack = body.unitsPerPack ?? existing.unitsPerPack;
    if (body.isActive !== false) {
      const margin = await validateDepotSellingPrice(repos, existing.depotId, existing.companyId, existing.medicineId, nextPricePerPack, nextPackSize, nextUnitsPerPack);
      if (!margin.ok) return NextResponse.json({ success: false, error: margin.reason }, { status: 400 });
    }

    const patch: Record<string, unknown> = {};
    for (const field of ["pricePerPack", "packSize", "unitsPerPack", "moqPacks", "isActive"] as const) {
      if (body[field] !== undefined) patch[field] = body[field];
    }
    const price = await repos.depotSellingPrices.update(params.id, patch as any);
    if (admin) {
      await recordAdminAction(repos, auth.user, { action: "UPDATE_DEPOT_SELLING_PRICE", resource: `DepotSellingPrice:${params.id}`, targetTenant: { depotId: existing.depotId }, reason: body.reason });
    }
    return NextResponse.json({ success: true, price });
  });
}
