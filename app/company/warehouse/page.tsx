"use client";

import React, { useEffect, useState } from "react";
import { Boxes, PlusCircle, ArrowRightLeft, ShieldCheck } from "lucide-react";

interface Stock {
  id: string;
  medicineId: string;
  batchNumber: string;
  availableUnits: number;
  reservedUnits: number;
  damagedUnits: number;
}

interface Authorization {
  id: string;
  companyId: string;
  depotId: string;
  status: string;
}

export default function CompanyWarehousePage() {
  const [stock, setStock] = useState<Stock[]>([]);
  const [authorizations, setAuthorizations] = useState<Authorization[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [receiveForm, setReceiveForm] = useState({ medicineId: "", batchNumber: "", expiryDate: "", costPricePerUnit: 0, quantity: 0 });
  const [transferForm, setTransferForm] = useState({ stockId: "", depotId: "", quantity: 0, batchNumber: "", expiryDate: "" });
  const [authDepotId, setAuthDepotId] = useState("");

  const load = async () => {
    const stockRes = await fetch("/api/companies/me/warehouse-stock");
    const stockData = await stockRes.json();
    if (stockRes.ok && stockData.success) setStock(stockData.stock);
  };

  const loadAuthorizationsForCompany = async (companyId: string) => {
    const res = await fetch(`/api/companies/${companyId}/depot-authorizations`);
    const data = await res.json();
    if (res.ok && data.success) setAuthorizations(data.authorizations);
  };

  useEffect(() => {
    load();
  }, []);

  const receive = async () => {
    setError(null);
    try {
      const res = await fetch("/api/companies/me/warehouse-stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(receiveForm),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to receive stock.");
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const requestAuthorization = async () => {
    setError(null);
    try {
      const res = await fetch("/api/companies/me/depot-authorizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ depotId: authDepotId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to request authorization.");
      if (data.authorization?.companyId) await loadAuthorizationsForCompany(data.authorization.companyId);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const transfer = async () => {
    setError(null);
    try {
      const res = await fetch("/api/companies/me/warehouse-stock/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...transferForm, clientRequestId: `ui-${Date.now()}-${Math.random().toString(16).slice(2)}` }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Transfer failed.");
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-[#16A765] text-white flex items-center justify-center">
          <Boxes className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Company Warehouse & Depot Transfers</h1>
          <p className="text-sm text-slate-500">Receive stock, request depot authorizations, and transfer stock to an authorized depot.</p>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-3">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><PlusCircle className="w-4 h-4" /> Receive warehouse stock</div>
          <input className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Medicine ID" value={receiveForm.medicineId} onChange={(e) => setReceiveForm({ ...receiveForm, medicineId: e.target.value })} />
          <input className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Batch number" value={receiveForm.batchNumber} onChange={(e) => setReceiveForm({ ...receiveForm, batchNumber: e.target.value })} />
          <input type="date" className="border rounded-lg px-3 py-2 text-sm w-full" value={receiveForm.expiryDate} onChange={(e) => setReceiveForm({ ...receiveForm, expiryDate: e.target.value })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Cost per unit" value={receiveForm.costPricePerUnit} onChange={(e) => setReceiveForm({ ...receiveForm, costPricePerUnit: Number(e.target.value) })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Quantity" value={receiveForm.quantity} onChange={(e) => setReceiveForm({ ...receiveForm, quantity: Number(e.target.value) })} />
          <button onClick={receive} className="px-4 py-2 rounded-lg bg-[#16A765] text-white text-sm font-semibold hover:bg-[#087F4D]">Receive</button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><ShieldCheck className="w-4 h-4" /> Request depot authorization</div>
          <input className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Depot ID" value={authDepotId} onChange={(e) => setAuthDepotId(e.target.value)} />
          <button onClick={requestAuthorization} className="px-4 py-2 rounded-lg border text-sm font-semibold hover:bg-slate-50">Request</button>
          <div className="text-xs text-slate-500 space-y-1 pt-2">
            {authorizations.map((a) => (
              <div key={a.id} className="flex justify-between">
                <span>Depot {a.depotId}</span>
                <span className="font-semibold">{a.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><ArrowRightLeft className="w-4 h-4" /> Transfer stock to depot</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Warehouse stock ID" value={transferForm.stockId} onChange={(e) => setTransferForm({ ...transferForm, stockId: e.target.value })} />
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Depot ID" value={transferForm.depotId} onChange={(e) => setTransferForm({ ...transferForm, depotId: e.target.value })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Quantity" value={transferForm.quantity} onChange={(e) => setTransferForm({ ...transferForm, quantity: Number(e.target.value) })} />
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Batch number" value={transferForm.batchNumber} onChange={(e) => setTransferForm({ ...transferForm, batchNumber: e.target.value })} />
          <input type="date" className="border rounded-lg px-3 py-2 text-sm" value={transferForm.expiryDate} onChange={(e) => setTransferForm({ ...transferForm, expiryDate: e.target.value })} />
        </div>
        <p className="text-xs text-slate-400">Requires an APPROVED authorization with the target depot.</p>
        <button onClick={transfer} className="px-4 py-2 rounded-lg bg-[#16A765] text-white text-sm font-semibold hover:bg-[#087F4D]">Transfer</button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-left">
            <tr>
              <th className="px-4 py-3">Stock ID</th>
              <th className="px-4 py-3">Medicine</th>
              <th className="px-4 py-3">Batch</th>
              <th className="px-4 py-3">Available</th>
              <th className="px-4 py-3">Damaged</th>
            </tr>
          </thead>
          <tbody>
            {stock.length === 0 ? (
              <tr><td className="px-4 py-6 text-slate-400" colSpan={5}>No warehouse stock yet.</td></tr>
            ) : (
              stock.map((s) => (
                <tr key={s.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-mono text-xs">{s.id}</td>
                  <td className="px-4 py-3 font-mono text-xs">{s.medicineId}</td>
                  <td className="px-4 py-3">{s.batchNumber}</td>
                  <td className="px-4 py-3">{s.availableUnits}</td>
                  <td className="px-4 py-3">{s.damagedUnits}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
