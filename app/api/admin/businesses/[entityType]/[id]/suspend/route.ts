import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminAsync } from "@/lib/admin/requireSuperAdmin";
import { withRepositories } from "@/lib/db/withRepositories";
import { isEntityType, findBusiness, updateBusinessStatus, verificationFkFor } from "@/lib/admin/businessLookup";

const BodySchema = z.object({ reason: z.string().trim().min(5, "A suspension reason is required.") });

export async function POST(req: NextRequest, { params }: { params: { entityType: string; id: string } }) {
  const auth = await requireSuperAdminAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!isEntityType(params.entityType)) {
    return NextResponse.json({ success: false, error: "Unknown entity type." }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "A suspension reason is required." }, { status: 400 });
  }
  const entityType = params.entityType;
  const id = params.id;

  return withRepositories(async (repos) => {
    const business = await findBusiness(repos, entityType, id);
    if (!business) {
      return NextResponse.json({ success: false, error: "Business not found." }, { status: 404 });
    }
    if (business.status !== "APPROVED") {
      return NextResponse.json({ success: false, error: "Only an approved business can be suspended." }, { status: 409 });
    }

    const updated = await updateBusinessStatus(repos, entityType, id, "SUSPENDED" as any);
    await repos.businessVerifications.create({
      ...verificationFkFor(entityType, id),
      action: "SUSPENDED" as any,
      reason: parsed.data.reason,
      performedById: auth.user.id,
    });

    return NextResponse.json({ success: true, entityType, business: updated });
  });
}
