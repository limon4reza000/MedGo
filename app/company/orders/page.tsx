"use client";

import React, { useEffect, useState } from "react";
import { PackageCheck, CheckCircle2, XCircle, Truck, Settings2 } from "lucide-react";

interface Suborder {
  id: string;
  orderNumber: string;
  status: string;
  netPayableAmount: number;
  items: Array<{ medicineId: string; orderedQty: number; netItemTotal: number }>;
}

export default function CompanyOrdersPage() {
  const [orders, setOrders] = useState<Suborder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [moqForm, setMoqForm] = useState({ medicineId: "", minOrderAmount: "", minQuantityUnits: "", packMultiple: "" });

  const load = async () => {
    const res = await fetch("/api/companies/me/orders");
    const data = await res.json();
    if (res.ok && data.success) setOrders(data.orders);
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (orderId: string, action: "accept" | "reject" | "dispatch") => {
    setError(null);
    try {
      const res = await fetch(`/api/companies/me/orders/${orderId}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: action === "reject" ? JSON.stringify({ reason: rejectReason[orderId] || "" }) : undefined,
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Action failed.");
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const createMoqRule = async () => {
    setError(null);
    try {
      const res = await fetch("/api/companies/me/moq-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineId: moqForm.medicineId || undefined,
          minOrderAmount: moqForm.minOrderAmount ? Number(moqForm.minOrderAmount) : undefined,
          minQuantityUnits: moqForm.minQuantityUnits ? Number(moqForm.minQuantityUnits) : undefined,
          packMultiple: moqForm.packMultiple ? Number(moqForm.packMultiple) : undefined,
          channel: "COMPANY_DIRECT",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to create MOQ rule.");
      setMoqForm({ medicineId: "", minOrderAmount: "", minQuantityUnits: "", packMultiple: "" });
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-[#16A765] text-white flex items-center justify-center">
          <PackageCheck className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Incoming Orders & MOQ Rules</h1>
          <p className="text-sm text-slate-500">Accept, reject, or dispatch direct-fulfillment orders; configure your MOQ policy.</p>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-3">{error}</div>}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Settings2 className="w-4 h-4" /> New MOQ rule (leave Medicine ID blank for the company-wide default)</div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Medicine ID (optional)" value={moqForm.medicineId} onChange={(e) => setMoqForm({ ...moqForm, medicineId: e.target.value })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Min order amount" value={moqForm.minOrderAmount} onChange={(e) => setMoqForm({ ...moqForm, minOrderAmount: e.target.value })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Min quantity units" value={moqForm.minQuantityUnits} onChange={(e) => setMoqForm({ ...moqForm, minQuantityUnits: e.target.value })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm" placeholder="Pack multiple" value={moqForm.packMultiple} onChange={(e) => setMoqForm({ ...moqForm, packMultiple: e.target.value })} />
        </div>
        <button onClick={createMoqRule} className="px-4 py-2 rounded-lg bg-[#16A765] text-white text-sm font-semibold hover:bg-[#087F4D]">Save rule</button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-left">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Net Payable</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr><td className="px-4 py-6 text-slate-400" colSpan={5}>No incoming orders yet.</td></tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-mono text-xs">{o.orderNumber}</td>
                  <td className="px-4 py-3">{o.status}</td>
                  <td className="px-4 py-3">{o.netPayableAmount}</td>
                  <td className="px-4 py-3">
                    <input className="border rounded px-2 py-1 text-xs w-32" placeholder="Rejection reason" value={rejectReason[o.id] || ""} onChange={(e) => setRejectReason({ ...rejectReason, [o.id]: e.target.value })} />
                  </td>
                  <td className="px-4 py-3 flex gap-2">
                    <button onClick={() => act(o.id, "accept")} className="text-emerald-600 hover:text-emerald-800" title="Accept"><CheckCircle2 className="w-4 h-4" /></button>
                    <button onClick={() => act(o.id, "reject")} className="text-rose-600 hover:text-rose-800" title="Reject"><XCircle className="w-4 h-4" /></button>
                    <button onClick={() => act(o.id, "dispatch")} className="text-slate-600 hover:text-slate-900" title="Dispatch"><Truck className="w-4 h-4" /></button>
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
