import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { resolvePharmacyScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";
import { buildCartLines } from "@/lib/b2b/cartLines";
import { resolveSourcingPlan } from "@/lib/sourcing/sourcingEngine";

/** Runs the sourcing algorithm without reserving anything — a pharmacy preview before checkout. */
export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.items || !Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ success: false, error: "items is required and must be non-empty." }, { status: 400 });
  }

  const scope = resolvePharmacyScope(auth.user, body.pharmacyId);
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const pharmacy = await repos.pharmacies.findById(scope.pharmacyId);
    if (!pharmacy) return NextResponse.json({ success: false, error: "Pharmacy not found." }, { status: 404 });

    try {
      const cartLines = await buildCartLines(repos, body.items);
      const plan = await resolveSourcingPlan(repos, pharmacy, cartLines);
      return NextResponse.json({ success: true, plan });
    } catch (err: any) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
  });
}
