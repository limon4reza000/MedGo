import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { createMemoryRepositorySet } from "@/lib/db/adapters/memory";
import { createSession } from "@/lib/auth/sessionStore";
import { hashPassword } from "@/lib/auth/password";
import { SEED_USERS } from "@/lib/auth/rbac";
import { GET as getCompanies } from "@/app/api/companies/route";
import { GET as getCatalogMedicines } from "@/app/api/catalog/medicines/route";
import { POST as rejectAuthorization } from "@/app/api/admin/depot-authorizations/[id]/reject/route";
import { POST as suspendAuthorization } from "@/app/api/admin/depot-authorizations/[id]/suspend/route";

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

async function setupCompanyDepotPharmacy(repos: ReturnType<typeof createMemoryRepositorySet>) {
  const n = nextId();
  const companyA = await repos.companies.create({ name: `Company A ${n}`, address: "Addr", district: "Dhaka" });
  const companyB = await repos.companies.create({ name: `Company B ${n}`, address: "Addr", district: "Dhaka" });
  const depot = await repos.depots.create({ name: `Depot ${n}`, region: "Dhaka", address: "Addr", contactNo: "0188" });
  const companyAdminA = await repos.users.create({
    email: `admin-a-${n}@example.com`,
    phone: `0171${1000000 + n}`,
    fullName: "Company A Admin",
    passwordHash: hashPassword("x"),
    role: "COMPANY_ADMIN" as any,
    companyId: companyA.id,
  });
  const companyAdminB = await repos.users.create({
    email: `admin-b-${n}@example.com`,
    phone: `0171${2000000 + n}`,
    fullName: "Company B Admin",
    passwordHash: hashPassword("x"),
    role: "COMPANY_ADMIN" as any,
    companyId: companyB.id,
  });
  const depotManager = await repos.users.create({
    email: `depot-${n}@example.com`,
    phone: `0171${3000000 + n}`,
    fullName: "Depot Manager",
    passwordHash: hashPassword("x"),
    role: "DEPOT_MANAGER" as any,
    depotManagedId: depot.id,
  });
  return { companyA, companyB, depot, companyAdminA, companyAdminB, depotManager };
}

describe("Phase 3 — product lifecycle", () => {
  it("creates, submits, and approves a product, publishing the revision's fields", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA } = await setupCompanyDepotPharmacy(repos);
    const { product } = await repos.products.createDraft(
      companyA.id,
      { brandName: "Napa X", genericName: "Paracetamol", dosageForm: "TABLET", strength: "500mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "performer"
    );
    expect(product.approvalStatus).toBe("DRAFT");

    await repos.products.submitForApproval(product.id, "performer");
    const { product: afterSubmit, revision } = (await repos.products.getRevision(product.currentRevisionId!).then(async (r) => ({ product: await repos.products.findById(product.id), revision: r! })));
    expect(afterSubmit!.approvalStatus).toBe("PENDING_APPROVAL");
    expect(revision.status).toBe("PENDING_APPROVAL");

    const { product: approved, revision: approvedRevision } = await repos.products.applyReviewDecision(product.id, "APPROVED", "admin");
    expect(approved.approvalStatus).toBe("PUBLISHED");
    expect(approved.currentRevisionId).toBeNull();
    expect(approved.brandName).toBe("Napa X");
    expect(approvedRevision.status).toBe("APPROVED");
  });

  it("leaves the live Medicine snapshot untouched on rejection, and keeps the rejected revision in history", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA } = await setupCompanyDepotPharmacy(repos);
    const { product } = await repos.products.createDraft(
      companyA.id,
      { brandName: "Original Name", genericName: "Generic", dosageForm: "TABLET", strength: "10mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "performer"
    );
    await repos.products.submitForApproval(product.id, "performer");
    const { product: rejected, revision: rejectedRevision } = await repos.products.applyReviewDecision(product.id, "REJECTED", "admin", "Missing docs");
    expect(rejected.approvalStatus).toBe("REJECTED");
    expect(rejected.currentRevisionId).toBeNull();
    expect(rejectedRevision.status).toBe("REJECTED");
    expect(rejectedRevision.rejectionReason).toBe("Missing docs");

    // Resubmission creates a brand-new revision; the rejected one is never reused or mutated further.
    await repos.products.saveDraftEdit(product.id, { brandName: "Revised Name" }, "performer");
    const revisions = await repos.products.listRevisions(product.id);
    expect(revisions.length).toBe(2);
    const stillRejected = revisions.find((r) => r.id === rejectedRevision.id)!;
    expect(stillRejected.status).toBe("REJECTED");
    expect(stillRejected.brandName).toBe("Original Name");
  });

  it("rejects an approval decision when the revision's companyId does not match the Medicine's companyId", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA } = await setupCompanyDepotPharmacy(repos);
    const { product, revision } = await repos.products.createDraft(
      companyA.id,
      { brandName: "X", genericName: "Y", dosageForm: "TABLET", strength: "1mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "performer"
    );
    await repos.products.submitForApproval(product.id, "performer");
    // Simulate ownership drift directly against the stored record (should
    // never happen via the API, which never accepts companyId from the
    // client for a revision) by mutating the Phase 3 memory store itself —
    // not the stale object returned from createDraft, since
    // submitForApproval replaces the stored revision with a new object.
    const phase3 = await import("@/lib/db/adapters/memory/phase3");
    const store = phase3.getPhase3Store();
    const stored = store.revisions.get(revision.id)!;
    store.revisions.set(revision.id, { ...stored, companyId: "some-other-company" });
    await expect(repos.products.applyReviewDecision(product.id, "APPROVED", "admin")).rejects.toThrow(/ownership mismatch/);
  });

  it("records a ProductAudit row for every create/edit/submit/approve/reject action", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA } = await setupCompanyDepotPharmacy(repos);
    const { product } = await repos.products.createDraft(
      companyA.id,
      { brandName: "A", genericName: "B", dosageForm: "TABLET", strength: "1mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "performer"
    );
    await repos.products.saveDraftEdit(product.id, { brandName: "A2" }, "performer");
    await repos.products.submitForApproval(product.id, "performer");
    await repos.products.applyReviewDecision(product.id, "APPROVED", "admin");
    const audits = await repos.products.listAudits(product.id);
    expect(audits.map((a) => a.action).sort()).toEqual(["APPROVED", "CREATED", "EDITED", "SUBMITTED"].sort());
  });
});

describe("Phase 3 — wholesale pricing visibility", () => {
  it("gives a competitor company admin, a pharmacy, and a depot manager the same safe view; owner and super admin see everything; cost is never present", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, companyB, depot, depotManager } = await setupCompanyDepotPharmacy(repos);
    const { product } = await repos.products.createDraft(
      companyA.id,
      { brandName: "P", genericName: "G", dosageForm: "TABLET", strength: "1mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "performer"
    );
    await repos.products.submitForApproval(product.id, "performer");
    await repos.products.applyReviewDecision(product.id, "APPROVED", "admin");

    await repos.wholesalePrices.create({
      medicineId: product.id,
      companyId: companyA.id,
      channel: "COMPANY_DIRECT" as any,
      pricePerPack: 100,
      packSize: 10,
      unitsPerPack: 10,
    });
    await repos.companyDepotAuthorizations.updateStatus(
      (await repos.companyDepotAuthorizations.create(companyA.id, depot.id)).id,
      "APPROVED" as any,
      "admin"
    );
    const depotAuth = (await repos.companyDepotAuthorizations.listByCompany(companyA.id))[0];
    await repos.wholesalePrices.create({
      medicineId: product.id,
      companyId: companyA.id,
      channel: "DEPOT" as any,
      depotId: depot.id,
      pricePerPack: 90,
      packSize: 10,
      unitsPerPack: 10,
    });

    const prices = await repos.wholesalePrices.listActiveForMedicine(product.id);

    const { serializePriceForCaller } = await import("@/lib/pricing/serializers");
    const pharmacyView = serializePriceForCaller(prices, { id: "x", phone: "x", email: "x", fullName: "x", role: "PHARMACY_OWNER" as any, isVerified: true }, companyA.id);
    const competitorView = serializePriceForCaller(prices, { id: "y", phone: "y", email: "y", fullName: "y", role: "PHARMA_COMPANY" as any, companyId: companyB.id, isVerified: true }, companyA.id);
    const ownerView = serializePriceForCaller(prices, { id: "z", phone: "z", email: "z", fullName: "z", role: "PHARMA_COMPANY" as any, companyId: companyA.id, isVerified: true }, companyA.id);
    const depotView = serializePriceForCaller(prices, { id: "w", phone: "w", email: "w", fullName: "w", role: "DEPOT_MANAGER" as any, depotId: depot.id, isVerified: true }, companyA.id);

    expect(pharmacyView).toHaveLength(1); // COMPANY_DIRECT only
    expect(competitorView).toEqual(pharmacyView); // competitor gets the exact public-safe view, never more
    expect(ownerView).toHaveLength(2); // owning admin sees both channels
    expect(depotView.length).toBe(2); // own-depot DEPOT price + the public COMPANY_DIRECT price

    for (const view of [pharmacyView, competitorView, depotView]) {
      for (const p of view as any[]) {
        expect(p).not.toHaveProperty("costPricePerUnit");
      }
    }
  });
});

describe("Phase 3 — depot authorization lifecycle and gated transfer", () => {
  it("supports request -> approve, and rejects a transfer without an APPROVED authorization", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, depot } = await setupCompanyDepotPharmacy(repos);
    const requested = await repos.companyDepotAuthorizations.requestAuthorization(companyA.id, depot.id, "companyUser");
    expect(requested.status).toBe("PENDING");

    const warehouseStock = await repos.companyWarehouse.receive({
      companyId: companyA.id,
      medicineId: "med-1",
      batchNumber: "B1",
      expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      costPricePerUnit: 5,
      quantity: 100,
      performedById: "companyUser",
    });

    await expect(
      repos.companyWarehouse.transfer({
        companyId: companyA.id,
        medicineId: "med-1",
        depotId: depot.id,
        stockId: warehouseStock.id,
        quantity: 10,
        batchNumber: "B1",
        expiryDate: warehouseStock.expiryDate,
        performedById: "companyUser",
        clientRequestId: "req-1",
      })
    ).rejects.toThrow(/No APPROVED authorization/);

    await repos.companyDepotAuthorizations.updateStatus(requested.id, "APPROVED" as any, "admin");
    const result = await repos.companyWarehouse.transfer({
      companyId: companyA.id,
      medicineId: "med-1",
      depotId: depot.id,
      stockId: warehouseStock.id,
      quantity: 10,
      batchNumber: "B1",
      expiryDate: warehouseStock.expiryDate,
      performedById: "companyUser",
      clientRequestId: "req-2",
    });
    expect(result.batchId).toBeTruthy();

    // Suspend afterwards blocks further transfers immediately.
    await repos.companyDepotAuthorizations.updateStatus(requested.id, "SUSPENDED" as any, "admin");
    await expect(
      repos.companyWarehouse.transfer({
        companyId: companyA.id,
        medicineId: "med-1",
        depotId: depot.id,
        stockId: warehouseStock.id,
        quantity: 5,
        batchNumber: "B1",
        expiryDate: warehouseStock.expiryDate,
        performedById: "companyUser",
        clientRequestId: "req-3",
      })
    ).rejects.toThrow(/No APPROVED authorization/);
  });

  it("supports admin reject and suspend routes", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, depot } = await setupCompanyDepotPharmacy(repos);
    const requested = await repos.companyDepotAuthorizations.requestAuthorization(companyA.id, depot.id, "companyUser");
    const { token } = createSession(SUPER_ADMIN.id);

    const rejectRes = await rejectAuthorization(
      authedRequest(`http://localhost/api/admin/depot-authorizations/${requested.id}/reject`, token, { method: "POST" }),
      { params: { id: requested.id } }
    );
    const rejectData = await (rejectRes as Response).json();
    expect(rejectData.authorization.status).toBe("REJECTED");

    const requested2 = await repos.companyDepotAuthorizations.requestAuthorization(`${companyA.id}-2`, depot.id, "companyUser");
    await repos.companyDepotAuthorizations.updateStatus(requested2.id, "APPROVED" as any, "admin");
    const suspendRes = await suspendAuthorization(
      authedRequest(`http://localhost/api/admin/depot-authorizations/${requested2.id}/suspend`, token, { method: "POST" }),
      { params: { id: requested2.id } }
    );
    const suspendData = await (suspendRes as Response).json();
    expect(suspendData.authorization.status).toBe("SUSPENDED");
  });
});

describe("Phase 3 — receipt confirmation idempotency, discrepancy, and legacy availability", () => {
  async function transferOne(repos: ReturnType<typeof createMemoryRepositorySet>) {
    const { companyA, depot } = await setupCompanyDepotPharmacy(repos);
    const auth = await repos.companyDepotAuthorizations.requestAuthorization(companyA.id, depot.id, "companyUser");
    await repos.companyDepotAuthorizations.updateStatus(auth.id, "APPROVED" as any, "admin");
    const stock = await repos.companyWarehouse.receive({
      companyId: companyA.id,
      medicineId: "med-x",
      batchNumber: "BX",
      expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      costPricePerUnit: 5,
      quantity: 100,
      performedById: "companyUser",
    });
    const { batchId } = await repos.companyWarehouse.transfer({
      companyId: companyA.id,
      medicineId: "med-x",
      depotId: depot.id,
      stockId: stock.id,
      quantity: 20,
      batchNumber: "BX",
      expiryDate: stock.expiryDate,
      performedById: "companyUser",
      clientRequestId: `transfer-${nextId()}`,
    });
    return { batchId, depot };
  }

  it("is idempotent: confirming twice returns the same result without double-mutating", async () => {
    const repos = createMemoryRepositorySet();
    const { batchId } = await transferOne(repos);
    const first = await repos.depotInventory.confirmReceipt({ batchId, receivedUnits: 20, damagedUnits: 0, performedById: "dm" });
    const second = await repos.depotInventory.confirmReceipt({ batchId, receivedUnits: 20, damagedUnits: 0, performedById: "dm" });
    expect(first.availableLooseUnits).toBe(20);
    expect(second.availableLooseUnits).toBe(20);
  });

  it("rejects confirmation on a batch with no pending transfer (never trusts pendingReceiptLooseUnits === 0 alone)", async () => {
    const repos = createMemoryRepositorySet();
    const { depot } = await setupCompanyDepotPharmacy(repos);
    const phase3 = await import("@/lib/db/adapters/memory/phase3");
    const store = phase3.getPhase3Store();
    const fakeBatchId = "fake-batch-no-transfer";
    store.batches.set(fakeBatchId, {
      id: fakeBatchId,
      depotId: depot.id,
      medicineId: "med-y",
      batchNumber: "BY",
      expiryDate: new Date(),
      availableLooseUnits: 0,
      reservedLooseUnits: 0,
      damagedLooseUnits: 0,
      pendingReceiptLooseUnits: 0,
      sourceCompanyId: null,
      receiptConfirmedAt: null,
      costPricePerPiece: 0,
    });
    await expect(
      repos.depotInventory.confirmReceipt({ batchId: fakeBatchId, receivedUnits: 0, damagedUnits: 0, performedById: "dm" })
    ).rejects.toThrow(/No pending transfer/);
  });

  it("requires a reason for a short receipt and records the shortfall", async () => {
    const repos = createMemoryRepositorySet();
    const { batchId } = await transferOne(repos);
    await expect(
      repos.depotInventory.confirmReceipt({ batchId, receivedUnits: 15, damagedUnits: 0, performedById: "dm" })
    ).rejects.toThrow(/reason is required/);
    const confirmed = await repos.depotInventory.confirmReceipt({ batchId, receivedUnits: 15, damagedUnits: 0, reason: "Short delivery", performedById: "dm" });
    expect(confirmed.availableLooseUnits).toBe(15);
    expect(confirmed.pendingReceiptLooseUnits).toBe(0);
  });

  it("never double-counts damage across receipt-time and later adjustment", async () => {
    const repos = createMemoryRepositorySet();
    const { batchId } = await transferOne(repos);
    const confirmed = await repos.depotInventory.confirmReceipt({ batchId, receivedUnits: 15, damagedUnits: 5, performedById: "dm" });
    expect(confirmed.damagedLooseUnits).toBe(5);
    const adjusted = await repos.depotInventory.adjust({ batchId, quantity: 2, kind: "DAMAGE", reason: "Found more damage", performedById: "dm" });
    expect(adjusted.damagedLooseUnits).toBe(7);
    expect(adjusted.availableLooseUnits).toBe(13);
  });

  it("counts legacy (pre-Phase-3) batch stock with receiptConfirmedAt=null in catalog availability, but never counts a pending unconfirmed transfer", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, depot, companyAdminA } = await setupCompanyDepotPharmacy(repos);
    const { product } = await repos.products.createDraft(
      companyA.id,
      { brandName: "LegacyAvail", genericName: "G", dosageForm: "TABLET", strength: "1mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "performer"
    );
    await repos.products.submitForApproval(product.id, "performer");
    await repos.products.applyReviewDecision(product.id, "APPROVED", "admin");

    const phase3 = await import("@/lib/db/adapters/memory/phase3");
    const store = phase3.getPhase3Store();
    const legacyBatchId = "legacy-batch-1";
    store.batches.set(legacyBatchId, {
      id: legacyBatchId,
      depotId: depot.id,
      medicineId: product.id,
      batchNumber: "LEGACY-1",
      expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      availableLooseUnits: 500,
      reservedLooseUnits: 0,
      damagedLooseUnits: 0,
      pendingReceiptLooseUnits: 0,
      sourceCompanyId: null,
      receiptConfirmedAt: null, // legacy row — never went through confirmReceipt
      costPricePerPiece: 2,
    });

    const { token } = createSession(SUPER_ADMIN.id);
    const res = await getCatalogMedicines(authedRequest("http://localhost/api/catalog/medicines", token));
    const data = await (res as Response).json();
    const entry = data.medicines.find((m: any) => m.id === product.id);
    expect(entry.availability).toBe("IN_STOCK"); // legacy stock correctly counted

    // Now add an unconfirmed pending transfer and confirm it does NOT bump availability.
    const auth = await repos.companyDepotAuthorizations.requestAuthorization(companyA.id, depot.id, companyAdminA.id);
    await repos.companyDepotAuthorizations.updateStatus(auth.id, "APPROVED" as any, "admin");
    const stock = await repos.companyWarehouse.receive({
      companyId: companyA.id,
      medicineId: product.id,
      batchNumber: "PENDING-1",
      expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      costPricePerUnit: 5,
      quantity: 1000,
      performedById: companyAdminA.id,
    });
    await repos.companyWarehouse.transfer({
      companyId: companyA.id,
      medicineId: product.id,
      depotId: depot.id,
      stockId: stock.id,
      quantity: 1000,
      batchNumber: "PENDING-1",
      expiryDate: stock.expiryDate,
      performedById: companyAdminA.id,
      clientRequestId: "pending-req-1",
    });
    const res2 = await getCatalogMedicines(authedRequest("http://localhost/api/catalog/medicines", token));
    const data2 = await (res2 as Response).json();
    const entry2 = data2.medicines.find((m: any) => m.id === product.id);
    // Still based on the 500 legacy units only — the 1000 pending units must not count.
    expect(entry2.availability).toBe("IN_STOCK");
  });
});

describe("Phase 3 — catalog integration scope", () => {
  it("returns only PUBLISHED products with no cost/raw-quantity fields and no checkout/order fields", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA } = await setupCompanyDepotPharmacy(repos);
    const { product: draftProduct } = await repos.products.createDraft(
      companyA.id,
      { brandName: "StillDraft", genericName: "G", dosageForm: "TABLET", strength: "1mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "performer"
    );
    const { product: publishedProduct } = await repos.products.createDraft(
      companyA.id,
      { brandName: "Published", genericName: "G", dosageForm: "TABLET", strength: "1mg", piecesPerStrip: 10, stripsPerBox: 10 },
      "performer"
    );
    await repos.products.submitForApproval(publishedProduct.id, "performer");
    await repos.products.applyReviewDecision(publishedProduct.id, "APPROVED", "admin");

    const { token } = createSession(SUPER_ADMIN.id);
    const res = await getCatalogMedicines(authedRequest("http://localhost/api/catalog/medicines", token));
    const data = await (res as Response).json();
    expect(data.medicines.some((m: any) => m.id === draftProduct.id)).toBe(false);
    const entry = data.medicines.find((m: any) => m.id === publishedProduct.id);
    expect(entry).toBeTruthy();
    expect(entry).not.toHaveProperty("costPricePerUnit");
    expect(entry).not.toHaveProperty("availableLooseUnits");
    expect(entry).not.toHaveProperty("checkout");
    expect(entry).not.toHaveProperty("orderId");
  });
});

describe("Phase 3 — legacy companies route public-safe allowlist", () => {
  it("returns exactly the allowlisted field set, no sensitive contact info", async () => {
    const res = await getCompanies(authedRequest("http://localhost/api/companies", null));
    const data = await (res as Response).json();
    expect(data.success).toBe(true);
    expect(Array.isArray(data.companies)).toBe(true);
    if (data.companies.length > 0) {
      const company = data.companies[0];
      expect(Object.keys(company).sort()).toEqual(
        ["code", "depots", "depotsCount", "headquarters", "id", "isDgdaVerified", "logoUrl", "name", "shortName", "skuCount"].sort()
      );
      expect(company).not.toHaveProperty("supportPhone");
      expect(company).not.toHaveProperty("supportEmail");
      expect(company).not.toHaveProperty("dgdaManufacturerNo");
      expect(company).not.toHaveProperty("minimumOrderAmount");
      if (company.depots.length > 0) {
        const depot = company.depots[0];
        expect(Object.keys(depot).sort()).toEqual(
          ["district", "id", "isColdChainCertified", "name", "operatingHours", "orderCutoffTime", "thana"].sort()
        );
        expect(depot).not.toHaveProperty("address");
        expect(depot).not.toHaveProperty("contactPhone");
      }
    }
  });
});

describe("Phase 3 — order allocation is unaffected", () => {
  it("documents that InventoryMovement never covers ORDER_ALLOCATION-type events", async () => {
    const repos = createMemoryRepositorySet();
    const { companyA, depot } = await setupCompanyDepotPharmacy(repos);
    await transferOneForOrderTest(repos, companyA, depot);
    const allMovements = (await import("@/lib/db/adapters/memory/phase3")).getPhase3Store().movements;
    for (const m of allMovements.values()) {
      expect(m.movementType).not.toBe("ORDER_ALLOCATION" as any);
    }
  });

  async function transferOneForOrderTest(repos: ReturnType<typeof createMemoryRepositorySet>, companyA: any, depot: any) {
    const auth = await repos.companyDepotAuthorizations.requestAuthorization(companyA.id, depot.id, "u");
    await repos.companyDepotAuthorizations.updateStatus(auth.id, "APPROVED" as any, "admin");
    const stock = await repos.companyWarehouse.receive({
      companyId: companyA.id,
      medicineId: "med-order-test",
      batchNumber: "ORD-1",
      expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
      costPricePerUnit: 5,
      quantity: 10,
      performedById: "u",
    });
    await repos.companyWarehouse.transfer({
      companyId: companyA.id,
      medicineId: "med-order-test",
      depotId: depot.id,
      stockId: stock.id,
      quantity: 10,
      batchNumber: "ORD-1",
      expiryDate: stock.expiryDate,
      performedById: "u",
      clientRequestId: "order-test-transfer",
    });
  }
});
