import { NextRequest, NextResponse } from "next/server";
import { withRepositories } from "@/lib/db/withRepositories";
import { consumeVerifiedOtp } from "@/lib/auth/emailOtpStore";
import { hashPassword } from "@/lib/auth/password";
import { CompanyRegistrationSchema } from "@/lib/validation/registrationSchemas";
import { createSession } from "@/lib/auth/sessionStore";
import { SESSION_COOKIE_NAME } from "@/lib/auth/guards";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = CompanyRegistrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Validation failed.", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }
  const data = parsed.data;

  return withRepositories(async (repos) => {
    const otpCheck = await consumeVerifiedOtp(repos.otp, data.adminEmail, "REGISTRATION_EMAIL_VERIFY" as any);
    if (!otpCheck.ok) {
      return NextResponse.json({ success: false, error: otpCheck.error }, { status: 400 });
    }

    const [existingEmail, existingCompanyName] = await Promise.all([
      repos.users.findByEmail(data.adminEmail),
      repos.companies.findByName(data.name),
    ]);
    if (existingEmail) {
      return NextResponse.json({ success: false, error: "An account with this email already exists." }, { status: 409 });
    }
    if (existingCompanyName) {
      return NextResponse.json(
        { success: false, error: "A company with this name is already registered." },
        { status: 409 }
      );
    }

    const company = await repos.companies.create({
      name: data.name,
      businessType: data.businessType,
      address: data.address,
      district: data.district,
      upazila: data.upazila,
    });

    const user = await repos.users.create({
      email: data.adminEmail,
      phone: data.adminPhone || `pending-${company.id}`,
      fullName: data.adminFullName,
      passwordHash: hashPassword(data.password),
      role: "COMPANY_ADMIN" as any,
      companyId: company.id,
      isEmailVerified: true,
    });

    const updatedCompany = await repos.companies.updateStatus(company.id, "PENDING_VERIFICATION" as any);
    await repos.businessVerifications.create({
      companyId: company.id,
      action: "SUBMITTED" as any,
      performedById: user.id,
    });

    const { token } = createSession(user.id);
    const response = NextResponse.json(
      {
        success: true,
        message: "Pharmaceutical company registration submitted and placed in the verification queue.",
        companyId: company.id,
        code: company.code,
        status: updatedCompany.status,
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
