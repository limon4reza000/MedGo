import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/mockDb";
import { OrderStatus } from "@/types/domain";
import { requireAuthenticatedUser, resolvePharmacyScope } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authResult = requireAuthenticatedUser(req);
    if ("errorResponse" in authResult) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const scope = resolvePharmacyScope(authResult.user, searchParams.get("pharmacyId"));
    if ("errorResponse" in scope) return scope.errorResponse;
    const { pharmacyId } = scope;
    const status = searchParams.get("status");

    let orders = db.orders.filter((o) => !o.pharmacyId || o.pharmacyId === pharmacyId);

    if (status && status !== "ALL") {
      orders = orders.filter((o) => {
        if (status === "ACTIVE") {
          return (
            o.status === OrderStatus.PROCESSING ||
            o.status === OrderStatus.ALLOCATED ||
            o.status === OrderStatus.DISPATCHED ||
            o.status === OrderStatus.SUBMITTED
          );
        }
        return o.status === status;
      });
    }

    return NextResponse.json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error: any) {
    console.error("Failed to fetch pharmacy orders:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch orders" },
      { status: 500 }
    );
  }
}
