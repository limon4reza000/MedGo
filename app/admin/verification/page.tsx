"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, CheckCircle2, XCircle, PauseCircle, FileText, AlertCircle } from "lucide-react";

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

export default function AdminVerificationPage() {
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
          <h1 className="text-lg font-black text-slate-900">Business Verification Queue</h1>
          <p className="text-xs text-slate-500">Super Admin — review and decide pharmacy, company, and depot registrations.</p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {summary && (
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
      </div>
    </div>
  );
}
