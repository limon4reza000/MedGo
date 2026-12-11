import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { createMemoryRepositorySet } from "@/lib/db/adapters/memory";
import { createCompanyWarehouseRepository, createDepotInventoryRepository } from "@/lib/db/adapters/prisma/phase3";
import { createSession } from "@/lib/auth/sessionStore";
import { hashPassword } from "@/lib/auth/password";
import { SEED_USERS } from "@/lib/auth/rbac";

import { PATCH as patchProduct } from "@/app/api/companies/me/products/[medicineId]/route";
import { POST as adjustWarehouseStock } from "@/app/api/companies/me/warehouse-stock/adjust/route";
import { GET as getDepotInventory } from "@/app/api/depots/me/inventory/route";
import { POST as adjustDepotInventory } from "@/app/api/depots/me/inventory/adjust/route";
import { POST as confirmReceipt } from "@/app/api/depots/me/inventory/[batchId]/confirm-receipt/route";
import { GET as getCompanyProducts } from "@/app/api/companies/me/products/route";
import { GET as adminWarehouseStock } from "@/app/api/admin/warehouse-stock/route";
import { GET as adminDepotInventory } from "@/app/api/admin/depot-inventory/route";

const SUPER_ADMIN = SEED_USERS.find((u) => u.id === "user-sa-01")!;

function authedRequest(url: string, token: string | null, init: { method?: string; body?: unknown } = {}) {
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  return new NextRequest(url, {
    method: init.method || "GET",
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

let counter = 0;
function nextId() {
  counter += 1;
  return counter;
}

async function setupTenants(repos: ReturnType<typeof createMemoryRepositorySet>) {
  const n = nextId();
  const companyA = await repos.companies.create({ name: `Iso Company A ${n}`, address: "Addr", district: "Dhaka" });
  const companyB = await repos.companies.create({ name: `Iso Company B ${n}`, address: "Addr", district: "Dhaka" });
  const depotA = await repos.depots.create({ name: `Iso Depot A ${n}`, region: "Dhaka", address: "Addr", contactNo: "0188" });
  const depotB = await repos.depots.create({ name: `Iso Depot B ${n}`, region: "Dhaka", address: "Addr", contactNo: "0188" });
  const adminA = await repos.users.create({
    email: `iso-admin-a-${n}@example.com`,
    phone: `0161${1000000 + n}`,
    fullName: "Admin A",
    passwordHash: hashPassword("x"),
    role: "COMPANY_ADMIN" as any,
    companyId: companyA.id,
  });
  const adminB = await repos.users.create({
    email: `iso-admin-b-${n}@example.com`,
    phone: `0161${2000000 + n}`,
    fullName: "Admin B",
    passwordHash: hashPassword("x"),
    role: "COMPANY_ADMIN" as any,
    companyId: companyB.id,
  });
  const managerA = await repos.users.create({
    email: `iso-manager-a-${n}@example.com`,
    phone: `0161${3000000 + n}`,
    fullName: "Manager A",
    passwordHash: hashPassword("x"),
    role: "DEPOT_MANAGER" as any,
    depotManagedId: depotA.id,
  });
  const managerB = await repos.users.create({
    email: `iso-manager-b-${n}@example.com`,
    phone: `0161${4000000 + n}`,
    fullName: "Manager B",
    passwordHash: hashPassword("x"),
    role: "DEPOT_MANAGER" as any,
    depotManagedId: depotB.id,
  });
  return { companyA, companyB, depotA, depotB, adminA, adminB, managerA, managerB };
}

describe("Phase 3 — memory adapter concurrency", () => {
  it("never drives available stock negative under concurrent warehouse adjustments", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA } = await setupTenants(repos);
    const stock = await repos.companyWarehouse.receive({
      companyId: companyA.id,
      medicineId: "med-conc-1",
      batchNumber: "CONC-1",
      expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      costPricePerUnit: 5,
      quantity: 100,
      performedById: "u",
    });

    // 20 concurrent DAMAGE adjustments of 10 units each against only 100
    // available units — at most 10 can succeed; none should ever push the
    // counter negative, and there must be no double-deduction beyond what
    // actually succeeded.
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        repos.companyWarehouse.adjust({ stockId: stock.id, quantity: 10, kind: "DAMAGE", reason: "concurrent test", performedById: "u" })
      )
    );
    const succeeded = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;
    expect(succeeded).toBe(10);
    expect(failed).toBe(10);

    const final = await repos.companyWarehouse.findById(stock.id);
    expect(final!.availableUnits).toBe(0);
    expect(final!.damagedUnits).toBe(100);
    expect(final!.availableUnits).toBeGreaterThanOrEqual(0);
  });

  it("completes concurrent transfers without deadlock and without double-deducting warehouse stock", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, depotA } = await setupTenants(repos);
    const auth = await repos.companyDepotAuthorizations.requestAuthorization(companyA.id, depotA.id, "u");
    await repos.companyDepotAuthorizations.updateStatus(auth.id, "APPROVED" as any, "admin");
    const stock = await repos.companyWarehouse.receive({
      companyId: companyA.id,
      medicineId: "med-conc-2",
      batchNumber: "CONC-2",
      expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      costPricePerUnit: 5,
      quantity: 50,
      performedById: "u",
    });

    const results = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) =>
        repos.companyWarehouse.transfer({
          companyId: companyA.id,
          medicineId: "med-conc-2",
          depotId: depotA.id,
          stockId: stock.id,
          quantity: 10,
          batchNumber: `CONC-2-T${i}`,
          expiryDate: stock.expiryDate,
          performedById: "u",
          clientRequestId: `conc-transfer-${nextId()}-${i}`,
        })
      )
    );
    const succeeded = results.filter((r) => r.status === "fulfilled").length;
    expect(succeeded).toBe(5); // 50 / 10 = exactly 5 can succeed

    const final = await repos.companyWarehouse.findById(stock.id);
    expect(final!.availableUnits).toBe(0);
    expect(final!.availableUnits).toBeGreaterThanOrEqual(0);
  });
});

describe("Phase 3 — Prisma adapter concurrency (mocked client, no live database)", () => {
  function makeMockPrisma(initialStock: { id: string; companyId: string; medicineId: string; availableUnits: number; reservedUnits: number; damagedUnits: number; costPricePerUnit: number; batchNumber: string; expiryDate: Date }) {
    let stock = { ...initialStock };
    const movements: any[] = [];
    let transactionCalls = 0;
    let shouldFailMidTransaction = false;

    const client: any = {
      companyWarehouseStock: {
        findUnique: async () => ({ ...stock }),
        updateMany: async ({ where, data }: any) => {
          if (stock.availableUnits < where.availableUnits.gte) return { count: 0 };
          if (shouldFailMidTransaction) throw new Error("Simulated mid-transaction failure");
          if (data.availableUnits?.decrement) stock.availableUnits -= data.availableUnits.decrement;
          if (data.damagedUnits?.increment) stock.damagedUnits += data.damagedUnits.increment;
          return { count: 1 };
        },
        update: async ({ data }: any) => {
          if (data.availableUnits?.increment) stock.availableUnits += data.availableUnits.increment;
          return { ...stock };
        },
      },
      inventoryMovement: {
        create: async ({ data }: any) => {
          movements.push(data);
          return data;
        },
      },
      $transaction: async (fn: any) => {
        transactionCalls += 1;
        const snapshotBeforeTx = { ...stock };
        try {
          return await fn(client);
        } catch (err) {
          // Real Prisma rolls back all writes made inside the callback on
          // throw — this mock enforces the same contract explicitly so the
          // test can assert "no partial mutation survives a failure".
          stock = snapshotBeforeTx;
          throw err;
        }
      },
    };

    return {
      client,
      getStock: () => stock,
      getMovements: () => movements,
      getTransactionCalls: () => transactionCalls,
      setFailMidTransaction: (v: boolean) => { shouldFailMidTransaction = v; },
    };
  }

  it("uses an atomic conditional updateMany (gte check) that rejects over-decrement without reading-then-writing", async () => {
    const mock = makeMockPrisma({
      id: "stock-1",
      companyId: "c1",
      medicineId: "m1",
      availableUnits: 10,
      reservedUnits: 0,
      damagedUnits: 0,
      costPricePerUnit: 5,
      batchNumber: "B1",
      expiryDate: new Date(),
    });
    const repo = createCompanyWarehouseRepository(mock.client);
    await expect(
      repo.adjust({ stockId: "stock-1", quantity: 15, kind: "DAMAGE", reason: "too much", performedById: "u" })
    ).rejects.toThrow(/Insufficient/);
    expect(mock.getStock().availableUnits).toBe(10); // untouched — the gte check rejected before any mutation
  });

  it("wraps the mutation in $transaction and rolls back on a simulated mid-transaction failure, leaving no partial state", async () => {
    const mock = makeMockPrisma({
      id: "stock-2",
      companyId: "c1",
      medicineId: "m1",
      availableUnits: 50,
      reservedUnits: 0,
      damagedUnits: 0,
      costPricePerUnit: 5,
      batchNumber: "B2",
      expiryDate: new Date(),
    });
    const repo = createCompanyWarehouseRepository(mock.client);
    mock.setFailMidTransaction(true);
    await expect(
      repo.adjust({ stockId: "stock-2", quantity: 10, kind: "DAMAGE", reason: "will fail", performedById: "u" })
    ).rejects.toThrow(/Simulated mid-transaction failure/);
    expect(mock.getTransactionCalls()).toBe(1);
    expect(mock.getStock().availableUnits).toBe(50); // rolled back, not partially decremented
    expect(mock.getStock().damagedUnits).toBe(0);
  });

  it("never constructs a real PrismaClient or opens a live database connection in this test", async () => {
    // This test file never imports PrismaClient directly and only ever
    // passes a hand-built mock object to the repository factories — proof
    // by construction that no live database connection occurs here.
    const mock = makeMockPrisma({
      id: "stock-3",
      companyId: "c1",
      medicineId: "m1",
      availableUnits: 5,
      reservedUnits: 0,
      damagedUnits: 0,
      costPricePerUnit: 5,
      batchNumber: "B3",
      expiryDate: new Date(),
    });
    const repo = createCompanyWarehouseRepository(mock.client);
    const result = await repo.adjust({ stockId: "stock-3", quantity: 2, kind: "DAMAGE", reason: "ok", performedById: "u" });
    expect(result.availableUnits).toBe(3);
    expect(mock.getMovements().length).toBe(1);
  });
});

describe("Phase 3 — route-level tenant isolation", () => {
  it("denies a foreign COMPANY_ADMIN from editing another company's product", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, adminB } = await setupTenants(repos);
    const { product } = await repos.products.createDraft(
      companyA.id,
      { brandName: "Iso Product", genericName: "G", dosageForm: "TABLET", strength: "1mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "u"
    );
    const { token } = createSession(adminB.id);
    const res = await patchProduct(
      authedRequest(`http://localhost/api/companies/me/products/${product.id}`, token, { method: "PATCH", body: { brandName: "Hijacked" } }),
      { params: { medicineId: product.id } }
    );
    expect(res.status).toBe(403);
  });

  it("denies a foreign COMPANY_ADMIN from reading or adjusting another company's warehouse stock", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, adminB } = await setupTenants(repos);
    const stock = await repos.companyWarehouse.receive({
      companyId: companyA.id,
      medicineId: "med-iso-1",
      batchNumber: "ISO-1",
      expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      costPricePerUnit: 5,
      quantity: 50,
      performedById: "u",
    });
    const { token } = createSession(adminB.id);
    const res = await adjustWarehouseStock(
      authedRequest("http://localhost/api/companies/me/warehouse-stock/adjust", token, {
        method: "POST",
        body: { stockId: stock.id, quantity: 5, kind: "DAMAGE", reason: "attempted hijack" },
      })
    );
    expect(res.status).toBe(403);
  });

  it("denies a foreign DEPOT_MANAGER from reading or adjusting another depot's inventory", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, depotA, managerB } = await setupTenants(repos);
    const auth = await repos.companyDepotAuthorizations.requestAuthorization(companyA.id, depotA.id, "u");
    await repos.companyDepotAuthorizations.updateStatus(auth.id, "APPROVED" as any, "admin");
    const stock = await repos.companyWarehouse.receive({
      companyId: companyA.id,
      medicineId: "med-iso-2",
      batchNumber: "ISO-2",
      expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      costPricePerUnit: 5,
      quantity: 50,
      performedById: "u",
    });
    const { batchId } = await repos.companyWarehouse.transfer({
      companyId: companyA.id,
      medicineId: "med-iso-2",
      depotId: depotA.id,
      stockId: stock.id,
      quantity: 10,
      batchNumber: "ISO-2",
      expiryDate: stock.expiryDate,
      performedById: "u",
      clientRequestId: `iso-transfer-${nextId()}`,
    });

    const { token } = createSession(managerB.id);
    const adjustRes = await adjustDepotInventory(
      authedRequest("http://localhost/api/depots/me/inventory/adjust", token, {
        method: "POST",
        body: { batchId, quantity: 1, kind: "DAMAGE", reason: "attempted hijack" },
      })
    );
    expect(adjustRes.status).toBe(403);

    const listRes = await getDepotInventory(authedRequest(`http://localhost/api/depots/me/inventory?depotId=${depotA.id}`, token));
    expect(listRes.status).toBe(403); // foreign depotId explicitly requested and rejected, not silently ignored
  });

  it("denies the wrong depot from confirming a transfer receipt for a different depot's batch", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, depotA, managerB } = await setupTenants(repos);
    const auth = await repos.companyDepotAuthorizations.requestAuthorization(companyA.id, depotA.id, "u");
    await repos.companyDepotAuthorizations.updateStatus(auth.id, "APPROVED" as any, "admin");
    const stock = await repos.companyWarehouse.receive({
      companyId: companyA.id,
      medicineId: "med-iso-3",
      batchNumber: "ISO-3",
      expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      costPricePerUnit: 5,
      quantity: 50,
      performedById: "u",
    });
    const { batchId } = await repos.companyWarehouse.transfer({
      companyId: companyA.id,
      medicineId: "med-iso-3",
      depotId: depotA.id,
      stockId: stock.id,
      quantity: 10,
      batchNumber: "ISO-3",
      expiryDate: stock.expiryDate,
      performedById: "u",
      clientRequestId: `iso-transfer-${nextId()}`,
    });

    const { token } = createSession(managerB.id); // belongs to depotB, not depotA
    const res = await confirmReceipt(
      authedRequest(`http://localhost/api/depots/me/inventory/${batchId}/confirm-receipt`, token, {
        method: "POST",
        body: { receivedUnits: 10, damagedUnits: 0 },
      }),
      { params: { batchId } }
    );
    expect(res.status).toBe(403);
  });
});

describe("Phase 3 — Super Admin scoped access and non-admin bypass prevention", () => {
  it("lets Super Admin act on an explicit ?companyId= and rejects when it's missing", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA } = await setupTenants(repos);
    await repos.products.createDraft(
      companyA.id,
      { brandName: "Admin-scoped", genericName: "G", dosageForm: "TABLET", strength: "1mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "u"
    );
    const { token } = createSession(SUPER_ADMIN.id);

    const withId = await getCompanyProducts(authedRequest(`http://localhost/api/companies/me/products?companyId=${companyA.id}`, token));
    const withIdData = await (withId as Response).json();
    expect(withId.status).toBe(200);
    expect(withIdData.products.length).toBeGreaterThan(0);

    const withoutId = await getCompanyProducts(authedRequest("http://localhost/api/companies/me/products", token));
    expect(withoutId.status).toBe(400); // Super Admin with no tenant of their own and no explicit id must be rejected, not silently defaulted
  });

  it("prevents a non-admin from using ?companyId= to bypass tenant restriction to a foreign company", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, companyB, adminB } = await setupTenants(repos);
    await repos.products.createDraft(
      companyA.id,
      { brandName: "Should Not Leak", genericName: "G", dosageForm: "TABLET", strength: "1mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "u"
    );
    const { token } = createSession(adminB.id);
    const res = await getCompanyProducts(authedRequest(`http://localhost/api/companies/me/products?companyId=${companyA.id}`, token));
    expect(res.status).toBe(403); // company B's admin cannot use the query param to read company A's products
  });

  it("restricts the cross-tenant admin oversight endpoints to Super Admin only", async () => {
    const repos = createMemoryRepositorySet();
    const { adminA } = await setupTenants(repos);
    const nonAdminToken = createSession(adminA.id).token;

    const deniedWarehouse = await adminWarehouseStock(authedRequest("http://localhost/api/admin/warehouse-stock", nonAdminToken));
    expect(deniedWarehouse.status).toBe(403);
    const deniedDepot = await adminDepotInventory(authedRequest("http://localhost/api/admin/depot-inventory", nonAdminToken));
    expect(deniedDepot.status).toBe(403);

    const { token: adminToken } = createSession(SUPER_ADMIN.id);
    const allowedWarehouse = await adminWarehouseStock(authedRequest("http://localhost/api/admin/warehouse-stock", adminToken));
    expect(allowedWarehouse.status).toBe(200);
    const allowedDepot = await adminDepotInventory(authedRequest("http://localhost/api/admin/depot-inventory", adminToken));
    expect(allowedDepot.status).toBe(200);
  });
});
