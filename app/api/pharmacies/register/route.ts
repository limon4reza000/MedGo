import { NextRequest, NextResponse } from "next/server";
import { withRepositories } from "@/lib/db/withRepositories";
import { consumeVerifiedOtp } from "@/lib/auth/emailOtpStore";
import { hashPassword } from "@/lib/auth/password";
import { PharmacyRegistrationSchema } from "@/lib/validation/registrationSchemas";
import { createSession } from "@/lib/auth/sessionStore";
import { SESSION_COOKIE_NAME } from "@/lib/auth/guards";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = PharmacyRegistrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Validation failed.", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }
  const data = parsed.data;

  return withRepositories(async (repos) => {
    const otpCheck = await consumeVerifiedOtp(repos.otp, data.ownerEmail, "REGISTRATION_EMAIL_VERIFY" as any);
    if (!otpCheck.ok) {
      return NextResponse.json({ success: false, error: otpCheck.error }, { status: 400 });
    }

    const [existingEmail, existingPhone, existingDrugLicense] = await Promise.all([
      repos.users.findByEmail(data.ownerEmail),
      repos.users.findByPhone(data.ownerPhone),
      repos.pharmacies.findByUniqueField("drugLicenseNo", data.drugLicenseNo),
    ]);
    if (existingEmail) {
      return NextResponse.json({ success: false, error: "An account with this email already exists." }, { status: 409 });
    }
    if (existingPhone) {
      return NextResponse.json({ success: false, error: "An account with this phone number already exists." }, { status: 409 });
    }
    if (existingDrugLicense) {
      return NextResponse.json({ success: false, error: "This drug license number is already registered." }, { status: 409 });
    }

    const pharmacy = await repos.pharmacies.create({
      tradeName: data.tradeName,
      ownerName: data.ownerName,
      drugLicenseNo: data.drugLicenseNo,
      phone: data.ownerPhone,
      email: data.ownerEmail,
      address: data.address,
      thana: data.upazila || data.district,
      district: data.district,
      upazila: data.upazila,
      postalCode: data.postalCode,
      logoUrl: data.logoUrl,
      latitude: data.latitude,
      longitude: data.longitude,
      taxId: data.tinNumber,
    });

    const user = await repos.users.create({
      email: data.ownerEmail,
      phone: data.ownerPhone,
      fullName: data.ownerName,
      passwordHash: hashPassword(data.password),
      role: "PHARMACY_OWNER" as any,
      pharmacyId: pharmacy.id,
      isEmailVerified: true,
    });

    const updatedPharmacy = await repos.pharmacies.updateStatus(pharmacy.id, "PENDING_VERIFICATION" as any);
    await repos.businessVerifications.create({
      pharmacyId: pharmacy.id,
      action: "SUBMITTED" as any,
      performedById: user.id,
    });

    const { token } = createSession(user.id);
    const response = NextResponse.json(
      {
        success: true,
        message: "Pharmacy registration submitted and placed in the verification queue.",
        pharmacyId: pharmacy.id,
        code: pharmacy.code,
        status: updatedPharmacy.status,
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
