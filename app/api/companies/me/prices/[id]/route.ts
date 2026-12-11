import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ success: false, error: "Request body is required." }, { status: 400 });

  return withRepositories(async (repos) => {
    const existing = await repos.wholesalePrices.findById(params.id);
    if (!existing) return NextResponse.json({ success: false, error: "Price not found." }, { status: 404 });
    if (!isSuperAdmin(auth.user) && existing.companyId !== auth.user.companyId) {
      return NextResponse.json(
        { success: false, error: "Tenant Isolation Violation: Access denied to foreign company data." },
        { status: 403 }
      );
    }

    if (body.deactivate === true) {
      const price = await repos.wholesalePrices.deactivate(params.id);
      return NextResponse.json({ success: true, price });
    }

    const patch: Record<string, unknown> = {};
    for (const field of ["pricePerPack", "packSize", "unitsPerPack", "moqPacks", "isActive"] as const) {
      if (body[field] !== undefined) patch[field] = body[field];
    }
    if (body.effectiveFrom !== undefined) patch.effectiveFrom = new Date(body.effectiveFrom);
    if (body.effectiveTo !== undefined) patch.effectiveTo = body.effectiveTo ? new Date(body.effectiveTo) : null;

    const price = await repos.wholesalePrices.update(params.id, patch as any);
    return NextResponse.json({ success: true, price });
  });
}
