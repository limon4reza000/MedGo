"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, CheckCircle2, XCircle, PauseCircle, FileText, AlertCircle, PackageSearch, Boxes, ShoppingCart, History } from "lucide-react";

type EntityType = "pharmacy" | "company" | "depot";

interface RegistrationRow {
  entityType: EntityType;
  id: string;
  name: string;
  status: string;
  createdAt: string;
}

interface DetailData {
  entityType: EntityType;
  business: any;
  documents: any[];
  history: any[];
}

function B2BOrdersTab() {
  const [parents, setParents] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[] | null>(null);
  const [logsFor, setLogsFor] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/b2b/orders").then((r) => r.json()).then((d) => d.success && setParents(d.parents));
  }, []);

  const viewLogs = async (parentOrderId: string) => {
    setLogsFor(parentOrderId);
    const res = await fetch(`/api/admin/b2b/sourcing-logs/${parentOrderId}`);
    const data = await res.json();
    if (res.ok && data.success) setLogs(data.logs);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold text-slate-700"><ShoppingCart className="w-4 h-4" /> Global parent/suborder monitoring</div>
      {parents.length === 0 ? (
        <div className="text-xs text-slate-500">No B2B orders yet.</div>
      ) : (
        parents.map((p) => (
          <div key={p.id} className="border border-slate-200 rounded-xl p-3 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold">{p.orderNumber} — {p.status} — {p.grandTotal} BDT</span>
              <button onClick={() => viewLogs(p.id)} className="flex items-center gap-1 text-indigo-700"><History className="w-3.5 h-3.5" /> Sourcing logs</button>
            </div>
            {p.suborders.map((s: any) => (
              <div key={s.id} className="text-slate-500 pl-3">• {s.orderNumber} ({s.supplierType}) — {s.status} — {s.netPayableAmount} BDT</div>
            ))}
            {logsFor === p.id && logs && (
              <div className="pl-3 pt-1 border-t border-slate-100 mt-1 space-y-1">
                {logs.map((l: any) => (
                  <div key={l.id} className="text-slate-400">↳ {l.medicineId}: {l.selectedSourceType} ({l.selectedSourceId}) — {l.reason}</div>
                ))}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

function ProductApprovalTab() {
  const [pending, setPending] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reasonById, setReasonById] = useState<Record<string, string>>({});

  const load = async () => {
    const res = await fetch("/api/admin/products/pending");
    const data = await res.json();
    if (res.ok && data.success) setPending(data.pending);
  };

  useEffect(() => {
    load();
  }, []);

  const decide = async (medicineId: string, decision: "approve" | "reject") => {
    setError(null);
    try {
      const res = await fetch(`/api/admin/products/${medicineId}/${decision}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: decision === "reject" ? JSON.stringify({ reason: reasonById[medicineId] || "" }) : undefined,
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Decision failed.");
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-3">
      {error && <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">{error}</div>}
      {pending.length === 0 ? (
        <div className="text-xs text-slate-500">No products pending approval.</div>
      ) : (
        pending.map(({ product, revision }) => (
          <div key={revision.id} className="border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="text-sm font-bold text-slate-900">{revision.brandName} ({product.code})</div>
            <div className="text-xs text-slate-500">{revision.genericName} · {revision.dosageForm} · {revision.strength} · Company {product.companyId}</div>
            <input
              className="w-full border rounded-lg px-3 py-2 text-xs"
              placeholder="Rejection reason (required if rejecting)"
              value={reasonById[product.id] || ""}
              onChange={(e) => setReasonById({ ...reasonById, [product.id]: e.target.value })}
            />
            <div className="flex gap-2">
              <button onClick={() => decide(product.id, "approve")} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" /> Approve
              </button>
              <button onClick={() => decide(product.id, "reject")} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">
                <XCircle className="w-4 h-4" /> Reject
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function DepotAuthorizationsTab() {
  const [companyId, setCompanyId] = useState("");
  const [depotId, setDepotId] = useState("");
  const [authorizations, setAuthorizations] = useState<any[]>([]);
  const [warehouseStock, setWarehouseStock] = useState<any[]>([]);
  const [depotInventory, setDepotInventory] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadAuthorizations = async () => {
    if (!companyId) return;
    const res = await fetch(`/api/companies/${companyId}/depot-authorizations`);
    const data = await res.json();
    if (res.ok && data.success) setAuthorizations(data.authorizations);
  };

  const loadOversight = async () => {
    const [stockRes, invRes] = await Promise.all([
      fetch(`/api/admin/warehouse-stock${companyId ? `?companyId=${companyId}` : ""}`),
      fetch(`/api/admin/depot-inventory${depotId ? `?depotId=${depotId}` : ""}`),
    ]);
    const stockData = await stockRes.json();
    if (stockRes.ok && stockData.success) setWarehouseStock(stockData.stock);
    const invData = await invRes.json();
    if (invRes.ok && invData.success) setDepotInventory(invData.batches);
  };

  const decide = async (id: string, action: "approve" | "reject" | "suspend" | "revoke") => {
    setError(null);
    try {
      const res = await fetch(`/api/admin/depot-authorizations/${id}/${action}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Action failed.");
      await loadAuthorizations();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {error && <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">{error}</div>}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-3">
        <div className="flex gap-2">
          <input className="border rounded-lg px-3 py-2 text-xs flex-1" placeholder="Company ID" value={companyId} onChange={(e) => setCompanyId(e.target.value)} />
          <button onClick={loadAuthorizations} className="px-3 py-2 rounded-lg border text-xs font-bold">Load Authorizations</button>
        </div>
        {authorizations.map((a) => (
          <div key={a.id} className="flex items-center justify-between border rounded-xl p-3 text-xs">
            <span>Depot {a.depotId} — <span className="font-bold">{a.status}</span></span>
            <div className="flex gap-1.5">
              <button onClick={() => decide(a.id, "approve")} className="px-2 py-1 rounded bg-emerald-600 text-white">Approve</button>
              <button onClick={() => decide(a.id, "reject")} className="px-2 py-1 rounded bg-rose-600 text-white">Reject</button>
              <button onClick={() => decide(a.id, "suspend")} className="px-2 py-1 rounded bg-amber-500 text-white">Suspend</button>
              <button onClick={() => decide(a.id, "revoke")} className="px-2 py-1 rounded bg-slate-700 text-white">Revoke</button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700"><Boxes className="w-4 h-4" /> Cross-company / cross-depot inventory oversight</div>
        <div className="flex gap-2">
          <input className="border rounded-lg px-3 py-2 text-xs flex-1" placeholder="Depot ID (optional filter)" value={depotId} onChange={(e) => setDepotId(e.target.value)} />
          <button onClick={loadOversight} className="px-3 py-2 rounded-lg border text-xs font-bold">Load</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <div className="font-bold text-slate-600 mb-1">Warehouse stock {companyId ? `(company ${companyId})` : "(all companies)"}</div>
            {warehouseStock.map((s) => <div key={s.id} className="text-slate-500">{s.batchNumber} — {s.availableUnits} available</div>)}
          </div>
          <div>
            <div className="font-bold text-slate-600 mb-1">Depot inventory {depotId ? `(depot ${depotId})` : "(all depots)"}</div>
            {depotInventory.map((b) => <div key={b.id} className="text-slate-500">{b.batchNumber} — {b.availableLooseUnits} available</div>)}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminVerificationPage() {
  const [tab, setTab] = useState<"verification" | "products" | "authorizations" | "b2bOrders">("verification");
  const [summary, setSummary] = useState<any>(null);
  const [registrations, setRegistrations] = useState<RegistrationRow[]>([]);
  const [selected, setSelected] = useState<DetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionReason, setActionReason] = useState("");

  const loadList = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/registrations");
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to load registrations.");
      setSummary(data.summary);
      setRegistrations(data.registrations);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  const openDetail = async (row: RegistrationRow) => {
    setError(null);
    const res = await fetch(`/api/admin/registrations/${row.entityType}/${row.id}`);
    const data = await res.json();
    if (!res.ok || !data.success) {
      setError(data.error || "Failed to load registration.");
      return;
    }
    setSelected({ entityType: row.entityType, business: data.business, documents: data.documents, history: data.history });
    setActionReason("");
  };

  const runAction = async (action: "approve" | "reject" | "request-documents" | "suspend") => {
    if (!selected) return;
    setError(null);
    const base =
      action === "suspend"
        ? `/api/admin/businesses/${selected.entityType}/${selected.business.id}/suspend`
        : `/api/admin/registrations/${selected.entityType}/${selected.business.id}/${action}`;

    const res = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: actionReason }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      setError(data.error || "Action failed.");
      return;
    }
    await loadList();
    setSelected(null);
  };

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-[#4F46E5] text-white flex items-center justify-center">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-lg font-black text-slate-900">Business & Product Verification</h1>
          <p className="text-xs text-slate-500">Super Admin — review registrations, product approvals, and depot authorizations.</p>
        </div>
      </div>

      <div className="flex gap-2">
        {([
          ["verification", "Business Verification", ShieldCheck],
          ["products", "Product Approval", PackageSearch],
          ["authorizations", "Depot Authorizations", Boxes],
          ["b2bOrders", "B2B Orders", ShoppingCart],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold ${tab === key ? "bg-[#4F46E5] text-white" : "bg-white border border-slate-200 text-slate-600"}`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === "products" && <ProductApprovalTab />}
      {tab === "authorizations" && <DepotAuthorizationsTab />}
      {tab === "b2bOrders" && <B2BOrdersTab />}

      {tab !== "verification" ? null : error && (
        <div className="flex items-center gap-2 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {tab === "verification" && summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ["Pharmacies", summary.totalPharmacies],
            ["Companies", summary.totalCompanies],
            ["Depots", summary.totalDepots],
            ["Pending Review", summary.pending],
          ].map(([label, value]) => (
            <div key={label as string} className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
              <div className="text-2xl font-black text-slate-900">{value as number}</div>
              <div className="text-[11px] font-bold text-slate-500">{label}</div>
            </div>
          ))}
        </div>
      )}

      {tab === "verification" && <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 text-xs font-bold text-slate-700">Registrations</div>
          <div className="divide-y divide-slate-100 max-h-[32rem] overflow-y-auto">
            {loading && <div className="p-4 text-xs text-slate-500">Loading...</div>}
            {!loading && registrations.length === 0 && <div className="p-4 text-xs text-slate-500">No registrations yet.</div>}
            {registrations.map((row) => (
              <button
                key={`${row.entityType}-${row.id}`}
                onClick={() => openDetail(row)}
                className="w-full p-3.5 text-left hover:bg-slate-50 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{row.name}</div>
                  <div className="text-[11px] text-slate-500 uppercase tracking-wide">{row.entityType}</div>
                </div>
                <span className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded shrink-0">{row.status}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5">
          {!selected ? (
            <div className="text-xs text-slate-500">Select a registration to review its details and documents.</div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="text-sm font-black text-slate-900">
                  {selected.business.tradeName || selected.business.name} ({selected.business.code})
                </div>
                <div className="text-[11px] font-mono font-bold text-indigo-700">{selected.business.status}</div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-700 mb-1.5">Submitted Documents</div>
                <div className="space-y-1.5">
                  {selected.documents.length === 0 && <div className="text-[11px] text-slate-500">No documents uploaded yet.</div>}
                  {selected.documents.map((doc) => (
                    <a
                      key={doc.id}
                      href={`/api/business-documents/${doc.id}/file`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 text-[11px] font-bold text-slate-700 hover:text-[#4F46E5] p-2 rounded-lg border border-slate-200"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#4F46E5]" />
                      <span>{doc.type}</span>
                      <span className="text-slate-400">— {doc.originalFileName}</span>
                      <span className="ml-auto text-slate-400">{doc.status}</span>
                    </a>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-700 mb-1.5">History</div>
                <div className="space-y-1">
                  {selected.history.map((h) => (
                    <div key={h.id} className="text-[11px] text-slate-500">
                      <span className="font-bold text-slate-700">{h.action}</span> {h.reason ? `— ${h.reason}` : ""}
                    </div>
                  ))}
                </div>
              </div>

              <textarea
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs"
                placeholder="Reason (required for reject / request documents / suspend)"
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
              />

              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => runAction("approve")} className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" /> Approve
                </button>
                <button onClick={() => runAction("reject")} className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">
                  <XCircle className="w-4 h-4" /> Reject
                </button>
                <button onClick={() => runAction("request-documents")} className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold">
                  <FileText className="w-4 h-4" /> Request Docs
                </button>
                <button onClick={() => runAction("suspend")} className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold">
                  <PauseCircle className="w-4 h-4" /> Suspend
                </button>
              </div>
            </div>
          )}
        </div>
      </div>}
    </div>
  );
}
