import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!auth.user.pharmacyId) {
    return NextResponse.json({ success: false, error: "This account is not associated with a pharmacy." }, { status: 403 });
  }

  return withRepositories(async (repos) => {
    const pharmacy = await repos.pharmacies.findById(auth.user.pharmacyId!);
    if (!pharmacy) {
      return NextResponse.json({ success: false, error: "Pharmacy not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true, pharmacy });
  });
}

const ALLOWED_PATCH_FIELDS = ["address", "upazila", "postalCode", "logoUrl", "latitude", "longitude"] as const;

export async function PATCH(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!auth.user.pharmacyId) {
    return NextResponse.json({ success: false, error: "This account is not associated with a pharmacy." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  for (const field of ALLOWED_PATCH_FIELDS) {
    if (field in body) patch[field] = body[field];
  }

  return withRepositories(async (repos) => {
    const updated = await repos.pharmacies.update(auth.user.pharmacyId!, patch as any);
    return NextResponse.json({ success: true, pharmacy: updated });
  });
}
