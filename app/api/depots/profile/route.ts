import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!auth.user.depotId) {
    return NextResponse.json({ success: false, error: "This account is not associated with a depot." }, { status: 403 });
  }

  return withRepositories(async (repos) => {
    const depot = await repos.depots.findById(auth.user.depotId!);
    if (!depot) {
      return NextResponse.json({ success: false, error: "Depot not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true, depot });
  });
}

const ALLOWED_PATCH_FIELDS = ["address", "upazila", "latitude", "longitude", "contactNo"] as const;

export async function PATCH(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!auth.user.depotId) {
    return NextResponse.json({ success: false, error: "This account is not associated with a depot." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  for (const field of ALLOWED_PATCH_FIELDS) {
    if (field in body) patch[field] = body[field];
  }

  return withRepositories(async (repos) => {
    const updated = await repos.depots.update(auth.user.depotId!, patch as any);
    return NextResponse.json({ success: true, depot: updated });
  });
}
