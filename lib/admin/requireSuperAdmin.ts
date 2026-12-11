import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "../auth/asyncGuards";
import { IAuthUser } from "../auth/rbac";

export async function requireSuperAdminAsync(
  req: NextRequest
): Promise<{ user: IAuthUser } | { errorResponse: NextResponse }> {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth;
  if (!isSuperAdmin(auth.user)) {
    return {
      errorResponse: NextResponse.json({ success: false, error: "Access denied. Super Admin only." }, { status: 403 }),
    };
  }
  return auth;
}
