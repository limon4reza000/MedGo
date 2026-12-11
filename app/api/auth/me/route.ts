import { NextRequest, NextResponse } from "next/server";
import { resolveUser } from "@/lib/auth/guards";
import { initialPharmacies } from "@/lib/mockDb";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const activeUser = resolveUser(req);

    if (!activeUser) {
      // No default-identity fallback: an absent or invalid session must
      // report "not authenticated," never silently sign the caller in as
      // a seed pharmacy owner.
      return NextResponse.json(
        { success: false, error: "Not authenticated." },
        { status: 401 }
      );
    }

    const pharmacy =
      initialPharmacies.find((p) => p.id === (activeUser.pharmacyId || "pharm-01")) || initialPharmacies[0];

    return NextResponse.json({
      success: true,
      token: activeUser.token,
      user: activeUser,
      pharmacy: {
        id: pharmacy.id,
        tradeName: pharmacy.tradeName,
        drugLicenseNo: pharmacy.drugLicenseNo,
        taxId: pharmacy.taxId,
        ownerName: pharmacy.ownerName,
        phone: pharmacy.phone,
        address: pharmacy.address,
        thana: pharmacy.thana,
        district: pharmacy.district,
        creditLimit: pharmacy.creditLimit,
        currentBalance: pharmacy.currentBalance,
        availableCredit: pharmacy.creditLimit - pharmacy.currentBalance,
        isLocationVerified: pharmacy.isLocationVerified,
        coordinates: {
          latitude: pharmacy.latitude,
          longitude: pharmacy.longitude,
        },
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to load session profile." },
      { status: 500 }
    );
  }
}
