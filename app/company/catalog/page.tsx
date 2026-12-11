"use client";

import React, { useEffect, useState } from "react";
import { Factory, PlusCircle, History, Send, CheckCircle2, XCircle, Clock, FileEdit } from "lucide-react";

interface Product {
  id: string;
  code: string;
  brandName: string;
  genericName: string;
  dosageForm: string;
  strength: string;
  approvalStatus: "DRAFT" | "PENDING_APPROVAL" | "PUBLISHED" | "REJECTED";
  currentRevisionId: string | null;
}

const STATUS_STYLE: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-600",
  PENDING_APPROVAL: "bg-amber-100 text-amber-700",
  PUBLISHED: "bg-emerald-100 text-emerald-700",
  REJECTED: "bg-rose-100 text-rose-700",
};

const emptyForm = {
  brandName: "",
  genericName: "",
  dosageForm: "TABLET",
  strength: "",
  description: "",
  piecesPerStrip: 10,
  stripsPerBox: 10,
};

export default function CompanyCatalogPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [history, setHistory] = useState<{ audits: any[]; revisions: any[] } | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/companies/me/products");
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to load products.");
      setProducts(data.products);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitForm = async () => {
    setError(null);
    try {
      const url = editingId ? `/api/companies/me/products/${editingId}` : "/api/companies/me/products";
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to save product.");
      setForm(emptyForm);
      setEditingId(null);
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const startEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      brandName: p.brandName,
      genericName: p.genericName,
      dosageForm: p.dosageForm,
      strength: p.strength,
      description: "",
      piecesPerStrip: (p as any).piecesPerStrip || 10,
      stripsPerBox: (p as any).stripsPerBox || 10,
    });
  };

  const submitForApproval = async (id: string) => {
    setError(null);
    const res = await fetch(`/api/companies/me/products/${id}/submit`, { method: "POST" });
    const data = await res.json();
    if (!res.ok || !data.success) {
      setError(data.error || "Failed to submit product.");
      return;
    }
    await load();
  };

  const viewHistory = async (id: string) => {
    setHistoryFor(id);
    const res = await fetch(`/api/companies/me/products/${id}/history`);
    const data = await res.json();
    if (res.ok && data.success) setHistory({ audits: data.audits, revisions: data.revisions });
  };

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-[#16A765] text-white flex items-center justify-center">
          <Factory className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Product Catalog Management</h1>
          <p className="text-sm text-slate-500">Create, edit, and submit products for Super Admin approval.</p>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-3">{error}</div>}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <PlusCircle className="w-4 h-4" /> {editingId ? "Edit product (saves as a new/updated revision)" : "Create new product"}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Brand name" value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} />
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Generic name" value={form.genericName} onChange={(e) => setForm({ ...form, genericName: e.target.value })} />
          <select className="border rounded-lg px-3 py-2 text-sm" value={form.dosageForm} onChange={(e) => setForm({ ...form, dosageForm: e.target.value })}>
            {["TABLET", "CAPSULE", "SYRUP", "INJECTION", "CREAM_OINTMENT", "EYE_DROPS", "INHALER", "INFUSION"].map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Strength (e.g. 500mg)" value={form.strength} onChange={(e) => setForm({ ...form, strength: e.target.value })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Pieces per strip" value={form.piecesPerStrip} onChange={(e) => setForm({ ...form, piecesPerStrip: Number(e.target.value) })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Strips per box" value={form.stripsPerBox} onChange={(e) => setForm({ ...form, stripsPerBox: Number(e.target.value) })} />
        </div>
        <div className="flex gap-2">
          <button onClick={submitForm} className="px-4 py-2 rounded-lg bg-[#16A765] text-white text-sm font-semibold hover:bg-[#087F4D]">
            {editingId ? "Save Edit" : "Create Draft"}
          </button>
          {editingId && (
            <button onClick={() => { setEditingId(null); setForm(emptyForm); }} className="px-4 py-2 rounded-lg border text-sm">
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-left">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Brand</th>
              <th className="px-4 py-3">Generic</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td className="px-4 py-6 text-slate-400" colSpan={5}>Loading…</td></tr>
            ) : products.length === 0 ? (
              <tr><td className="px-4 py-6 text-slate-400" colSpan={5}>No products yet.</td></tr>
            ) : (
              products.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-mono text-xs">{p.code}</td>
                  <td className="px-4 py-3">{p.brandName}</td>
                  <td className="px-4 py-3">{p.genericName}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLE[p.approvalStatus]}`}>{p.approvalStatus}</span>
                  </td>
                  <td className="px-4 py-3 flex gap-2">
                    <button onClick={() => startEdit(p)} className="text-slate-600 hover:text-slate-900" title="Edit">
                      <FileEdit className="w-4 h-4" />
                    </button>
                    {p.currentRevisionId && (
                      <button onClick={() => submitForApproval(p.id)} className="text-amber-600 hover:text-amber-800" title="Submit for approval">
                        <Send className="w-4 h-4" />
                      </button>
                    )}
                    <button onClick={() => viewHistory(p.id)} className="text-slate-500 hover:text-slate-800" title="History">
                      <History className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {historyFor && history && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Revision & audit history</h2>
            <button onClick={() => { setHistoryFor(null); setHistory(null); }} className="text-xs text-slate-400">Close</button>
          </div>
          <ul className="space-y-2 text-xs">
            {history.audits.map((a: any) => (
              <li key={a.id} className="flex items-center gap-2 text-slate-600">
                {a.action === "APPROVED" && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                {a.action === "REJECTED" && <XCircle className="w-3.5 h-3.5 text-rose-600" />}
                {["CREATED", "EDITED", "SUBMITTED"].includes(a.action) && <Clock className="w-3.5 h-3.5 text-slate-400" />}
                <span className="font-semibold">{a.action}</span>
                <span>by {a.performedById}</span>
                {a.reason && <span className="text-slate-400">— {a.reason}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
