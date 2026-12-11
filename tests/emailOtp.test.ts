import { describe, it, expect, vi } from "vitest";

let lastEmailBody = "";
vi.mock("@/lib/email/provider", () => ({
  sendEmail: vi.fn(async (_to: string, _subject: string, body: string) => {
    lastEmailBody = body;
    return { delivered: true, provider: "test" };
  }),
}));

import { createMemoryRepositorySet } from "@/lib/db/adapters/memory";
import { sendRegistrationOtp, verifyRegistrationOtp, consumeVerifiedOtp } from "@/lib/auth/emailOtpStore";

function extractCode(): string {
  const match = lastEmailBody.match(/code is (\d{6})/);
  if (!match) throw new Error("No OTP code captured: " + lastEmailBody);
  return match[1];
}

let counter = 0;
function uniqueEmail() {
  counter += 1;
  return `otp-test-${Date.now()}-${counter}@example.com`;
}

describe("email OTP lifecycle", () => {
  it("accepts a valid code", async () => {
    const repos = createMemoryRepositorySet();
    const email = uniqueEmail();
    await sendRegistrationOtp(repos.otp, email, "REGISTRATION_EMAIL_VERIFY" as any);
    const code = extractCode();
    const result = await verifyRegistrationOtp(repos.otp, email, code, "REGISTRATION_EMAIL_VERIFY" as any);
    expect(result.ok).toBe(true);
  });

  it("rejects an invalid code", async () => {
    const repos = createMemoryRepositorySet();
    const email = uniqueEmail();
    await sendRegistrationOtp(repos.otp, email, "REGISTRATION_EMAIL_VERIFY" as any);
    const result = await verifyRegistrationOtp(repos.otp, email, "000000", "REGISTRATION_EMAIL_VERIFY" as any);
    expect(result.ok).toBe(false);
  });

  it("rejects an expired code", async () => {
    const repos = createMemoryRepositorySet();
    const email = uniqueEmail();
    await sendRegistrationOtp(repos.otp, email, "REGISTRATION_EMAIL_VERIFY" as any);
    const code = extractCode();

    const record = await repos.otp.findActive(email, "REGISTRATION_EMAIL_VERIFY" as any);
    expect(record).not.toBeNull();
    // Force expiry by re-writing the record directly through the repo.
    await repos.otp.upsertForSend(email, "REGISTRATION_EMAIL_VERIFY" as any, record!.codeHash, new Date(Date.now() - 1000));

    const result = await verifyRegistrationOtp(repos.otp, email, code, "REGISTRATION_EMAIL_VERIFY" as any);
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error).toMatch(/expired/i);
  });

  it("cannot be consumed twice by registration", async () => {
    const repos = createMemoryRepositorySet();
    const email = uniqueEmail();
    await sendRegistrationOtp(repos.otp, email, "REGISTRATION_EMAIL_VERIFY" as any);
    const code = extractCode();
    await verifyRegistrationOtp(repos.otp, email, code, "REGISTRATION_EMAIL_VERIFY" as any);

    const first = await consumeVerifiedOtp(repos.otp, email, "REGISTRATION_EMAIL_VERIFY" as any);
    expect(first.ok).toBe(true);

    const second = await consumeVerifiedOtp(repos.otp, email, "REGISTRATION_EMAIL_VERIFY" as any);
    expect(second.ok).toBe(false);
  });

  it("locks out after too many failed attempts", async () => {
    const repos = createMemoryRepositorySet();
    const email = uniqueEmail();
    await sendRegistrationOtp(repos.otp, email, "REGISTRATION_EMAIL_VERIFY" as any);

    let lastResult;
    for (let i = 0; i < 5; i++) {
      lastResult = await verifyRegistrationOtp(repos.otp, email, "999999", "REGISTRATION_EMAIL_VERIFY" as any);
    }
    expect(lastResult!.ok).toBe(false);
    expect((lastResult as any).locked).toBe(true);
  });

  it("enforces a resend cooldown", async () => {
    const repos = createMemoryRepositorySet();
    const email = uniqueEmail();
    await sendRegistrationOtp(repos.otp, email, "REGISTRATION_EMAIL_VERIFY" as any);
    const second = await sendRegistrationOtp(repos.otp, email, "REGISTRATION_EMAIL_VERIFY" as any);
    expect(second.ok).toBe(false);
  });
});
