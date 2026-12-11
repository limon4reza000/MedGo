import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/mockDb";
import { requireAuthenticatedUser, resolvePharmacyScope } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authResult = requireAuthenticatedUser(req);
  if ("errorResponse" in authResult) return authResult.errorResponse;

  const { searchParams } = new URL(req.url);
  const scope = resolvePharmacyScope(authResult.user, searchParams.get("pharmacyId"));
  if ("errorResponse" in scope) return scope.errorResponse;

  const entries = db.ledgerEntries.filter((e) => e.pharmacyId === scope.pharmacyId);
  return NextResponse.json(entries);
}
