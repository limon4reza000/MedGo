import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { createMemoryRepositorySet } from "@/lib/db/adapters/memory";
import { createSession } from "@/lib/auth/sessionStore";
import { hashPassword } from "@/lib/auth/password";
import { SEED_USERS } from "@/lib/auth/rbac";
import { GET as listRegistrations } from "@/app/api/admin/registrations/route";
import { GET as getRegistration } from "@/app/api/admin/registrations/[entityType]/[id]/route";
import { POST as approveRegistration } from "@/app/api/admin/registrations/[entityType]/[id]/approve/route";
import { POST as rejectRegistration } from "@/app/api/admin/registrations/[entityType]/[id]/reject/route";
import { POST as suspendBusiness } from "@/app/api/admin/businesses/[entityType]/[id]/suspend/route";

const SUPER_ADMIN = SEED_USERS.find((u) => u.id === "user-sa-01")!;

function authedRequest(url: string, token: string, init: { method?: string; body?: unknown } = {}) {
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  return new NextRequest(url, {
    method: init.method || "GET",
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

let counter = 0;
async function createPendingPharmacy() {
  counter += 1;
  const repos = createMemoryRepositorySet();
  const pharmacy = await repos.pharmacies.create({
    tradeName: `Admin Test Pharmacy ${counter}`,
    ownerName: "Owner",
    drugLicenseNo: `DL-DHK-2024-${5000 + counter}`,
    phone: `0188${1000000 + counter}`,
    address: "Address",
    thana: "Thana",
    district: "Dhaka",
  });
  await repos.pharmacies.updateStatus(pharmacy.id, "PENDING_VERIFICATION" as any);
  const owner = await repos.users.create({
    email: `admin-test-owner-${counter}@example.com`,
    phone: `0188${2000000 + counter}`,
    fullName: "Owner",
    passwordHash: hashPassword("irrelevant"),
    role: "PHARMACY_OWNER" as any,
    pharmacyId: pharmacy.id,
  });
  return { pharmacy, owner };
}

describe("admin verification queue", () => {
  it("lists pending registrations for Super Admin", async () => {
    await createPendingPharmacy();
    const { token } = createSession(SUPER_ADMIN.id);
    const res = await listRegistrations(authedRequest("http://localhost/api/admin/registrations", token));
    const data = await (res as Response).json();
    expect(res.status).toBe(200);
    expect(data.registrations.length).toBeGreaterThan(0);
  });

  it("denies the registrations queue to a non-admin business account", async () => {
    const { owner } = await createPendingPharmacy();
    const { token } = createSession(owner.id);
    const res = await listRegistrations(authedRequest("http://localhost/api/admin/registrations", token));
    expect(res.status).toBe(403);
  });

  it("approves a pending pharmacy and records an audit entry", async () => {
    const { pharmacy } = await createPendingPharmacy();
    const { token } = createSession(SUPER_ADMIN.id);

    const res = await approveRegistration(
      authedRequest(`http://localhost/api/admin/registrations/pharmacy/${pharmacy.id}/approve`, token, { method: "POST", body: {} }),
      { params: { entityType: "pharmacy", id: pharmacy.id } }
    );
    const data = await (res as Response).json();
    expect(res.status).toBe(200);
    expect(data.business.status).toBe("APPROVED");

    const detailRes = await getRegistration(
      authedRequest(`http://localhost/api/admin/registrations/pharmacy/${pharmacy.id}`, token),
      { params: { entityType: "pharmacy", id: pharmacy.id } }
    );
    const detail = await (detailRes as Response).json();
    expect(detail.history.some((h: any) => h.action === "APPROVED")).toBe(true);
  });

  it("rejects a pending pharmacy only with a reason, and records it", async () => {
    const { pharmacy } = await createPendingPharmacy();
    const { token } = createSession(SUPER_ADMIN.id);

    const missingReason = await rejectRegistration(
      authedRequest(`http://localhost/api/admin/registrations/pharmacy/${pharmacy.id}/reject`, token, { method: "POST", body: {} }),
      { params: { entityType: "pharmacy", id: pharmacy.id } }
    );
    expect(missingReason.status).toBe(400);

    const res = await rejectRegistration(
      authedRequest(`http://localhost/api/admin/registrations/pharmacy/${pharmacy.id}/reject`, token, {
        method: "POST",
        body: { reason: "Trade license document is illegible." },
      }),
      { params: { entityType: "pharmacy", id: pharmacy.id } }
    );
    const data = await (res as Response).json();
    expect(res.status).toBe(200);
    expect(data.business.status).toBe("REJECTED");
  });

  it("denies a business owner approving its own registration", async () => {
    const { pharmacy, owner } = await createPendingPharmacy();
    const { token } = createSession(owner.id);

    const res = await approveRegistration(
      authedRequest(`http://localhost/api/admin/registrations/pharmacy/${pharmacy.id}/approve`, token, { method: "POST", body: {} }),
      { params: { entityType: "pharmacy", id: pharmacy.id } }
    );
    expect(res.status).toBe(403);
  });

  it("only allows suspending an already-approved business", async () => {
    const { pharmacy } = await createPendingPharmacy();
    const { token } = createSession(SUPER_ADMIN.id);

    const tooEarly = await suspendBusiness(
      authedRequest(`http://localhost/api/admin/businesses/pharmacy/${pharmacy.id}/suspend`, token, {
        method: "POST",
        body: { reason: "test reason" },
      }),
      { params: { entityType: "pharmacy", id: pharmacy.id } }
    );
    expect(tooEarly.status).toBe(409);

    await approveRegistration(
      authedRequest(`http://localhost/api/admin/registrations/pharmacy/${pharmacy.id}/approve`, token, { method: "POST", body: {} }),
      { params: { entityType: "pharmacy", id: pharmacy.id } }
    );

    const res = await suspendBusiness(
      authedRequest(`http://localhost/api/admin/businesses/pharmacy/${pharmacy.id}/suspend`, token, {
        method: "POST",
        body: { reason: "Repeated compliance violations." },
      }),
      { params: { entityType: "pharmacy", id: pharmacy.id } }
    );
    const data = await (res as Response).json();
    expect(res.status).toBe(200);
    expect(data.business.status).toBe("SUSPENDED");
  });
});
