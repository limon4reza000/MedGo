"use client";

import React, { useEffect, useState } from "react";
import { PackageCheck, CheckCircle2, XCircle, Truck, PackageOpen, ShieldCheck, DollarSign } from "lucide-react";

interface Suborder {
  id: string;
  orderNumber: string;
  status: string;
  netPayableAmount: number;
}

export default function DepotOrdersPage() {
  const [orders, setOrders] = useState<Suborder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [marginForm, setMarginForm] = useState({ companyId: "", minimumMarginPercent: "", handlingFeePerUnit: "" });
  const [priceForm, setPriceForm] = useState({ companyId: "", medicineId: "", pricePerPack: "", packSize: "1", unitsPerPack: "1" });

  const load = async () => {
    const res = await fetch("/api/depots/me/orders");
    const data = await res.json();
    if (res.ok && data.success) setOrders(data.orders);
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (orderId: string, action: "accept" | "reject" | "dispatch" | "deliver") => {
    setError(null);
    try {
      const res = await fetch(`/api/depots/me/orders/${orderId}/${action}`, {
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

  const saveMarginRule = async () => {
    setError(null);
    try {
      const res = await fetch("/api/depots/me/margin-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: marginForm.companyId || undefined,
          minimumMarginPercent: marginForm.minimumMarginPercent ? Number(marginForm.minimumMarginPercent) : undefined,
          handlingFeePerUnit: marginForm.handlingFeePerUnit ? Number(marginForm.handlingFeePerUnit) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to save margin rule.");
    } catch (err: any) {
      setError(err.message);
    }
  };

  const createSellingPrice = async () => {
    setError(null);
    try {
      const res = await fetch("/api/depots/me/selling-prices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: priceForm.companyId,
          medicineId: priceForm.medicineId,
          pricePerPack: Number(priceForm.pricePerPack),
          packSize: Number(priceForm.packSize),
          unitsPerPack: Number(priceForm.unitsPerPack),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to create selling price (check authorization, received stock, and margin floor).");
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
          <h1 className="text-xl font-bold text-slate-900">Incoming Sourcing Requests, Margin & Selling Prices</h1>
          <p className="text-sm text-slate-500">Accept/reject/dispatch orders routed to this depot; set your margin floor and selling prices.</p>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-3">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><ShieldCheck className="w-4 h-4" /> Margin floor</div>
          <input className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Company ID (optional — blank = default)" value={marginForm.companyId} onChange={(e) => setMarginForm({ ...marginForm, companyId: e.target.value })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Minimum margin %" value={marginForm.minimumMarginPercent} onChange={(e) => setMarginForm({ ...marginForm, minimumMarginPercent: e.target.value })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Handling fee per unit" value={marginForm.handlingFeePerUnit} onChange={(e) => setMarginForm({ ...marginForm, handlingFeePerUnit: e.target.value })} />
          <button onClick={saveMarginRule} className="px-4 py-2 rounded-lg border text-sm font-semibold hover:bg-slate-50">Save margin rule</button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><DollarSign className="w-4 h-4" /> Set selling price</div>
          <input className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Company ID" value={priceForm.companyId} onChange={(e) => setPriceForm({ ...priceForm, companyId: e.target.value })} />
          <input className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Medicine ID" value={priceForm.medicineId} onChange={(e) => setPriceForm({ ...priceForm, medicineId: e.target.value })} />
          <input type="number" className="border rounded-lg px-3 py-2 text-sm w-full" placeholder="Price per pack" value={priceForm.pricePerPack} onChange={(e) => setPriceForm({ ...priceForm, pricePerPack: e.target.value })} />
          <p className="text-xs text-slate-400">Only allowed for an APPROVED, already-received company/product, and must clear your margin floor.</p>
          <button onClick={createSellingPrice} className="px-4 py-2 rounded-lg bg-[#16A765] text-white text-sm font-semibold hover:bg-[#087F4D]">Set price</button>
        </div>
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
              <tr><td className="px-4 py-6 text-slate-400" colSpan={5}>No incoming sourcing requests yet.</td></tr>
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
                    <button onClick={() => act(o.id, "deliver")} className="text-slate-600 hover:text-slate-900" title="Deliver"><PackageOpen className="w-4 h-4" /></button>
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
