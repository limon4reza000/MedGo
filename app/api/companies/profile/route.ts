import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!auth.user.companyId) {
    return NextResponse.json({ success: false, error: "This account is not associated with a company." }, { status: 403 });
  }

  return withRepositories(async (repos) => {
    const company = await repos.companies.findById(auth.user.companyId!);
    if (!company) {
      return NextResponse.json({ success: false, error: "Company not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true, company });
  });
}

const ALLOWED_PATCH_FIELDS = ["address", "upazila", "businessType"] as const;

export async function PATCH(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  if (!auth.user.companyId) {
    return NextResponse.json({ success: false, error: "This account is not associated with a company." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  for (const field of ALLOWED_PATCH_FIELDS) {
    if (field in body) patch[field] = body[field];
  }

  return withRepositories(async (repos) => {
    const updated = await repos.companies.update(auth.user.companyId!, patch as any);
    return NextResponse.json({ success: true, company: updated });
  });
}
