import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/mockDb";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0).max(100).default(20),
  excludeId: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const parsed = querySchema.safeParse({
      lat: searchParams.get("lat") || undefined,
      lng: searchParams.get("lng") || undefined,
      radiusKm: searchParams.get("radiusKm") || undefined,
      excludeId: searchParams.get("excludeId") || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query parameters", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const {
      lat = 23.7465, // Default to registered Dhanmondi pharmacy coordinates
      lng = 90.376,
      radiusKm,
      excludeId,
    } = parsed.data;

    const results = db.searchNearbyPharmacies(lat, lng, radiusKm, excludeId);

    return NextResponse.json({
      success: true,
      userLocation: { latitude: lat, longitude: lng },
      radiusKm,
      totalFound: results.length,
      pharmacies: results,
    });
  } catch (error: any) {
    console.error("[API nearby pharmacies error]:", error);
    return NextResponse.json(
      { error: "Internal server error fetching nearby pharmacies", message: error.message },
      { status: 500 }
    );
  }
}
