import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { createMemoryRepositorySet } from "@/lib/db/adapters/memory";
import { createSession } from "@/lib/auth/sessionStore";
import { hashPassword } from "@/lib/auth/password";
import { POST as uploadDocument } from "@/app/api/business-documents/upload/route";
import { GET as listDocuments } from "@/app/api/business-documents/route";
import { DELETE as deleteDocument } from "@/app/api/business-documents/[id]/route";
import { GET as getDocumentFile } from "@/app/api/business-documents/[id]/file/route";

const PDF_BYTES = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.from("fake pdf body for testing")]);
const TEXT_BYTES = Buffer.from("this is not a real document, just plain text");

let counter = 0;
async function createPharmacyOwnerSession() {
  counter += 1;
  const repos = createMemoryRepositorySet();
  const pharmacy = await repos.pharmacies.create({
    tradeName: `Doc Test Pharmacy ${counter}`,
    ownerName: "Test Owner",
    drugLicenseNo: `DL-DHK-2024-${9000 + counter}`,
    phone: `0171${1000000 + counter}`,
    address: "Test Address",
    thana: "Test Thana",
    district: "Dhaka",
  });
  const user = await repos.users.create({
    email: `doc-owner-${counter}@example.com`,
    phone: `0171${2000000 + counter}`,
    fullName: "Test Owner",
    passwordHash: hashPassword("irrelevant"),
    role: "PHARMACY_OWNER" as any,
    pharmacyId: pharmacy.id,
  });
  const { token } = createSession(user.id);
  return { pharmacy, user, token };
}

function authedRequest(url: string, token: string, init: { method?: string; body?: BodyInit } = {}) {
  const headers = new Headers();
  headers.set("Authorization", `Bearer ${token}`);
  return new NextRequest(url, { method: init.method || "GET", headers, body: init.body as any });
}

function uploadForm(buffer: Buffer, fileName: string, type: string) {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(buffer)], fileName));
  form.set("type", type);
  form.set("documentNumber", "TRAD/TEST/0001");
  return form;
}

describe("business document upload", () => {
  it("accepts a valid PDF document", async () => {
    const { token } = await createPharmacyOwnerSession();
    const res = await uploadDocument(
      authedRequest("http://localhost/api/business-documents/upload", token, {
        method: "POST",
        body: uploadForm(PDF_BYTES, "trade_license.pdf", "TRADE_LICENSE"),
      })
    );
    const data = await (res as Response).json();
    expect(res.status).toBe(201);
    expect(data.success).toBe(true);
    expect(data.document.status).toBe("PENDING");
  });

  it("rejects a file whose real bytes don't match an allowed type", async () => {
    const { token } = await createPharmacyOwnerSession();
    const res = await uploadDocument(
      authedRequest("http://localhost/api/business-documents/upload", token, {
        method: "POST",
        body: uploadForm(TEXT_BYTES, "fake.pdf", "TRADE_LICENSE"),
      })
    );
    expect(res.status).toBe(400);
  });

  it("rejects an oversized file", async () => {
    const { token } = await createPharmacyOwnerSession();
    const big = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(6 * 1024 * 1024, 1)]);
    const res = await uploadDocument(
      authedRequest("http://localhost/api/business-documents/upload", token, {
        method: "POST",
        body: uploadForm(big, "big.pdf", "TRADE_LICENSE"),
      })
    );
    expect(res.status).toBe(400);
  });

  it("denies a second pharmacy's access to another pharmacy's document", async () => {
    const owner1 = await createPharmacyOwnerSession();
    const owner2 = await createPharmacyOwnerSession();

    const uploadRes = await uploadDocument(
      authedRequest("http://localhost/api/business-documents/upload", owner1.token, {
        method: "POST",
        body: uploadForm(PDF_BYTES, "trade_license.pdf", "TRADE_LICENSE"),
      })
    );
    const uploaded = await (uploadRes as Response).json();

    const fileRes = await getDocumentFile(
      authedRequest(`http://localhost/api/business-documents/${uploaded.document.id}/file`, owner2.token),
      { params: { id: uploaded.document.id } }
    );
    expect(fileRes.status).toBe(403);

    const deleteRes = await deleteDocument(
      authedRequest(`http://localhost/api/business-documents/${uploaded.document.id}`, owner2.token, { method: "DELETE" }),
      { params: { id: uploaded.document.id } }
    );
    expect(deleteRes.status).toBe(403);
  });

  it("allows the owning pharmacy to list and remove its own pending document", async () => {
    const owner = await createPharmacyOwnerSession();
    const uploadRes = await uploadDocument(
      authedRequest("http://localhost/api/business-documents/upload", owner.token, {
        method: "POST",
        body: uploadForm(PDF_BYTES, "trade_license.pdf", "TRADE_LICENSE"),
      })
    );
    const uploaded = await (uploadRes as Response).json();

    const listRes = await listDocuments(authedRequest("http://localhost/api/business-documents", owner.token));
    const listed = await (listRes as Response).json();
    expect(listed.documents.some((d: any) => d.id === uploaded.document.id)).toBe(true);

    const deleteRes = await deleteDocument(
      authedRequest(`http://localhost/api/business-documents/${uploaded.document.id}`, owner.token, { method: "DELETE" }),
      { params: { id: uploaded.document.id } }
    );
    expect(deleteRes.status).toBe(200);
  });
});
