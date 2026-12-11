import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withRepositories } from "@/lib/db/withRepositories";
import { verifyRegistrationOtp } from "@/lib/auth/emailOtpStore";

const BodySchema = z.object({
  email: z.string().email(),
  code: z.string().min(4).max(10),
  purpose: z.enum(["REGISTRATION_EMAIL_VERIFY", "LOGIN_EMAIL_VERIFY"]).default("REGISTRATION_EMAIL_VERIFY"),
});

export async function POST(req: NextRequest) {
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Email and verification code are required." }, { status: 400 });
  }

  return withRepositories(async (repos) => {
    const result = await verifyRegistrationOtp(repos.otp, parsed.data.email, parsed.data.code, parsed.data.purpose as any);
    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error, remainingAttempts: (result as any).remainingAttempts, locked: (result as any).locked },
        { status: result.locked ? 423 : 400 }
      );
    }
    return NextResponse.json({ success: true, message: "Email verified." });
  });
}
