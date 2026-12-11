"use client";

import React, { useEffect, useState } from "react";
import { DollarSign, PlusCircle, Building2, Warehouse } from "lucide-react";

interface Price {
  id: string;
  medicineId: string;
  channel: "COMPANY_DIRECT" | "DEPOT";
  depotId: string | null;
  pricePerPack: number;
  packSize: number;
  unitsPerPack: number;
  currency: string;
  moqPacks: number;
  isActive: boolean;
}

export default function CompanyPricingPage() {
  const [prices, setPrices] = useState<Price[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    medicineId: "",
    channel: "COMPANY_DIRECT" as "COMPANY_DIRECT" | "DEPOT",
    depotId: "",
    pricePerPack: 0,
    packSize: 1,
    unitsPerPack: 1,
    moqPacks: 1,
  });

  const load = async () => {
    const res = await fetch("/api/companies/me/prices");
    const data = await res.json();
    if (res.ok && data.success) setPrices(data.prices);
  };

  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    setError(null);
    try {
      const res = await fetch("/api/companies/me/prices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, depotId: form.channel === "DEPOT" ? form.depotId : undefined }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to create price.");
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const deactivate = async (id: string) => {
    const res = await fetch(`/api/companies/me/prices/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deactivate: true }),
    });
    const data = await res.json();
    if (res.ok && data.success) await load();
  };

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-[#16A765] text-white flex items-center justify-center">
          <DollarSign className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Wholesale Pricing</h1>
          <p className="text-sm text-slate-500">Manage COMPANY_DIRECT and per-depot DEPOT-channel prices. A depot price requires an APPROVED authorization with that depot.</p>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-3">{error}</div>}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <PlusCircle className="w-4 h-4" /> New price
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Medicine ID" value={form.medicineId} onChange={(e) => setForm({ ...form, medicineId: e.target.value })} />
          <select className="border rounded-lg px-3 py-2 text-sm" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as any })}>
            <option value="COMPANY_DIRECT">COMPANY_DIRECT</option>
            <option value="DEPOT">DEPOT</option>
          </select>
          {form.channel === "DEPOT" && (
            <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Depot ID" value={form.depotId} onChange={(e) => setForm({ ...form, depotId: e.target.value })} />
          )}
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Price per pack (BDT)" value={form.pricePerPack} onChange={(e) => setForm({ ...form, pricePerPack: Number(e.target.value) })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Pack size" value={form.packSize} onChange={(e) => setForm({ ...form, packSize: Number(e.target.value) })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Units per pack" value={form.unitsPerPack} onChange={(e) => setForm({ ...form, unitsPerPack: Number(e.target.value) })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="MOQ (packs)" value={form.moqPacks} onChange={(e) => setForm({ ...form, moqPacks: Number(e.target.value) })} />
        </div>
        <button onClick={create} className="px-4 py-2 rounded-lg bg-[#16A765] text-white text-sm font-semibold hover:bg-[#087F4D]">Create price</button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-left">
            <tr>
              <th className="px-4 py-3">Medicine</th>
              <th className="px-4 py-3">Channel</th>
              <th className="px-4 py-3">Price/Pack</th>
              <th className="px-4 py-3">MOQ</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {prices.length === 0 ? (
              <tr><td className="px-4 py-6 text-slate-400" colSpan={6}>No prices yet.</td></tr>
            ) : (
              prices.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-mono text-xs">{p.medicineId}</td>
                  <td className="px-4 py-3 flex items-center gap-1">
                    {p.channel === "DEPOT" ? <Warehouse className="w-3.5 h-3.5" /> : <Building2 className="w-3.5 h-3.5" />}
                    {p.channel}
                  </td>
                  <td className="px-4 py-3">{p.currency} {p.pricePerPack}</td>
                  <td className="px-4 py-3">{p.moqPacks}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${p.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                      {p.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {p.isActive && (
                      <button onClick={() => deactivate(p.id)} className="text-xs text-rose-600 hover:text-rose-800">Deactivate</button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
