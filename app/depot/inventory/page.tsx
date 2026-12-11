"use client";

import React, { useEffect, useState } from "react";
import { PackageCheck, AlertTriangle, ShieldCheck, Wrench } from "lucide-react";

interface Batch {
  id: string;
  medicineId: string;
  batchNumber: string;
  availableLooseUnits: number;
  reservedLooseUnits: number;
  damagedLooseUnits: number;
  pendingReceiptLooseUnits: number;
  sourceCompanyId: string | null;
  receiptConfirmedAt: string | null;
}

export default function DepotInventoryPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [authorizations, setAuthorizations] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<{ lowStock: Batch[]; nearExpiry: Batch[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receiptForm, setReceiptForm] = useState<Record<string, { receivedUnits: number; damagedUnits: number; reason: string }>>({});
  const [adjustForm, setAdjustForm] = useState({ batchId: "", quantity: 0, kind: "DAMAGE", reason: "" });

  const load = async () => {
    const [batchRes, authRes, alertRes] = await Promise.all([
      fetch("/api/depots/me/inventory"),
      fetch("/api/depots/me/authorizations"),
      fetch("/api/depots/me/inventory/alerts"),
    ]);
    const batchData = await batchRes.json();
    if (batchRes.ok && batchData.success) setBatches(batchData.batches);
    const authData = await authRes.json();
    if (authRes.ok && authData.success) setAuthorizations(authData.authorizations);
    const alertData = await alertRes.json();
    if (alertRes.ok && alertData.success) setAlerts({ lowStock: alertData.lowStock, nearExpiry: alertData.nearExpiry });
  };

  useEffect(() => {
    load();
  }, []);

  const confirmReceipt = async (batchId: string) => {
    setError(null);
    const form = receiptForm[batchId] || { receivedUnits: 0, damagedUnits: 0, reason: "" };
    try {
      const res = await fetch(`/api/depots/me/inventory/${batchId}/confirm-receipt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Confirmation failed.");
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const adjust = async () => {
    setError(null);
    try {
      const res = await fetch("/api/depots/me/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(adjustForm),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Adjustment failed.");
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const incoming = batches.filter((b) => b.pendingReceiptLooseUnits > 0);

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-[#16A765] text-white flex items-center justify-center">
          <PackageCheck className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Depot Inventory & Receiving</h1>
          <p className="text-sm text-slate-500">Confirm incoming company transfers, report short/damaged receipts, and manage stock.</p>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-3">{error}</div>}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="text-sm font-semibold text-slate-700">Incoming transfers awaiting confirmation</div>
        {incoming.length === 0 ? (
          <p className="text-sm text-slate-400">No pending transfers.</p>
        ) : (
          incoming.map((b) => {
            const form = receiptForm[b.id] || { receivedUnits: b.pendingReceiptLooseUnits, damagedUnits: 0, reason: "" };
            const shortfall = b.pendingReceiptLooseUnits - form.receivedUnits - form.damagedUnits;
            return (
              <div key={b.id} className="border rounded-xl p-4 space-y-2">
                <div className="text-xs text-slate-500">Batch {b.batchNumber} · From company {b.sourceCompanyId} · Pending {b.pendingReceiptLooseUnits} units</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Received units" value={form.receivedUnits}
                    onChange={(e) => setReceiptForm({ ...receiptForm, [b.id]: { ...form, receivedUnits: Number(e.target.value) } })} />
                  <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Damaged units" value={form.damagedUnits}
                    onChange={(e) => setReceiptForm({ ...receiptForm, [b.id]: { ...form, damagedUnits: Number(e.target.value) } })} />
                  <input className="border rounded-lg px-3 py-2 text-sm" placeholder={shortfall > 0 ? "Reason (required — short receipt)" : "Reason (optional)"} value={form.reason}
                    onChange={(e) => setReceiptForm({ ...receiptForm, [b.id]: { ...form, reason: e.target.value } })} />
                </div>
                {shortfall > 0 && <p className="text-xs text-amber-600">Shortfall of {shortfall} units will be recorded — a reason is required.</p>}
                <button onClick={() => confirmReceipt(b.id)} className="px-4 py-2 rounded-lg bg-[#16A765] text-white text-sm font-semibold hover:bg-[#087F4D]">Confirm Receipt</button>
              </div>
            );
          })
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Wrench className="w-4 h-4" /> Adjust depot stock</div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Batch ID" value={adjustForm.batchId} onChange={(e) => setAdjustForm({ ...adjustForm, batchId: e.target.value })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Quantity" value={adjustForm.quantity} onChange={(e) => setAdjustForm({ ...adjustForm, quantity: Number(e.target.value) })} />
          <select className="border rounded-lg px-3 py-2 text-sm" value={adjustForm.kind} onChange={(e) => setAdjustForm({ ...adjustForm, kind: e.target.value })}>
            <option value="DAMAGE">DAMAGE</option>
            <option value="EXPIRY_WRITE_OFF">EXPIRY_WRITE_OFF</option>
            <option value="CORRECTION">CORRECTION</option>
          </select>
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Reason" value={adjustForm.reason} onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })} />
        </div>
        <button onClick={adjust} className="px-4 py-2 rounded-lg border text-sm font-semibold hover:bg-slate-50">Apply adjustment</button>
      </div>

      {alerts && (alerts.lowStock.length > 0 || alerts.nearExpiry.length > 0) && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-700"><AlertTriangle className="w-4 h-4" /> Alerts</div>
          {alerts.lowStock.map((b) => (
            <div key={`low-${b.id}`} className="text-xs text-amber-700">Low stock: batch {b.batchNumber} ({b.availableLooseUnits} units)</div>
          ))}
          {alerts.nearExpiry.map((b) => (
            <div key={`exp-${b.id}`} className="text-xs text-amber-700">Near expiry: batch {b.batchNumber}</div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><ShieldCheck className="w-4 h-4" /> Company authorizations for this depot</div>
        {authorizations.length === 0 ? (
          <p className="text-sm text-slate-400">No companies have requested authorization yet.</p>
        ) : (
          authorizations.map((a) => (
            <div key={a.id} className="flex justify-between text-xs text-slate-600">
              <span>Company {a.companyId}</span>
              <span className="font-semibold">{a.status}</span>
            </div>
          ))
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-left">
            <tr>
              <th className="px-4 py-3">Batch</th>
              <th className="px-4 py-3">Available</th>
              <th className="px-4 py-3">Reserved</th>
              <th className="px-4 py-3">Damaged</th>
              <th className="px-4 py-3">Pending</th>
            </tr>
          </thead>
          <tbody>
            {batches.length === 0 ? (
              <tr><td className="px-4 py-6 text-slate-400" colSpan={5}>No batches yet.</td></tr>
            ) : (
              batches.map((b) => (
                <tr key={b.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">{b.batchNumber}</td>
                  <td className="px-4 py-3">{b.availableLooseUnits}</td>
                  <td className="px-4 py-3">{b.reservedLooseUnits}</td>
                  <td className="px-4 py-3">{b.damagedLooseUnits}</td>
                  <td className="px-4 py-3">{b.pendingReceiptLooseUnits}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
