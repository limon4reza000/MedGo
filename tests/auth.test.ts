import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, getSession, destroySession } from "@/lib/auth/sessionStore";
import {
  resolveUser,
  requireRole,
  requirePermission,
  enforceTenantBoundary,
  resolvePharmacyScope,
  resolveCompanyScope,
  resolveDepotScope,
} from "@/lib/auth/guards";
import { SEED_USERS, Permission, CanonicalRole, toCanonicalRole } from "@/lib/auth/rbac";
import { UserRole } from "@/types/domain";
import { POST as login } from "@/app/api/auth/login/route";
import { GET as me } from "@/app/api/auth/me/route";
import { POST as checkoutValidate } from "@/app/api/orders/checkout/validate/route";

const PHARMACY_OWNER = SEED_USERS.find((u) => u.id === "user-po-01")!; // pharm-01
const OTHER_PHARMACY_OWNER = SEED_USERS.find((u) => u.id === "user-po-02")!; // pharm-02
const COMPANY_ADMIN = SEED_USERS.find((u) => u.id === "user-ca-01")!; // comp-square
const DEPOT_MANAGER = SEED_USERS.find((u) => u.id === "user-dm-01")!; // depot-dhk-01
const SUPER_ADMIN = SEED_USERS.find((u) => u.id === "user-sa-01")!;

const DEMO_PASSWORD = "MedGo@2026";

function requestWithToken(
  url: string,
  token: string | null,
  init: { method?: string; body?: string } = {}
) {
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body) headers.set("Content-Type", "application/json");
  return new NextRequest(url, { method: init.method, body: init.body, headers });
}

describe("password hashing", () => {
  it("round-trips a correct password", () => {
    const hash = hashPassword("correct-horse-battery-staple");
    expect(verifyPassword("correct-horse-battery-staple", hash)).toBe(true);
  });

  it("rejects an incorrect password", () => {
    const hash = hashPassword("correct-horse-battery-staple");
    expect(verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("never throws on a malformed stored hash", () => {
    expect(verifyPassword("anything", "not-a-real-hash")).toBe(false);
  });
});

describe("session store", () => {
  it("resolves a freshly created session to its user id", () => {
    const { token } = createSession("user-po-01");
    const session = getSession(token);
    expect(session?.userId).toBe("user-po-01");
  });

  it("returns null for an unknown token", () => {
    expect(getSession("not-a-real-token")).toBeNull();
  });

  it("returns null for a destroyed session", () => {
    const { token } = createSession("user-po-01");
    destroySession(token);
    expect(getSession(token)).toBeNull();
  });

  it("returns null for an expired session", () => {
    const { token } = createSession("user-po-01");
    const session = getSession(token)!;
    session.expiresAt = Date.now() - 1000; // force expiry
    expect(getSession(token)).toBeNull();
  });
});

describe("resolveUser — forged / invalid sessions", () => {
  it("returns null with no token at all", () => {
    const req = requestWithToken("http://localhost/api/x", null);
    expect(resolveUser(req)).toBeNull();
  });

  it("rejects the legacy forged base64 token format (userId:role)", () => {
    const forged = `mgtok_${Buffer.from("user-sa-01:SUPER_ADMIN").toString("base64")}`;
    const req = requestWithToken("http://localhost/api/x", forged);
    expect(resolveUser(req)).toBeNull();
  });

  it("rejects a session token whose userId no longer resolves to a real user", () => {
    const { token } = createSession("user-does-not-exist");
    const req = requestWithToken("http://localhost/api/x", token);
    expect(resolveUser(req)).toBeNull();
  });

  it("resolves a real session to the real seed user, with the role taken from the server record (not the token)", () => {
    const { token } = createSession(PHARMACY_OWNER.id);
    const req = requestWithToken("http://localhost/api/x", token);
    const user = resolveUser(req);
    expect(user?.id).toBe(PHARMACY_OWNER.id);
    expect(user?.role).toBe(UserRole.PHARMACY_OWNER);
  });
});

describe("role escalation", () => {
  it("requireRole denies a company-scoped role attempting a pharmacy-only action", () => {
    const { token } = createSession(COMPANY_ADMIN.id);
    const req = requestWithToken("http://localhost/api/x", token);
    const result = requireRole(req, [UserRole.PHARMACY_OWNER]);
    expect("errorResponse" in result).toBe(true);
  });

  it("requirePermission denies a permission the role genuinely lacks", () => {
    const { token } = createSession(DEPOT_MANAGER.id); // no MANAGE_CREDIT_LIMITS permission
    const req = requestWithToken("http://localhost/api/x", token);
    const result = requirePermission(req, Permission.MANAGE_CREDIT_LIMITS);
    expect("errorResponse" in result).toBe(true);
  });

  it("super admin bypasses requireRole's allow-list", () => {
    const { token } = createSession(SUPER_ADMIN.id);
    const req = requestWithToken("http://localhost/api/x", token);
    const result = requireRole(req, [UserRole.DEPOT_MANAGER]);
    expect("errorResponse" in result).toBe(false);
  });

  it("toCanonicalRole maps every legacy role onto exactly one of the 4 canonical roles", () => {
    const allCanonical = Object.values(UserRole).map(toCanonicalRole);
    for (const c of allCanonical) {
      expect(Object.values(CanonicalRole)).toContain(c);
    }
  });
});

describe("tenant isolation — cross-pharmacy / cross-company / unauthorized depot", () => {
  it("denies cross-pharmacy access", () => {
    const result = enforceTenantBoundary(PHARMACY_OWNER, { pharmacyId: OTHER_PHARMACY_OWNER.pharmacyId });
    expect(result.isAllowed).toBe(false);
  });

  it("denies cross-company access", () => {
    const result = enforceTenantBoundary(COMPANY_ADMIN, { companyId: "comp-beximco" });
    expect(result.isAllowed).toBe(false);
  });

  it("denies unauthorized depot access", () => {
    const result = enforceTenantBoundary(DEPOT_MANAGER, { depotId: "depot-ctg-99" });
    expect(result.isAllowed).toBe(false);
  });

  it("denies pharmacy-scoped access for a user with no pharmacyId at all (not just a mismatched one)", () => {
    const result = enforceTenantBoundary(COMPANY_ADMIN, { pharmacyId: "pharm-01" });
    expect(result.isAllowed).toBe(false);
  });

  it("allows a user to access their own tenant data", () => {
    const result = enforceTenantBoundary(PHARMACY_OWNER, { pharmacyId: PHARMACY_OWNER.pharmacyId });
    expect(result.isAllowed).toBe(true);
  });

  it("super admin bypasses tenant isolation entirely", () => {
    const result = enforceTenantBoundary(SUPER_ADMIN, { pharmacyId: "pharm-99", companyId: "comp-x", depotId: "depot-x" });
    expect(result.isAllowed).toBe(true);
  });
});

describe("resolve*Scope helpers — client-controlled tenant id manipulation", () => {
  it("rejects a client-supplied pharmacyId that does not belong to the caller", () => {
    const result = resolvePharmacyScope(PHARMACY_OWNER, OTHER_PHARMACY_OWNER.pharmacyId);
    expect("errorResponse" in result).toBe(true);
  });

  it("silently ignoring is not an option: no pharmacyId supplied still resolves to the caller's own", () => {
    const result = resolvePharmacyScope(PHARMACY_OWNER, null);
    expect("pharmacyId" in result && result.pharmacyId).toBe(PHARMACY_OWNER.pharmacyId);
  });

  it("rejects a client-supplied companyId that does not belong to the caller", () => {
    const result = resolveCompanyScope(COMPANY_ADMIN, "comp-beximco");
    expect("errorResponse" in result).toBe(true);
  });

  it("rejects a client-supplied depotId that does not belong to the caller", () => {
    const result = resolveDepotScope(DEPOT_MANAGER, "depot-ctg-99");
    expect("errorResponse" in result).toBe(true);
  });

  it("a user with no pharmacy association gets a 403, not a default pharmacy", () => {
    const result = resolvePharmacyScope(COMPANY_ADMIN, null);
    expect("errorResponse" in result).toBe(true);
  });
});

describe("login route — identity and credentials", () => {
  it("rejects an unknown identifier instead of fabricating an account", async () => {
    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: "01700000099", password: "anything" }),
      headers: { "Content-Type": "application/json" },
    });
    const res = await login(req);
    expect(res.status).toBe(401);
  });

  it("rejects a wrong password for a real seed user", async () => {
    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: PHARMACY_OWNER.phone, password: "wrong-password" }),
      headers: { "Content-Type": "application/json" },
    });
    const res = await login(req);
    expect(res.status).toBe(401);
  });

  it("logs in with the correct demo password and issues an opaque session cookie", async () => {
    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: PHARMACY_OWNER.phone, password: DEMO_PASSWORD }),
      headers: { "Content-Type": "application/json" },
    });
    const res = await login(req);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.user.role).toBe(UserRole.PHARMACY_OWNER);
    // the cookie value must not be a base64 blob containing userId:role
    const setCookie = res.headers.get("set-cookie") || "";
    expect(setCookie).not.toContain("mgtok_");
  });

  it("ignores a client-supplied role for an unrecognized identifier (no escalation path)", async () => {
    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: "01799999999", password: "x", role: "SUPER_ADMIN" }),
      headers: { "Content-Type": "application/json" },
    });
    const res = await login(req);
    expect(res.status).toBe(401);
  });
});

describe("/api/auth/me — no default identity fallback", () => {
  it("returns 401 when there is no session at all", async () => {
    const req = requestWithToken("http://localhost/api/auth/me", null);
    const res = await me(req);
    expect(res.status).toBe(401);
  });

  it("returns the real user for a valid session", async () => {
    const { token } = createSession(PHARMACY_OWNER.id);
    const req = requestWithToken("http://localhost/api/auth/me", token);
    const res = await me(req);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.user.id).toBe(PHARMACY_OWNER.id);
  });
});

describe("checkout authentication", () => {
  it("rejects checkout validation with no session", async () => {
    const req = requestWithToken("http://localhost/api/orders/checkout/validate", null, {
      method: "POST",
      body: JSON.stringify({ pharmacyId: "pharm-01", items: [] }),
    });
    const res = await checkoutValidate(req);
    expect(res.status).toBe(401);
  });

  it("rejects checkout validation attempting to use another pharmacy's id", async () => {
    const { token } = createSession(PHARMACY_OWNER.id); // pharm-01
    const req = requestWithToken("http://localhost/api/orders/checkout/validate", token, {
      method: "POST",
      body: JSON.stringify({ pharmacyId: OTHER_PHARMACY_OWNER.pharmacyId, items: [{ medicineId: "med-01" }] }),
    });
    const res = await checkoutValidate(req);
    expect(res.status).toBe(403);
  });
});
