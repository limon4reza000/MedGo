"use client";

import React, { useEffect, useState } from "react";
import { ShoppingCart, Search, Sparkles, Receipt, History } from "lucide-react";

interface CatalogMedicine {
  id: string;
  brandName: string;
  genericName: string;
  availability: string;
}

interface CartItem {
  medicineId: string;
  brandName: string;
  orderedQty: number;
  orderedUnit: "PIECE" | "STRIP" | "BOX";
}

export default function B2BCheckoutPage() {
  const [catalog, setCatalog] = useState<CatalogMedicine[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [plan, setPlan] = useState<any[] | null>(null);
  const [parents, setParents] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = async () => {
    const res = await fetch("/api/catalog/medicines");
    const data = await res.json();
    if (res.ok && data.success) setCatalog(data.medicines);
  };

  const loadOrders = async () => {
    const res = await fetch("/api/b2b/orders");
    const data = await res.json();
    if (res.ok && data.success) setParents(data.parents);
  };

  useEffect(() => {
    loadCatalog();
    loadOrders();
  }, []);

  const addToCart = (med: CatalogMedicine) => {
    if (cart.some((c) => c.medicineId === med.id)) return;
    setCart([...cart, { medicineId: med.id, brandName: med.brandName, orderedQty: 10, orderedUnit: "PIECE" }]);
  };

  const updateQty = (medicineId: string, qty: number) => {
    setCart(cart.map((c) => (c.medicineId === medicineId ? { ...c, orderedQty: qty } : c)));
  };

  const preview = async () => {
    setError(null);
    try {
      const res = await fetch("/api/b2b/sourcing-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: cart.map((c) => ({ medicineId: c.medicineId, orderedQty: c.orderedQty, orderedUnit: c.orderedUnit })) }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Sourcing preview failed.");
      setPlan(data.plan);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const checkout = async () => {
    setError(null);
    try {
      const res = await fetch("/api/b2b/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((c) => ({ medicineId: c.medicineId, orderedQty: c.orderedQty, orderedUnit: c.orderedUnit })),
          clientRequestId: `ui-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Checkout failed.");
      setCart([]);
      setPlan(null);
      await loadOrders();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const cancelOrder = async (parentOrderId: string) => {
    const res = await fetch(`/api/b2b/orders/${parentOrderId}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Cancelled by pharmacy" }),
    });
    const data = await res.json();
    if (res.ok && data.success) await loadOrders();
  };

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-[#16A765] text-white flex items-center justify-center">
          <ShoppingCart className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Smart B2B Ordering</h1>
          <p className="text-sm text-slate-500">Add medicines, preview sourcing (company-direct or depot), then checkout.</p>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-3">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Search className="w-4 h-4" /> Catalog</div>
          <div className="max-h-72 overflow-y-auto space-y-1">
            {catalog.map((m) => (
              <div key={m.id} className="flex items-center justify-between text-sm border rounded-lg px-3 py-2">
                <span>{m.brandName} <span className="text-slate-400">({m.availability})</span></span>
                <button onClick={() => addToCart(m)} className="text-xs px-2 py-1 rounded bg-[#E8F7EF] text-[#087F4D] font-semibold">Add</button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><ShoppingCart className="w-4 h-4" /> Cart</div>
          {cart.length === 0 ? (
            <p className="text-sm text-slate-400">Cart is empty.</p>
          ) : (
            cart.map((c) => (
              <div key={c.medicineId} className="flex items-center justify-between text-sm border rounded-lg px-3 py-2">
                <span>{c.brandName}</span>
                <input type="number" className="border rounded px-2 py-1 text-xs w-20" value={c.orderedQty} onChange={(e) => updateQty(c.medicineId, Number(e.target.value))} />
              </div>
            ))
          )}
          <div className="flex gap-2 pt-2">
            <button onClick={preview} disabled={cart.length === 0} className="flex items-center gap-1.5 px-4 py-2 rounded-lg border text-sm font-semibold hover:bg-slate-50 disabled:opacity-40">
              <Sparkles className="w-4 h-4" /> Preview Sourcing
            </button>
            <button onClick={checkout} disabled={cart.length === 0} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A765] text-white text-sm font-semibold hover:bg-[#087F4D] disabled:opacity-40">
              <Receipt className="w-4 h-4" /> Checkout
            </button>
          </div>
        </div>
      </div>

      {plan && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
          <div className="text-sm font-semibold text-slate-700">Sourcing plan</div>
          {plan.map((line: any) => (
            <div key={line.medicineId} className="text-xs text-slate-600 border rounded-lg p-3 space-y-1">
              <div className="font-semibold">{line.medicineId}</div>
              {line.allocations.map((a: any, i: number) => (
                <div key={i}>• {a.quantity} units from {a.sourceType === "COMPANY_DIRECT" ? "company (direct)" : `depot ${a.depotId}`} @ {a.unitPrice}/unit</div>
              ))}
              {line.unfulfilledQuantity > 0 && <div className="text-amber-600">Unfulfilled: {line.unfulfilledQuantity} units</div>}
              <div className="text-slate-400">{line.decisionReason}</div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><History className="w-4 h-4" /> Order history</div>
        {parents.length === 0 ? (
          <p className="text-sm text-slate-400">No orders yet.</p>
        ) : (
          parents.map((p: any) => (
            <div key={p.id} className="flex items-center justify-between text-sm border rounded-lg px-3 py-2">
              <span>{p.orderNumber} — {p.status} — {p.grandTotal} BDT</span>
              {!["DELIVERED", "CANCELLED", "REJECTED"].includes(p.status) && (
                <button onClick={() => cancelOrder(p.id)} className="text-xs text-rose-600 hover:text-rose-800">Cancel</button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
