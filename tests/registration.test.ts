import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

let lastEmailBody = "";
vi.mock("@/lib/email/provider", () => ({
  sendEmail: vi.fn(async (_to: string, _subject: string, body: string) => {
    lastEmailBody = body;
    return { delivered: true, provider: "test" };
  }),
}));

import { POST as sendOtp } from "@/app/api/auth/email-otp/send/route";
import { POST as verifyOtp } from "@/app/api/auth/email-otp/verify/route";
import { POST as registerPharmacy } from "@/app/api/pharmacies/register/route";
import { POST as registerCompany } from "@/app/api/companies/register/route";
import { POST as registerDepot } from "@/app/api/depots/register/route";

function jsonRequest(url: string, body: unknown) {
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function extractOtpCode(): string {
  const match = lastEmailBody.match(/code is (\d{6})/);
  if (!match) throw new Error("No OTP code captured from mocked email body: " + lastEmailBody);
  return match[1];
}

async function verifyEmail(email: string) {
  await sendOtp(jsonRequest("http://localhost/api/auth/email-otp/send", { email, purpose: "REGISTRATION_EMAIL_VERIFY" }));
  const code = extractOtpCode();
  const res = await verifyOtp(
    jsonRequest("http://localhost/api/auth/email-otp/verify", { email, code, purpose: "REGISTRATION_EMAIL_VERIFY" })
  );
  const data = await (res as Response).json();
  expect(data.success).toBe(true);
}

let counter = 0;
function uniqueEmail(prefix: string) {
  counter += 1;
  return `${prefix}.${Date.now()}.${counter}@example.com`;
}

describe("pharmacy registration", () => {
  it("accepts a fully valid registration after email verification", async () => {
    const email = uniqueEmail("pharmacy");
    await verifyEmail(email);

    const res = await registerPharmacy(
      jsonRequest("http://localhost/api/pharmacies/register", {
        tradeName: "Green Care Pharmacy",
        address: "Holding 42, Road 7, Uttara",
        district: "Dhaka",
        upazila: "Uttara",
        ownerName: "Dr. Rafiqul Islam",
        ownerPhone: "01711000111",
        ownerEmail: email,
        password: "SuperSecret123",
        drugLicenseNo: "DL-DHK-2024-001",
        tradeLicenseNo: "TRAD/DSCC/0001/2024",
        tinNumber: "123456789012",
      })
    );
    const data = await (res as Response).json();
    expect(res.status).toBe(201);
    expect(data.success).toBe(true);
    expect(data.status).toBe("PENDING_VERIFICATION");
  });

  it("rejects registration with an invalid drug license format", async () => {
    const email = uniqueEmail("pharmacy-bad");
    await verifyEmail(email);

    const res = await registerPharmacy(
      jsonRequest("http://localhost/api/pharmacies/register", {
        tradeName: "Bad Pharmacy",
        address: "Some address here",
        district: "Dhaka",
        ownerName: "Some Owner",
        ownerPhone: "01711000112",
        ownerEmail: email,
        password: "SuperSecret123",
        drugLicenseNo: "NOT-A-REAL-LICENSE",
        tradeLicenseNo: "TRAD/0002/2024",
        tinNumber: "123456789013",
      })
    );
    expect(res.status).toBe(400);
  });

  it("rejects registration without a verified email", async () => {
    const email = uniqueEmail("pharmacy-unverified");
    // No verifyEmail() call this time.
    const res = await registerPharmacy(
      jsonRequest("http://localhost/api/pharmacies/register", {
        tradeName: "Unverified Pharmacy",
        address: "Some address here",
        district: "Dhaka",
        ownerName: "Some Owner",
        ownerPhone: "01711000113",
        ownerEmail: email,
        password: "SuperSecret123",
        drugLicenseNo: "DL-DHK-2024-002",
        tradeLicenseNo: "TRAD/0003/2024",
        tinNumber: "123456789014",
      })
    );
    expect(res.status).toBe(400);
  });

  it("rejects a duplicate drug license number", async () => {
    const email1 = uniqueEmail("dup-a");
    await verifyEmail(email1);
    await registerPharmacy(
      jsonRequest("http://localhost/api/pharmacies/register", {
        tradeName: "First Pharmacy",
        address: "Address A",
        district: "Dhaka",
        ownerName: "Owner A",
        ownerPhone: "01711000114",
        ownerEmail: email1,
        password: "SuperSecret123",
        drugLicenseNo: "DL-DHK-2024-777",
        tradeLicenseNo: "TRAD/0004/2024",
        tinNumber: "123456789015",
      })
    );

    const email2 = uniqueEmail("dup-b");
    await verifyEmail(email2);
    const res = await registerPharmacy(
      jsonRequest("http://localhost/api/pharmacies/register", {
        tradeName: "Second Pharmacy",
        address: "Address B",
        district: "Dhaka",
        ownerName: "Owner B",
        ownerPhone: "01711000115",
        ownerEmail: email2,
        password: "SuperSecret123",
        drugLicenseNo: "DL-DHK-2024-777",
        tradeLicenseNo: "TRAD/0005/2024",
        tinNumber: "123456789016",
      })
    );
    expect(res.status).toBe(409);
  });
});

describe("pharmaceutical company registration", () => {
  it("accepts a valid company registration", async () => {
    const email = uniqueEmail("company");
    await verifyEmail(email);

    const res = await registerCompany(
      jsonRequest("http://localhost/api/companies/register", {
        name: `Test Pharma ${Date.now()}`,
        address: "Corporate HQ, Mohakhali",
        district: "Dhaka",
        adminFullName: "Farhan Tanveer",
        adminEmail: email,
        password: "SuperSecret123",
        tradeLicenseNo: "TRAD/CORP/0001/2024",
        tinNumber: "987654321012",
      })
    );
    const data = await (res as Response).json();
    expect(res.status).toBe(201);
    expect(data.success).toBe(true);
  });

  it("rejects an invalid company registration (missing required fields)", async () => {
    const res = await registerCompany(jsonRequest("http://localhost/api/companies/register", { name: "A" }));
    expect(res.status).toBe(400);
  });
});

describe("depot registration", () => {
  it("accepts a valid depot registration", async () => {
    const email = uniqueEmail("depot");
    await verifyEmail(email);

    const res = await registerDepot(
      jsonRequest("http://localhost/api/depots/register", {
        name: "Dhaka Central Depot",
        managerFullName: "Jalal Uddin",
        contactNo: "01822000111",
        contactEmail: email,
        password: "SuperSecret123",
        address: "Plot 18, Tejgaon Industrial Area",
        region: "Dhaka Central",
      })
    );
    const data = await (res as Response).json();
    expect(res.status).toBe(201);
    expect(data.success).toBe(true);
  });
});
