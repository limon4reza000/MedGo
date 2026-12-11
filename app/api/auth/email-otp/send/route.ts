import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withRepositories } from "@/lib/db/withRepositories";
import { sendRegistrationOtp } from "@/lib/auth/emailOtpStore";

const BodySchema = z.object({
  email: z.string().email(),
  purpose: z.enum(["REGISTRATION_EMAIL_VERIFY", "LOGIN_EMAIL_VERIFY"]).default("REGISTRATION_EMAIL_VERIFY"),
});

export async function POST(req: NextRequest) {
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "A valid email address is required." }, { status: 400 });
  }

  return withRepositories(async (repos) => {
    const result = await sendRegistrationOtp(repos.otp, parsed.data.email, parsed.data.purpose as any);
    if (!result.ok) {
      return NextResponse.json({ success: false, error: result.error, cooldownSeconds: (result as any).cooldownSeconds }, { status: 429 });
    }
    return NextResponse.json({ success: true, message: "Verification code sent." });
  });
}
