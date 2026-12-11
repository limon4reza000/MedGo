import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";
import { isEntityType, findBusiness, updateBusinessStatus, verificationFkFor } from "@/lib/admin/businessLookup";

export async function POST(req: NextRequest, { params }: { params: { entityType: string; id: string } }) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!isEntityType(params.entityType)) {
    return NextResponse.json({ success: false, error: "Unknown entity type." }, { status: 400 });
  }
  const entityType = params.entityType;
  const id = params.id;

  return withRepositories(async (repos) => {
    const business = await findBusiness(repos, entityType, id);
    if (!business) {
      return NextResponse.json({ success: false, error: "Registration not found." }, { status: 404 });
    }
    if (business.status === "APPROVED") {
      return NextResponse.json({ success: false, error: "This registration is already approved." }, { status: 409 });
    }

    const updated = await updateBusinessStatus(repos, entityType, id, "APPROVED" as any);
    await repos.businessVerifications.create({
      ...verificationFkFor(entityType, id),
      action: "APPROVED" as any,
      performedById: auth.user.id,
    });

    return NextResponse.json({ success: true, entityType, business: updated });
  });
}
