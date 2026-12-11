/**
 * Email delivery abstraction. No real provider is wired in by default — the
 * dev transport only logs to the console and must never be mistaken for
 * actual delivery.
 *
 * To enable real delivery in production, set:
 *   EMAIL_PROVIDER=smtp
 *   SMTP_HOST=
 *   SMTP_PORT=
 *   SMTP_USER=
 *   SMTP_PASS=
 *   SMTP_FROM=
 *
 * (SMTP via nodemailer is recommended — works with Gmail/SES/SendGrid SMTP
 * relays alike without adding provider-specific SDKs. Not installed yet;
 * install `nodemailer` and implement sendViaSmtp() below when you have
 * real credentials to configure.)
 */

export interface SendEmailResult {
  delivered: boolean;
  provider: string;
}

export async function sendEmail(to: string, subject: string, body: string): Promise<SendEmailResult> {
  const provider = process.env.EMAIL_PROVIDER || "console";

  if (provider === "smtp") {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
      throw new Error(
        "EMAIL_PROVIDER=smtp requires SMTP_HOST, SMTP_USER, and SMTP_PASS to be configured."
      );
    }
    throw new Error(
      "SMTP email delivery is not yet implemented (nodemailer is not installed). " +
        "Install `nodemailer` and implement sendViaSmtp() in lib/email/provider.ts before using EMAIL_PROVIDER=smtp."
    );
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "No real email provider is configured for production (EMAIL_PROVIDER is unset or 'console'). " +
        "Refusing to pretend an OTP email was delivered."
    );
  }

  // eslint-disable-next-line no-console
  console.log(`[dev email] to=${to} subject="${subject}"\n${body}`);
  return { delivered: true, provider: "console" };
}
