import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { resolveDepotScope } from "@/lib/auth/guards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const scope = resolveDepotScope(auth.user, searchParams.get("depotId"));
  if ("errorResponse" in scope) return scope.errorResponse;

  const lowStockUnits = Number(searchParams.get("lowStockUnits") || 50);
  const nearExpiryDays = Number(searchParams.get("nearExpiryDays") || 90);

  return withRepositories(async (repos) => {
    const alerts = await repos.depotInventory.listAlerts(scope.depotId, { lowStockUnits, nearExpiryDays });
    return NextResponse.json({ success: true, ...alerts });
  });
}
