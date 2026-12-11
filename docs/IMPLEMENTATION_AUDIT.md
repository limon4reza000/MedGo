# MedGo B2B Platform Overhaul — Phase 0 Implementation Audit

Date: 2026-12-12
Scope: Full repository audit prior to the B2B pharmaceutical procurement platform upgrade (Pharmacy ↔ Pharmaceutical Company ↔ Authorized Depot, Smart MOQ/sourcing engine, real auth, business verification). No code was changed to produce this document.

---

## 1. Stack confirmed

Next.js 14.2.15, React 18.3.1, TypeScript 5.6.3, Prisma 5.21.1 (MySQL datasource), Zod 3.23.8, Leaflet 1.9.4 + Google Maps JS loader, `@aws-sdk/client-s3` (present but apparently unused — no S3 calls found; likely intended for document uploads), `@capacitor/*` (Android/iOS wrapper), `sql.js`.

**No bcrypt/argon2/jsonwebtoken/next-auth dependency exists.** No jest/vitest/playwright dependency in `package.json`. `scripts/test-*.js` / `scripts/test_*.py` are standalone ad-hoc smoke scripts, not a CI-integrated test suite.

---

## 2. Authentication — critical security hole, confirmed exploitable

- `lib/auth/guards.ts:9-19` — session resolved from `medgo_session` cookie or `Authorization: Bearer`. Token must start with `mgtok_`; the rest is **base64-decoded**, split on `:` into `[userId, role]`. No signature, no HMAC, no server secret involved.
- `lib/auth/guards.ts:27-39` — if `userId` doesn't match a real seed user, `resolveUser` **still returns a valid authenticated user object built from the embedded `role` string** ("hydrated fallback"). This means a token like `mgtok_${base64("x:SUPER_ADMIN")}` authenticates as an admin with no real account behind it.
- `app/api/auth/login/route.ts:62` mints the token as `mgtok_${base64(userId:role:timestamp)}` — unsigned.
- `app/api/auth/login/route.ts:47-58` — an unrecognized identifier silently creates a brand-new user+pharmacy binding, defaulting role to `PHARMACY_OWNER` and `pharmacyId: "pharm-01"`.
- Cookie flags themselves are fine (`httpOnly`, `sameSite:lax`, `secure` in prod) — the vulnerability is entirely in the token's lack of integrity protection and the fallback-trust behavior in `resolveUser`.
- `requireRole`/`requirePermission` (`guards.ts:50-115`) and `enforceTenantBoundary` (`guards.ts:121-155`) have correct *logic*, but are only as trustworthy as `resolveUser` — currently moot against a forged token.
- `app/api/orders/checkout/validate/route.ts:9` reads `pharmacyId` directly from the request body (default fallback `"pharm-01"`) — a textbook client-controlled tenant ID, not resolved from session. Given 28 of 39 API route files reference `pharmacyId`/`companyId`/`depotId`/`role`, assume each needs individual verification once real auth lands.

**Conclusion:** this is not a hardening task, it's a full replacement. Phase 1 must happen before anything else — every other phase's authorization claims are meaningless until this is fixed.

---

## 3. Database (Prisma schema, 667 lines) — schema is aspirational, not what's running

- `enum UserRole { ADMIN, DEPOT_MANAGER, SALES_REP, PHARMACY_OWNER }` — only 4 values, but a **different 4** than both the app code and the spec (see §6).
- **No `Company` model exists.** `Medicine.manufacturer` (`schema.prisma:231`) is a plain `String`. This is the single biggest structural gap — a Company must become a first-class entity with its own profile, documents, and offers.
- `Pharmacy` (`schema.prisma:148-191`) has a **hardcoded non-nullable `depotId`** (line 173) — contradicts the "Pharmacy must not be forced to one default Depot" requirement.
- `Pharmacy` bakes retail-credit fields directly into the core model: `creditLimit`, `currentBalance`, `creditDaysLimit`, `isCreditBlocked` (lines 167-170) — out-of-scope core feature per spec §2; needs isolating out, not deleting outright until confirmed unused elsewhere.
- No Company↔Depot authorization join table — `Depot` (`schema.prisma:109-142`) has no `companyId` and no concept of which companies it's authorized to carry.
- `Batch` (`schema.prisma:266-298`) is depot-scoped with FEFO-friendly fields (`expiryDate`, `availableLooseUnits`, `reservedLooseUnits`, `isQuarantined`, `isRecalled`) — reusable, but needs a parallel "company warehouse" inventory location since batches today only ever belong to a Depot.
- `Order` (`schema.prisma:336-380`) is flat/single-supplier — one `depotId` per order, no parent/child `OrderGroup` split by company vs. depot. Needs the parent/child redesign (spec §12).
- `LedgerTransaction` (`schema.prisma:439-459`) — pharmacy-credit double-entry ledger, same out-of-scope category as `Pharmacy.creditLimit`.
- `StockReservation` (`schema.prisma:465-481`) has good bones (`lockToken`, `expiresAt`, `status`) but isn't actually exercised by any real transactional reservation logic at runtime (the app runs on `mockDb`, not Prisma — see §4).
- `Invoice` (`schema.prisma:546-565`) reusable; `companyName` is a string, needs to become a real FK once Company exists; needs to split per child-order.
- `ReturnRequest`/`ReturnItem` (`schema.prisma:607-649`) structurally reusable as-is.
- `DemandForecast` (`schema.prisma:487-506`) stores a `confidenceScore` but there's no real ML behind it — matches the spec's instruction to label AI forecasting as "Partially Implemented" (heuristic), not real AI.
- `OrderStatus` enum only has `DRAFT/PENDING_CREDIT_APPROVAL/PROCESSING/ALLOCATED/DISPATCHED/DELIVERED/CANCELLED` — missing most of the richer lifecycle the spec wants (SUBMITTED/ACCEPTED/REJECTED/PACKED/IN_TRANSIT/PARTIALLY_DELIVERED/RETURN_REQUESTED/etc.).
- `vatPercentage Decimal @default(2.40)` on `Medicine` (`schema.prisma:241`) — exactly the hardcoded universal VAT the spec forbids (see §10).

---

## 4. Runtime data layer — the app does not actually use Prisma today

`lib/mockDb.ts` (2,262 lines) is the real runtime store (`initialPharmacies`, `db.getPharmacy`, `db.getMedicine`, `db.getDistributors`, etc.) — **the Prisma schema above is effectively unused/aspirational; the running app is entirely in-memory.**

Companies aren't modeled as entities here either. `app/api/companies/route.ts:16-23` builds the company list from a separate static `lib/data/pharmaCompanies.ts` (`ALL_PHARMA_COMPANIES`) and **fuzzy-matches depots to companies via `.includes()` string matching on name**, falling back to `allDepots[index % allDepots.length]` when no match is found (line 22-23) — meaning a company can get assigned an essentially random, unrelated depot. This is precisely the "polymorphic/stringy relationship that can't be enforced by a relational database" problem the spec warns against.

---

## 5. API routes (39 route files under `app/api/**/route.ts`)

Representative routes read in full:

- `auth/login` (POST) — insecure token mint (§2); fabricates new user+pharmacy for unrecognized identifiers, defaulting role/pharmacyId.
- `orders/checkout/validate` (POST) — client-supplied `pharmacyId` (line 9); "MOQ" is three hardcoded magic numbers keyed by manufacturer-name substring (`Beximco`/`Square` → 2000, else 1500, line 81); a flat, hardcoded 3% "chemist discount" (line 72) standing in for a real trade-offer engine; depot assignment also by manufacturer-name string match (lines 94-98). **This route is today's entire MOQ implementation**, and none of it is configurable or real relative to spec §8.
- `companies/route.ts` — see §4, string-matched depot↔company association with random fallback.
- `credit/route.ts`, `credit/pay/route.ts`, `pharmacies/credit/route.ts`, `ledger/route.ts` — retail-credit-ledger surface, out of scope per spec.
- `ai/slip-parser`, `ai/forecast`, `ai/alternatives` — present and wired but overclaimed in README (§9).

28 of the 39 route files reference `pharmacyId`/`companyId`/`depotId`/`role` directly — each needs individual review once server-side identity resolution is fixed, since the auth layer underneath all of them is currently broken.

---

## 6. Role vocabulary — three incompatible systems exist simultaneously

- **Prisma `UserRole` enum:** `ADMIN, DEPOT_MANAGER, SALES_REP, PHARMACY_OWNER` (4 values).
- **`types/domain.ts` `UserRole`** (what the app/components/rbac.ts actually use): `PHARMACY_OWNER, RETAIL_PHARMACY, SALES_REP, PHARMA_COMPANY, DISTRIBUTOR, DEPOT_MANAGER, ADMIN, SUPER_ADMIN` (8 values).
- **Spec's target:** `SUPER_ADMIN, PHARMACY_OWNER, COMPANY_ADMIN, DEPOT_MANAGER` (4 values).

Specifics:
- `RETAIL_PHARMACY` (staff/dispenser role) doesn't map to the spec's 4 — should fold into Pharmacy membership rather than remain a top-level role.
- `SALES_REP`/MPO (`lib/auth/rbac.ts:46-49`, `components/dashboards/MpoTerminalDashboard.tsx`) — spec explicitly requires removing MPO as a mandatory platform intermediary.
- `PHARMA_COMPANY` → becomes `COMPANY_ADMIN`.
- `DISTRIBUTOR` and `DEPOT_MANAGER` currently have **identical permission sets** (`rbac.ts:61-72`) — pure redundancy, collapse to one `DEPOT_MANAGER`.
- `ADMIN` and `SUPER_ADMIN` also have **identical permission sets** (`rbac.ts:74-109`) — collapse to one `SUPER_ADMIN`.

All three vocabularies must be reconciled into the spec's 4 roles as part of Phase 1/2.

---

## 7. Out-of-scope retail features present (to remove/isolate per spec §2 and §20)

| Feature | Files |
|---|---|
| Credit ledger / customer due | `Pharmacy.creditLimit/currentBalance/isCreditBlocked` (schema:167-170), `components/credit/CreditLimitModal.tsx`, `app/api/credit/*`, `app/api/pharmacies/credit/route.ts`, `components/LedgerManager.tsx`, `LedgerTransaction` model, `rbac.ts` permission `MANAGE_CREDIT_LIMITS` |
| Retail POS | `app/pos/page.tsx`, `components/pos/ThermalReceiptModal.tsx`, `components/pos/DailyClosingModal.tsx`, `components/OrderCuttingTerminal.tsx` |
| Doctor slip / prescription upload | `components/AiSlipParserModal.tsx`, `app/api/ai/slip-parser/route.ts` |
| MPO as mandatory intermediary | `components/dashboards/MpoTerminalDashboard.tsx`, `app/mr-portal/page.tsx`, `SALES_REP` wired through rbac/guards/dashboards |
| Payroll | Not found — likely not implemented; no action needed |

---

## 8. Tests

No real unit/integration test framework. `scripts/test-*.js`/`.py` are ad-hoc page-smoke scripts (names like `test-all-pages.js`, `test-distributor-map.js`) hitting the running dev server — not assertions against business rules (MOQ, FEFO, tenant isolation). **A real framework (Vitest recommended — fastest TS-native fit for this stack) needs introducing from scratch** for Phase 6.

---

## 9. README unsupported claims (to correct, not just reword)

- `README.md:9` — "41,302 verified DGDA pharmaceutical SKUs across 339 licensed manufacturers" — no real DGDA integration exists; this is static/demo seed data (`lib/data/pharmaCompanies.ts` + `mockDb`).
- `README.md:16-28` — per-manufacturer SKU counts presented as fact — same provenance issue.
- `README.md:93-96` — AI Slip Parser "98%+ confidence" — no ML library in `package.json`; almost certainly a simulated/heuristic score.
- `README.md:97-100` — "AI 30-Day Demand Forecaster" — backed only by stored `DemandForecast` fields, no real ML pipeline.
- General "production-grade"/"enterprise-grade" framing throughout conflicts directly with the base64-token auth hole (§2) and the lack of real tests (§8).

---

## 10. Hardcoded VAT

- `prisma/schema.prisma:241` — `Medicine.vatPercentage Decimal @default(2.40)`.
- `README.md:71` — "2.4% BD Pharma VAT" described as a platform-wide constant.
- `orders/checkout/validate/route.ts` applies no VAT at all today (only the flat 3% discount, §5) — actual VAT math location (`services/packagingEngine.ts`, not yet read) needs follow-up in Phase 3/4.

---

## 11. MOQ / alternative-sourcing engine — does not exist

**Confirmed: no real Smart MOQ or depot-fallback engine exists anywhere in the codebase.** `orders/checkout/validate/route.ts` (§5) is the entire current implementation: hardcoded per-manufacturer minimums, no depot-authorization check, no price/stock/delivery comparison, no landed-cost/margin calculation. `Depot.minOrderAmount` exists in the Prisma schema but is never read by any route. **This is essentially 100% new work** — spec §8 and §9 in full.

---

## 12. Dashboards

`components/dashboards/`: `PharmacyOwnerDashboard.tsx`, `DistributorDashboard.tsx`, `MpoTerminalDashboard.tsx` (to remove, §7), `PharmaCompanyDashboard.tsx`, `SuperAdminDashboard.tsx` — 5 dashboards for 5 roles (today's role set, not the spec's 4). Additional top-level surfaces: `app/dashboard/page.tsx` (shell/router), `app/pos/page.tsx` (out of scope), `app/mr-portal/page.tsx` (out of scope), `app/mobile/page.tsx` (large mobile-frame app, separate concern from this overhaul), `app/orders/page.tsx`, `app/cart/page.tsx`, `app/products/[medicineId]/page.tsx`, `app/ai-order/page.tsx`.

---

## Priority-ordered implementation plan

This follows the master spec's phase order (§23), adjusted for what the audit actually found:

### Phase 1 — Security & Auth (blocking everything else)
1. Replace the base64 token with a signed session (HMAC-signed opaque token or JWT with a server secret) in `lib/auth/guards.ts` / `app/api/auth/login/route.ts`.
2. Remove the "hydrated fallback" in `resolveUser` — a token must resolve to a real, existing user record or fail closed.
3. Remove client-controlled `pharmacyId`/`companyId`/`depotId` from every request body/query (starting with `orders/checkout/validate/route.ts:9`) — resolve all tenant IDs from the server-side session.
4. Reconcile the 3 role vocabularies into the spec's 4 (`SUPER_ADMIN`, `PHARMACY_OWNER`, `COMPANY_ADMIN`, `DEPOT_MANAGER`) across `types/domain.ts`, `lib/auth/rbac.ts`, and the Prisma `UserRole` enum.
5. Audit all 28 flagged API routes for trust-the-client patterns once the above lands.

### Phase 2 — Database & Registration
1. Add `Company` as a first-class Prisma model (profile, documents, admin membership).
2. Add `DepotCompanyAuthorization` join table; make `Depot.companyId` optional (independent depots) rather than required.
3. Make `Pharmacy.depotId` optional/remove the hardcoded default depot.
4. Move `creditLimit`/`currentBalance`/`isCreditBlocked`/`LedgerTransaction` out of the core schema path (isolate, don't delete data without confirming no dependents).
5. Build registration flows (Pharmacy/Company/Depot) with email OTP (reuse existing `lib/auth/otpStore.ts` — not yet read, verify reusability) and document upload/verification lifecycle (`DRAFT → ... → APPROVED/REJECTED/SUSPENDED`).
6. Write safe, additive Prisma migrations — no destructive drops against existing seed data.

### Phase 3 — Catalog, Offers & Inventory
1. Replace `Medicine.manufacturer: String` with a real `Company` relation.
2. Introduce `CompanyOffer`/`DepotOffer` (supplier-specific pricing) separate from the medicine master.
3. Fix `companies/route.ts`'s string-matched depot↔company association — replace with the real `DepotCompanyAuthorization` relation.
4. Introduce a Company-warehouse inventory location parallel to `Depot`-scoped `Batch`, so FEFO allocation is source-specific (Company vs. Depot) without cross-contamination.
5. Wire real DB-transaction-backed stock reservation using the existing `StockReservation` model (currently unused at runtime).

### Phase 4 — Smart Sourcing & Checkout (the core differentiator — currently ~0% built)
1. Build `MOQService` — configurable per-company MOQ (value/quantity/product-specific), replacing the 3 hardcoded magic numbers.
2. Build `SourcingService` — nearby authorized-depot fallback search (authorization, stock, price, delivery, ETA).
3. Build `PricingService`/landed-cost + margin calculation (Decimal-safe, MRP ceiling enforced).
4. Replace the flat 3% hardcoded discount with a real trade-offer/bonus engine.
5. Replace the hardcoded 2.4% VAT with a configurable tax-category/rate/effective-date mechanism.
6. Build parent/child `OrderGroup` + `Order` splitting by supplier.

### Phase 5 — Dashboards & Operations
1. Collapse 5 role dashboards to 4 (remove `MpoTerminalDashboard`, fold any still-needed MPO-only function elsewhere or drop).
2. Remove/relocate retail POS (`app/pos/page.tsx`), doctor-slip (`AiSlipParserModal`), and credit-ledger UI (`CreditLimitModal`, `LedgerManager`) out of the core navigation.
3. Build out Company portal (product/pricing/MOQ config, depot authorization) and Depot portal (pricing, stock, pick/pack) per spec §6/§7 — largely new UI since today's `PharmaCompanyDashboard`/`DistributorDashboard` don't expose MOQ/authorization config at all.
4. Super Admin verification queue (document review, approve/reject/suspend) — new, since no verification lifecycle exists today.

### Phase 6 — Testing & Documentation
1. Introduce Vitest for real unit tests (MOQ, FEFO, margin, tenant isolation) and keep/adapt the existing smoke scripts for integration-level checks.
2. Correct README's unverified claims (§9) to describe only what's actually implemented.
3. Produce the remaining `docs/*.md` deliverables listed in spec §22 as each phase lands (not all up front) so they stay accurate.

---

## Open items needing a follow-up read before Phase 2/3 work starts
- `services/packagingEngine.ts` (VAT/trade-bonus math location — not yet read in full).
- `lib/auth/otpStore.ts` (existing OTP mechanism — check reusability for registration flow).
- `lib/data/pharmaCompanies.ts` (static company seed data — check what's salvageable vs. demo-marked).

---

## Phase 1 completion report (2026-12-12)

### What changed, by file

**New files:**
- `lib/auth/password.ts` — scrypt-based password hashing/verification (Node's built-in `crypto`, no new native dependency). Per-password random salt, timing-safe comparison.
- `lib/auth/sessionStore.ts` — server-side session store. `createSession(userId)` mints a 32-byte random opaque token; only its SHA-256 hash is retained server-side, mapped to `{ userId, createdAt, expiresAt, lastSeenAt }`. `getSession`/`destroySession`/`destroyAllSessionsForUser` round out the store. 7-day TTL.
- `vitest.config.ts`, `tests/auth.test.ts` — new test framework + 34 auth/authorization tests (see below).

**Rewritten:**
- `lib/auth/guards.ts` — `resolveUser` now resolves the opaque token through `sessionStore.getSession`, then looks up the real user by `session.userId`. No fallback path fabricates a user from token contents — an unresolvable token is simply "not authenticated." Added `requireAuthenticatedUser`, `requireActiveBusiness`, and `resolvePharmacyScope`/`resolveCompanyScope`/`resolveDepotScope` (reject, don't silently substitute, a client-supplied tenant id that doesn't match the caller's own). Tightened `enforceTenantBoundary`: it previously skipped its check entirely whenever the *user* had no id of the relevant kind (e.g. a Company Admin with no `pharmacyId` could pass straight through a pharmacy-scoped check) — it now denies in that case instead of treating "no id" as "no restriction."
- `app/api/auth/login/route.ts` — now requires either a correct password (checked against `SEED_CREDENTIALS` via `verifyPassword`) or a valid OTP; removed the branch that fabricated a new account with a client-supplied `role` for any unrecognized identifier (this was the role-escalation hole — a request could self-assign `SUPER_ADMIN`); issues a real session via `createSession` instead of an unsigned base64 token.
- `app/api/auth/me/route.ts` — removed the "default to `SEED_USERS[0]`" fallback; returns 401 when there is no valid session instead of silently authenticating the caller as Pharmacy Owner #1.
- `app/api/auth/logout/route.ts` — now calls `destroySession` server-side in addition to clearing the cookie (previously the token remained valid forever even after "logout," since nothing was tracked server-side to invalidate).
- `lib/auth/rbac.ts` — added `CanonicalRole` (`SUPER_ADMIN` / `PHARMACY_OWNER` / `COMPANY_ADMIN` / `DEPOT_MANAGER`) and `toCanonicalRole()`, the single mapping every legacy role (`ADMIN`, `DISTRIBUTOR`, `PHARMA_COMPANY`, `RETAIL_PHARMACY`, `SALES_REP`) now reconciles through for authorization decisions. Added `SEED_CREDENTIALS` (demo password hashes, see below).
- `lib/auth/otpStore.ts` — the universal demo bypass codes (`123456` / `412736`) now only work when `NODE_ENV !== "production"`; previously they worked unconditionally, i.e. in production too.
- `prisma/schema.prisma` — `UserRole` enum changed from `{ADMIN, DEPOT_MANAGER, SALES_REP, PHARMACY_OWNER}` to the canonical `{SUPER_ADMIN, PHARMACY_OWNER, COMPANY_ADMIN, DEPOT_MANAGER}`; `User.role` default changed from `SALES_REP` to `PHARMACY_OWNER`. Safe to do directly: there is no `prisma/migrations` folder and no `DATABASE_URL` configured anywhere in this project — the schema has never been migrated against a live database, so there is no existing data this could destroy.

**Patched to stop trusting client-supplied `pharmacyId`/require authentication** (previously many of these had no auth check at all, or defaulted to `"pharm-01"` from the request body/query with no ownership check):
- `app/api/cart/route.ts` (GET), `app/api/cart/sync/route.ts` (POST)
- `app/api/orders/checkout/route.ts` (POST), `app/api/orders/checkout/validate/route.ts` (POST)
- `app/api/orders/route.ts` (GET), `app/api/orders/[id]/route.ts` (PATCH — previously had **no auth check at all**, so anyone could cancel or advance any order)
- `app/api/credit/route.ts` (GET), `app/api/credit/pay/route.ts` (POST)
- `app/api/pharmacy/inventory/route.ts` (GET), `app/api/pharmacy/inventory/adjust/route.ts` (POST)
- `app/api/invoices/route.ts` (GET), `app/api/invoices/[id]/route.ts` (GET), `app/api/invoices/[id]/pay/route.ts` (POST — previously **no auth check**)
- `app/api/ledger/route.ts` (GET — previously, calling it with **no query parameter at all returned every pharmacy's ledger entries to anyone**; now requires auth and scopes strictly to the caller's own pharmacy)
- `app/api/returns/route.ts` (GET, POST), `app/api/returns/[id]/review/route.ts` (PATCH — previously **no auth check**; now requires a company/depot-side role)
- `app/api/pharmacies/credit/route.ts` (tightened its existing default-fallback)

**Unrelated one-line fix made to unblock the production build:** `app/mobile/page.tsx` had a pre-existing TypeScript error (bottom-nav items missing an optional `badge` field used a few lines later) that already failed `npx tsc --noEmit` and `next build` before any Phase 1 change — added `badge: undefined` to the 5 nav item literals. Purely a type annotation; no behavior change.

**Not changed:** the `UserRole` TypeScript enum in `types/domain.ts` still has all 8 legacy values (dashboards/components key off them directly). Collapsing it to the canonical 4 is deferred to Phase 5 per the agreed roadmap — doing it now would mean editing every dashboard component in this "auth-only" phase and risks breaking UI that Phase 1 was asked to preserve. `toCanonicalRole()` is the reconciliation point in the meantime.

### Important behavior changes to be aware of

1. **There is no more silent default login.** Before, visiting the app with no session, or hitting most APIs with no `pharmacyId`, silently acted as "Pharmacy Owner #1" (`pharm-01`). Now every protected endpoint returns 401 without a real session. The existing `AuthModal` (`components/auth/AuthModal.tsx`) already calls the real login API (`loginWithPassword`/`loginWithOtp` in `hooks/useAuth.tsx`) — it was just logging in against an API that accepted any password. It still works, but now needs a real credential (see below). Note separately: `app/login/page.tsx` is a decorative page that was never wired to the real auth API at all (its submit handler just fakes a delay and navigates to `/dashboard`) — that was already true before this phase and is unrelated to this fix.
2. **Demo login credentials (local development only):** every seed account's password is `MedGo@2026` (phone numbers/emails are in `lib/auth/rbac.ts`'s `SEED_USERS`, e.g. `01711409821` / `greencare.pharm@gmail.com` for the default Pharmacy Owner). OTP login still works in development via the demo codes `123456`/`412736`.
3. **The previous `mgtok_<base64>` tokens are no longer valid.** Anyone with an old token/cookie will need to log in again.

### Test results

Added `tests/auth.test.ts` (Vitest) — **34/34 passing**:
- Password hashing round-trip, wrong password, malformed-hash safety.
- Session store: create/resolve, unknown token, destroyed token, expired token.
- `resolveUser`: no token, forged legacy base64 token (rejected), session pointing at a since-deleted user (rejected), valid session (role taken from the server record, never the token).
- Role escalation: cross-role `requireRole`/`requirePermission` denial, Super Admin bypass, every legacy role maps to exactly one canonical role.
- Tenant isolation: cross-pharmacy, cross-company, unauthorized depot, missing-id strictness, own-tenant allow, Super Admin bypass.
- Client-controlled tenant ID manipulation: `resolvePharmacyScope`/`resolveCompanyScope`/`resolveDepotScope` reject a foreign id instead of substituting it.
- Login route: unknown identifier rejected, wrong password rejected, correct password issues an opaque (non-`mgtok_`) session cookie, client-supplied `role` for an unrecognized identifier no longer escalates.
- `/api/auth/me`: 401 with no session, correct user with a valid one.
- Checkout authentication: validate endpoint rejects with no session and rejects a foreign `pharmacyId` (403).

Also manually smoke-tested against a running dev server (not just unit tests): real login issuing a 64-char opaque token, `/api/auth/me` round-trip, a cross-pharmacy checkout attempt returning 403, and a forged legacy `mgtok_` token being rejected with 401.

**`npx tsc --noEmit`:** clean except 3 pre-existing, unrelated errors in `components/map/GoogleDistributorMap.tsx` (Google Maps loader library API mismatch — present before this phase, not touched).

**`npx prisma validate` / `npx prisma generate`:** both pass (validation required a placeholder `DATABASE_URL` env var since none is configured anywhere in the project — confirmed no `prisma/migrations` directory exists either, so this project has never had a live database).

**`npx next lint`:** cannot run — ESLint is not installed in this project (pre-existing gap, not part of this phase's scope).

**`npx next build`:** fails — blocked by the pre-existing `GoogleDistributorMap.tsx` type errors noted above (unrelated to auth, not touched in this phase). `tsc --noEmit` confirms this phase's own changes introduce zero new type errors.

### ⚠️ Needs your input before any commit (requirement 13)

This working directory's git repository root is **`C:/Projects`**, not `MedSupplyBD` — it's a large multi-project folder containing many unrelated student assignments. Running `git status` scoped to this folder reports the entire `MedSupplyBD` directory as **untracked** (`?? ./`), and there is no `.git` folder inside `MedSupplyBD` itself. This doesn't match the "on `feature/medgo-b2b-upgrade`, recent MedGo commits" picture from earlier — that branch/history belongs to the outer `C:/Projects` repo, and it's unclear whether/how `MedSupplyBD` was ever actually committed there. I have **not** committed, staged, or pushed anything, and I'd want your direction before doing so, since requirement 13 ("keep changes exclusively on `feature/medgo-b2b-upgrade`, never touch main/backup, no push without permission") can't be safely honored until this is sorted out. All Phase 1 files above are sitting as plain working-tree changes/new files right now.

### Explicitly not done in Phase 1 (by design, deferred to later phases per the roadmap above)
- Full `UserRole` enum consolidation across dashboards/components (Phase 5).
- Real persisted `User`/document verification lifecycle beyond the `requireActiveBusiness` hook (Phase 2).
- MOQ/sourcing engine, Company entity, depot authorization (Phases 3-4) — untouched, as agreed.
- ESLint setup (pre-existing gap, not requested).

---

## Directory reconciliation (2026-12-12)

The "requirement 13" note above is resolved. The actual canonical GitHub repository for this project is **this directory** (`C:/Projects/New folder/new/MedGo`, remote `https://github.com/limon4reza000/MedGo.git`, branch `feature/medgo-b2b-upgrade`). A separate, untracked working copy at `C:/Projects/New folder/new/MedSupplyBD` had accumulated this Phase 0 audit and the Phase 1 security implementation above without ever being committed here. A full read-only file-by-file reconciliation was performed and approved, then executed as follows (full backup taken first at `C:/Projects/New folder/new/MedGo-reconciliation-safety-20261212`, excluding only `node_modules`/`.next`):

- **Restored from this repo's own git history** (`HEAD` = `b87c02b`), recovering files that existed in the last commit but had been deleted from the working tree since: `.env.example`, `MedGo Final Project Report.docx`, `MedGo_Project_Documentation.pdf`, `docs/MEDGO_PROJECT_DOCUMENTATION.md`, `docs/medgo_project_documentation.{pdf,tex}`, `assets/bike logo.PNG`, `public/bike-logo.png`, `public/logo_old_icon.png`, `marketing-assets/*`, `scripts/generate_full_latex.py`, and 17 `public/brands/*` logos.
- **Transferred from `MedSupplyBD`**: the full Phase 1 security implementation (`lib/auth/{guards,rbac,otpStore,password,sessionStore}.ts`, the 19 patched API routes listed above, `tests/auth.test.ts`, `vitest.config.ts`, this document) plus the Phase 1 `prisma/schema.prisma` enum change (applied as a targeted 2-line patch, not a file copy — confirmed byte-identical to MedSupplyBD's schema afterward).
- **`package.json`**: added only `"test": "vitest run"` and the `vitest` devDependency; ran `npm install` to regenerate `package-lock.json`. Deliberately did **not** reintroduce `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, or `@googlemaps/js-api-loader` — these were already cleanly removed from this repo's working tree (zero remaining references anywhere in the codebase) before this reconciliation, and that removal was preserved.
- **Explicitly excluded, left as this repo already had them** (not restored, not overwritten): `components/map/GoogleDistributorMap.tsx`, `components/map/SmartMap.tsx`, `app/admin/delivery-routes/page.tsx`, `app/api/pharmacies/nearby/route.ts`, `components/dashboard/SalesDetailsChart.tsx`. These look like a deliberate, already-cleaned-up removal from whatever session worked directly in this repo, not an accidental loss.
- **~140 other files that differ** between this repo and `MedSupplyBD` (most of `app/`, `components/`, `lib/mockDb.ts`, `lib/context/AppContext.tsx`, `tailwind.config.js`, `app/globals.css`) were **left untouched** — no bulk replacement was performed. This repo's existing versions remain authoritative; reconciling them is deferred to the relevant future implementation phase, file by file.
- One Phase 1 item was **not** transferred because its target file falls in the untouched ~140: a one-line type-annotation fix to `app/mobile/page.tsx` (adding `badge: undefined` to 5 nav item literals, to unblock `next build`) was applied in `MedSupplyBD` but is not present here. If this repo's `app/mobile/page.tsx` has the same pre-existing type error, it will need the same (or an equivalent) fix independently.

### Future requirement flagged during reconciliation: Nearby Depot Locator

The map-based nearby-depot/sourcing components removed from this repo (`GoogleDistributorMap.tsx`, `SmartMap.tsx`) were not restored (see above). This leaves a gap relative to the master spec's §8.3 "Alternative Nearby Depot Discovery" requirement — a real Nearby Depot Locator / map-based sourcing feature (showing authorized depots carrying a requested medicine, with distance, stock, price, and delivery ETA) still needs to be properly implemented from scratch as part of the Phase 3/4 Smart Sourcing work, rather than resurrecting the removed components as-is.

---

## Phase 2 completion report (2026-12-12)

Scope: database architecture, business registration (Pharmacy / Pharmaceutical Company / Depot), email OTP verification, business document management, Super Admin verification queue, and company-depot authorization. No Phase 3+ work (catalog/MOQ/sourcing/payments) was started.

### Database

`prisma/schema.prisma` gained, additively (no existing field removed, no table dropped):

- **New enums**: `BusinessStatus`, `DocumentStatus`, `AuthorizationStatus`, `DocumentType`, `OtpPurpose`, `VerificationAction`.
- **New models**: `Company` (first-class entity — replaces the string-only `Medicine.manufacturer` lookup path for registration purposes; catalog wiring is Phase 3), `BusinessDocument` (exactly one of `pharmacyId`/`companyId`/`depotId` set per row, enforced in the repository layer, never inferred from name matching), `BusinessVerification` (append-only per-business audit trail, separate from the generic `AuditLog`), `CompanyDepotAuthorization` (the *only* valid company↔depot link — explicit FK join, unique on `[companyId, depotId]`, never fuzzy name matching), `OTPVerification` (persisted, HMAC-hashed codes).
- **Changed models**: `User` gained optional `pharmacyId`/`companyId`/`depotManagedId`/`isEmailVerified`. `Pharmacy.depotId` changed from required to optional (removes the Phase 0-audit-flagged hardcoded single-depot assumption); `Pharmacy` gained `status`, `upazila`, `postalCode`, `logoUrl`. `Depot` gained `status`, `contactEmail`, `managerFullName`, `district`, `upazila`.
- No `prisma/migrations` directory exists and no `DATABASE_URL` was ever configured in this project (confirmed again this phase) — `npx prisma validate`/`generate` both pass against a placeholder URL, but **no migration was run against any real database**, per your explicit instruction. The first `prisma migrate dev` against a real dev database will generate the initial migration from this schema.

### Persistence — repository/adapter architecture

New `lib/db/` layer: `repositories/types.ts` defines the storage-agnostic contracts (`PharmacyRepository`, `CompanyRepository`, `DepotRepository`, `BusinessDocumentRepository`, `BusinessVerificationRepository`, `CompanyDepotAuthorizationRepository`, `OtpRepository`, `UserRepository`). Two implementations exist behind the identical interface:

- `lib/db/adapters/memory/` — **development/test only**. Map-backed, survives hot-reload via the same `globalThis` pattern Phase 1's `sessionStore`/`otpStore` already use, but **all data is lost on a full process restart**. Only ever stores metadata (status, document numbers, timestamps) — uploaded file bytes always go through `lib/storage/documentStorage.ts` to disk, never into this store. Logs a one-time console warning when selected.
- `lib/db/adapters/prisma/` — real persistence via `PrismaClient`, implementing the same interface. Not yet exercised against a live database.
- `lib/db/getRepositories.ts` — selection point: `DATABASE_URL` set → Prisma adapter; unset + non-production → memory adapter (dev/test); unset + `NODE_ENV=production` → throws `PersistenceNotConfiguredError`. `lib/db/withRepositories.ts` wraps every route handler so that error becomes a clean `503` instead of a silent fallback to non-durable storage in production.

### Auth integration

Phase 1's `resolveUser`/`requireRole`/etc. (`lib/auth/guards.ts`) were **not modified** — they still resolve identity only against `SEED_USERS`. A new, additive `lib/auth/asyncGuards.ts` (`resolveUserAsync`/`requireAuthenticatedUserAsync`) checks `SEED_USERS` first, then falls back to the repository layer for accounts created through Phase 2 registration — so newly registered businesses can authenticate without touching any existing Phase 1 route, test, or call site. `app/api/auth/login/route.ts` gained one additive branch (`tryRegisteredBusinessLogin`) that only runs when the identifier doesn't match any seed account; the seed login path is byte-for-byte unchanged above it.

### Email OTP

`lib/auth/emailOtpStore.ts` — 6-digit codes, HMAC-SHA256 hashed before storage (never plaintext at rest or in logs), 5-minute expiry, 5 failed attempts → 15-minute lockout, 60-second resend cooldown, single-use (`consumeVerifiedOtp` is called only by the registration routes themselves — never a client-supplied "isEmailVerified" flag). Development-only bypass code (`123456`) is gated to `NODE_ENV !== "production"`, matching the existing `otpStore.ts` pattern. `lib/email/provider.ts` is a clean abstraction: logs to console in development, and **refuses to run in production** unless a real SMTP provider is configured — it never pretends an email was delivered.

### Business documents

`lib/storage/documentStorage.ts` — local filesystem, outside `public/`, addressed only by an opaque `storageKey`. Real file content is validated by **magic-byte sniffing** (not the client's claimed `Content-Type`), 5MB cap, PDF/JPG/PNG/WebP only. The only route that ever serves bytes is the authenticated, ownership-checked `GET /api/business-documents/:id/file`.

### API endpoints added

`POST /api/auth/email-otp/{send,verify}`; `POST /api/{pharmacies,companies,depots}/register`; `GET/PATCH /api/{pharmacies,companies,depots}/profile`; `GET /api/{pharmacies,companies}/verification`; `POST /api/business-documents/upload`, `GET /api/business-documents`, `DELETE /api/business-documents/:id`, `GET /api/business-documents/:id/file`; `GET /api/admin/registrations`, `GET/POST /api/admin/registrations/:entityType/:id[/approve|reject|request-documents]`, `POST /api/admin/businesses/:entityType/:id/suspend`; `POST /api/companies/:companyId/depots/:depotId/authorize`, `GET /api/companies/:companyId/depots`, `POST /api/admin/depot-authorizations/:id/{approve,revoke}`. Every endpoint resolves tenant identity from the session only, never from a client-supplied id.

### Frontend

New dedicated registration flows at `/register/pharmacy`, `/register/company`, `/register/depot` (email OTP → form → document upload → pending-status card), and a Super Admin queue at `/admin/verification` (list, document viewing, approve/reject-with-reason/request-documents/suspend). The pre-existing 8-role wizard at `/register` (which includes out-of-scope MPO/Retail-Pharmacy self-registration) was left in place — untouched per the "don't redesign the app" constraint — with a banner pointing to the three new B2B-only flows; fully retiring it is deferred to the Phase 5 role-vocabulary consolidation already on the roadmap.

### Tests

63/63 passing (`npx vitest run`): the 34 pre-existing Phase 1 tests plus 29 new — `tests/adapters.test.ts` (repository conformance, production fail-closed behavior), `tests/registration.test.ts` (valid/invalid/duplicate registration across all three entity types), `tests/emailOtp.test.ts` (valid/invalid/expired/replay/lockout/cooldown), `tests/documents.test.ts` (valid upload, wrong real file type, oversized, cross-tenant access denial), `tests/adminVerification.test.ts` (approve/reject/suspend, self-approval denial, audit history, non-admin denial).

### Build & validation results

`npx tsc --noEmit`: clean. `npx prisma validate` / `npx prisma generate`: pass. `npx next build`: succeeds (all new routes compile; pre-existing routes unaffected). `npx next lint`: still unavailable (ESLint not installed — pre-existing gap, unchanged this phase).

### Explicitly not done (deferred, by design)

Catalog/`Company`-as-manufacturer wiring, MOQ/sourcing engine, order splitting, payment integration (Phase 3/4). Full legacy 8-role UI consolidation and retiring the old `/register` wizard (Phase 5). Actual Prisma persistence has not been exercised against a live database — no migration was run, per instruction; `DATABASE_URL` and `EMAIL_PROVIDER`/SMTP credentials remain to be supplied before any production deployment.
