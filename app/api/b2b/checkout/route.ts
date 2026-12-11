import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { resolvePharmacyScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";
import { buildCartLines } from "@/lib/b2b/cartLines";
import { performCheckout, InsufficientCreditError, EmptyCartError } from "@/lib/b2b/checkout";
import { InsufficientStockError } from "@/lib/db/errors";

/** Idempotent on clientRequestId (scoped per-pharmacy by the caller's own convention). Never trusts a client-supplied price. */
export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  if (!body?.items || !Array.isArray(body.items) || body.items.length === 0 || !body?.clientRequestId) {
    return NextResponse.json({ success: false, error: "items and clientRequestId are required." }, { status: 400 });
  }

  const scope = resolvePharmacyScope(auth.user, body.pharmacyId);
  if ("errorResponse" in scope) return scope.errorResponse;

  return withRepositories(async (repos) => {
    const pharmacy = await repos.pharmacies.findById(scope.pharmacyId);
    if (!pharmacy) return NextResponse.json({ success: false, error: "Pharmacy not found." }, { status: 404 });

    try {
      const cartLines = await buildCartLines(repos, body.items);
      const parentOrder = await performCheckout(repos, {
        pharmacy,
        placedById: auth.user.id,
        clientRequestId: body.clientRequestId,
        cartLines,
      });
      return NextResponse.json({ success: true, parentOrder }, { status: 201 });
    } catch (err: any) {
      if (err instanceof InsufficientCreditError) return NextResponse.json({ success: false, error: err.message }, { status: 402 });
      if (err instanceof InsufficientStockError) return NextResponse.json({ success: false, error: err.message }, { status: 409 });
      if (err instanceof EmptyCartError) return NextResponse.json({ success: false, error: err.message }, { status: 400 });
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
  });
}
