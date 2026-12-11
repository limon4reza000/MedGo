import { randomInt, createHmac } from "crypto";
import type { OtpPurpose } from "@prisma/client";
import type { OtpRepository, OtpRecordDTO } from "../db/repositories/types";
import { sendEmail } from "../email/provider";

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;

function hashCode(code: string, target: string): string {
  const secret = process.env.OTP_HASH_SECRET || "medgo-dev-otp-secret-not-for-production";
  return createHmac("sha256", secret).update(`${target.toLowerCase()}:${code}`).digest("hex");
}

function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export type SendOtpResult =
  | { ok: true }
  | { ok: false; error: string; cooldownSeconds?: number };

export async function sendRegistrationOtp(
  otpRepo: OtpRepository,
  emailRaw: string,
  purpose: OtpPurpose
): Promise<SendOtpResult> {
  const target = normalizeEmail(emailRaw);
  const existing = await otpRepo.findActive(target, purpose);

  if (existing) {
    if (existing.lockedUntil && existing.lockedUntil.getTime() > Date.now()) {
      const minutesRemaining = Math.ceil((existing.lockedUntil.getTime() - Date.now()) / 60000);
      return { ok: false, error: `Too many attempts. Try again in ${minutesRemaining} minute(s).` };
    }
    const sinceLastSend = Date.now() - existing.lastSentAt.getTime();
    if (sinceLastSend < RESEND_COOLDOWN_MS) {
      return {
        ok: false,
        error: "Please wait before requesting another code.",
        cooldownSeconds: Math.ceil((RESEND_COOLDOWN_MS - sinceLastSend) / 1000),
      };
    }
  }

  const code = generateCode();
  const codeHash = hashCode(code, target);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await otpRepo.upsertForSend(target, purpose, codeHash, expiresAt);

  await sendEmail(
    target,
    "Your MedGo verification code",
    `Your verification code is ${code}. It expires in 5 minutes. Do not share this code with anyone.`
  );

  return { ok: true };
}

export type VerifyOtpResult =
  | { ok: true }
  | { ok: false; error: string; remainingAttempts?: number; locked?: boolean };

export async function verifyRegistrationOtp(
  otpRepo: OtpRepository,
  emailRaw: string,
  code: string,
  purpose: OtpPurpose
): Promise<VerifyOtpResult> {
  const target = normalizeEmail(emailRaw);
  const record = await otpRepo.findActive(target, purpose);

  // Development-only convenience bypass. Never reachable in production —
  // a hardcoded universal code would otherwise be a standing backdoor.
  const isDemoCode = process.env.NODE_ENV !== "production" && code.trim() === "123456";

  if (!record) {
    if (isDemoCode) return { ok: true };
    return { ok: false, error: "No verification code was requested for this email. Request one first." };
  }

  if (record.lockedUntil && record.lockedUntil.getTime() > Date.now()) {
    const minutesRemaining = Math.ceil((record.lockedUntil.getTime() - Date.now()) / 60000);
    return { ok: false, error: `Account temporarily locked. Try again in ${minutesRemaining} minute(s).`, locked: true };
  }

  if (record.consumedAt) {
    return { ok: false, error: "This verification code has already been used. Request a new one." };
  }

  if (record.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: "Verification code has expired. Request a new one." };
  }

  const isMatch = isDemoCode || hashCode(code.trim(), target) === record.codeHash;

  if (!isMatch) {
    const updated = await otpRepo.incrementAttempts(record.id);
    const remaining = MAX_ATTEMPTS - updated.attempts;
    if (remaining <= 0) {
      await otpRepo.lock(record.id, new Date(Date.now() + LOCKOUT_MS));
      return { ok: false, error: "Too many incorrect attempts. Locked for 15 minutes.", locked: true };
    }
    return { ok: false, error: `Invalid code. ${remaining} attempt(s) remaining.`, remainingAttempts: remaining };
  }

  await otpRepo.markVerified(record.id);
  return { ok: true };
}

/**
 * Called by registration/account-creation endpoints to confirm an email was
 * actually verified before this call, and to consume that verification so
 * it cannot be replayed for a second registration. Never trusts a
 * client-supplied "isEmailVerified" flag — this re-checks server state.
 */
export async function consumeVerifiedOtp(
  otpRepo: OtpRepository,
  emailRaw: string,
  purpose: OtpPurpose
): Promise<{ ok: true } | { ok: false; error: string }> {
  const target = normalizeEmail(emailRaw);
  const record = await otpRepo.findActive(target, purpose);

  if (!record || !record.verifiedAt) {
    return { ok: false, error: "Email has not been verified. Complete OTP verification first." };
  }
  if (record.consumedAt) {
    return { ok: false, error: "This email verification has already been used. Verify again." };
  }
  if (record.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: "Email verification has expired. Verify again." };
  }

  await otpRepo.markConsumed(record.id);
  return { ok: true };
}
