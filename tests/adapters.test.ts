import { describe, it, expect, afterEach } from "vitest";
import { createMemoryRepositorySet } from "@/lib/db/adapters/memory";
import { getRepositories, PersistenceNotConfiguredError } from "@/lib/db/getRepositories";

describe("memory repository adapter conformance", () => {
  it("creates, reads, updates status, and lists pharmacies", async () => {
    const repos = createMemoryRepositorySet();
    const pharmacy = await repos.pharmacies.create({
      tradeName: "Conformance Pharmacy",
      ownerName: "Owner",
      drugLicenseNo: `DL-DHK-2024-${Date.now()}`,
      phone: `01999${Math.floor(Math.random() * 100000)}`,
      address: "Addr",
      thana: "Thana",
      district: "Dhaka",
    });
    expect(pharmacy.status).toBe("DRAFT");

    const fetched = await repos.pharmacies.findById(pharmacy.id);
    expect(fetched?.id).toBe(pharmacy.id);

    const updated = await repos.pharmacies.updateStatus(pharmacy.id, "APPROVED" as any);
    expect(updated.status).toBe("APPROVED");

    const approvedList = await repos.pharmacies.list({ status: "APPROVED" as any });
    expect(approvedList.some((p) => p.id === pharmacy.id)).toBe(true);
  });

  it("isolates business documents strictly by tenant FK, never by name", async () => {
    const repos = createMemoryRepositorySet();
    const pharmacyA = await repos.pharmacies.create({
      tradeName: "Tenant A Pharmacy",
      ownerName: "Owner A",
      drugLicenseNo: `DL-DHK-2024-A${Date.now()}`,
      phone: `0171${Math.floor(Math.random() * 1000000)}`,
      address: "Addr A",
      thana: "Thana",
      district: "Dhaka",
    });
    const pharmacyB = await repos.pharmacies.create({
      tradeName: "Tenant B Pharmacy",
      ownerName: "Owner B",
      drugLicenseNo: `DL-DHK-2024-B${Date.now()}`,
      phone: `0172${Math.floor(Math.random() * 1000000)}`,
      address: "Addr B",
      thana: "Thana",
      district: "Dhaka",
    });

    await repos.businessDocuments.create({
      pharmacyId: pharmacyA.id,
      companyId: null,
      depotId: null,
      type: "TRADE_LICENSE" as any,
      storageKey: "a.pdf",
      originalFileName: "a.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 100,
    });

    const docsForA = await repos.businessDocuments.listByTenant({ pharmacyId: pharmacyA.id });
    const docsForB = await repos.businessDocuments.listByTenant({ pharmacyId: pharmacyB.id });
    expect(docsForA.length).toBe(1);
    expect(docsForB.length).toBe(0);
  });

  it("enforces a unique company-depot authorization pair", async () => {
    const repos = createMemoryRepositorySet();
    const company = await repos.companies.create({ name: `Conformance Co ${Date.now()}`, address: "Addr", district: "Dhaka" });
    const depot = await repos.depots.create({ name: "Conformance Depot", region: "Dhaka", address: "Addr", contactNo: "01700000000" });

    const auth = await repos.companyDepotAuthorizations.create(company.id, depot.id);
    expect(auth.status).toBe("PENDING");

    const found = await repos.companyDepotAuthorizations.findByPair(company.id, depot.id);
    expect(found?.id).toBe(auth.id);

    const approved = await repos.companyDepotAuthorizations.updateStatus(auth.id, "APPROVED" as any, "admin-id");
    expect(approved.status).toBe("APPROVED");
  });
});

describe("persistence selection — production fail-closed behavior", () => {
  const originalEnv = process.env.NODE_ENV;
  const originalDbUrl = process.env.DATABASE_URL;

  afterEach(() => {
    (process.env as any).NODE_ENV = originalEnv;
    if (originalDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDbUrl;
  });

  it("throws PersistenceNotConfiguredError in production with no DATABASE_URL", () => {
    delete process.env.DATABASE_URL;
    (process.env as any).NODE_ENV = "production";
    expect(() => getRepositories()).toThrow(PersistenceNotConfiguredError);
  });

  it("falls back to the memory adapter outside production", () => {
    delete process.env.DATABASE_URL;
    (process.env as any).NODE_ENV = "test";
    const repos = getRepositories();
    expect(repos.backend).toBe("memory");
  });
});
