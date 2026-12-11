import { NextRequest, NextResponse } from "next/server";
import { withRepositories } from "@/lib/db/withRepositories";
import { consumeVerifiedOtp } from "@/lib/auth/emailOtpStore";
import { hashPassword } from "@/lib/auth/password";
import { DepotRegistrationSchema } from "@/lib/validation/registrationSchemas";
import { createSession } from "@/lib/auth/sessionStore";
import { SESSION_COOKIE_NAME } from "@/lib/auth/guards";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = DepotRegistrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Validation failed.", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }
  const data = parsed.data;

  return withRepositories(async (repos) => {
    const otpCheck = await consumeVerifiedOtp(repos.otp, data.contactEmail, "REGISTRATION_EMAIL_VERIFY" as any);
    if (!otpCheck.ok) {
      return NextResponse.json({ success: false, error: otpCheck.error }, { status: 400 });
    }

    const existingEmail = await repos.users.findByEmail(data.contactEmail);
    if (existingEmail) {
      return NextResponse.json({ success: false, error: "An account with this email already exists." }, { status: 409 });
    }
    const existingPhone = await repos.users.findByPhone(data.contactNo);
    if (existingPhone) {
      return NextResponse.json({ success: false, error: "An account with this phone number already exists." }, { status: 409 });
    }

    const depot = await repos.depots.create({
      name: data.name,
      region: data.region,
      address: data.address,
      contactNo: data.contactNo,
      contactEmail: data.contactEmail,
      managerFullName: data.managerFullName,
      district: data.district,
      upazila: data.upazila,
      latitude: data.latitude,
      longitude: data.longitude,
    });

    const user = await repos.users.create({
      email: data.contactEmail,
      phone: data.contactNo,
      fullName: data.managerFullName,
      passwordHash: hashPassword(data.password),
      role: "DEPOT_MANAGER" as any,
      depotManagedId: depot.id,
      isEmailVerified: true,
    });

    await repos.depots.update(depot.id, { managerId: user.id });
    const updatedDepot = await repos.depots.updateStatus(depot.id, "PENDING_VERIFICATION" as any);
    await repos.businessVerifications.create({
      depotId: depot.id,
      action: "SUBMITTED" as any,
      performedById: user.id,
    });

    const { token } = createSession(user.id);
    const response = NextResponse.json(
      {
        success: true,
        message: "Depot registration submitted and placed in the verification queue.",
        depotId: depot.id,
        code: depot.code,
        status: updatedDepot.status,
      },
      { status: 201 }
    );
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });
    return response;
  });
}
