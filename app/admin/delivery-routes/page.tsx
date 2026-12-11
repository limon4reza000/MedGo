"use client";

import React, { useMemo, useState } from "react";
import {
  Truck,
  Package,
  Clock,
  Wallet,
  User,
  MapPin,
  Search,
  ChevronDown,
  CheckCircle2,
  Navigation,
  AlertTriangle,
} from "lucide-react";
import { useApp, AppOrder } from "@/lib/context/AppContext";
import { OrderStatus } from "@/types/domain";

type RouteStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

interface IDeliveryRoute {
  id: string;
  orders: AppOrder[];
  courier: string;
  packages: number;
  distanceKm: number;
  windowLabel: string;
  cost: number;
  status: RouteStatus;
}

function seededFraction(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return (Math.abs(hash) % 10000) / 10000;
}

const STATUS_TONE: Record<RouteStatus, { bg: string; text: string; dot: string; label: string }> = {
  NOT_STARTED: { bg: "bg-slate-100", text: "text-slate-600", dot: "bg-slate-400", label: "Not Started" },
  IN_PROGRESS: { bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500", label: "In Progress" },
  COMPLETED: { bg: "bg-[#E8F7EF]", text: "text-[#087F4D]", dot: "bg-[#16A765]", label: "Completed" },
  CANCELLED: { bg: "bg-rose-50", text: "text-rose-700", dot: "bg-rose-500", label: "Cancelled" },
};

const CHUNK_SIZE = 3;

export default function DeliveryRoutesPage() {
  const { orders, updateOrderStatus } = useApp();
  const [statusFilter, setStatusFilter] = useState<"ALL" | RouteStatus>("ALL");
  const [search, setSearch] = useState("");
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);

  const routes: IDeliveryRoute[] = useMemo(() => {
    const chunks: AppOrder[][] = [];
    for (let i = 0; i < orders.length; i += CHUNK_SIZE) {
      chunks.push(orders.slice(i, i + CHUNK_SIZE));
    }
    return chunks.map((group, idx) => {
      const id = `ROUTE-${String(idx + 1).padStart(2, "0")}`;
      const packages = group.reduce((sum, o) => sum + o.totalItems, 0);
      const cost = group.reduce((sum, o) => sum + o.netPayableAmount, 0);
      const distanceKm = Math.round(6 + seededFraction(`${id}:dist`) * 22);
      const courier = group[0]?.assignedSalesRep || "Unassigned";

      const allDelivered = group.length > 0 && group.every((o) => o.status === OrderStatus.DELIVERED || o.status === OrderStatus.COMPLETED);
      const allCancelled = group.length > 0 && group.every((o) => o.status === OrderStatus.CANCELLED || o.status === OrderStatus.REJECTED);
      const anyActive = group.some((o) =>
        [OrderStatus.DISPATCHED, OrderStatus.PROCESSING, OrderStatus.PACKED, OrderStatus.ALLOCATED].includes(o.status)
      );

      let status: RouteStatus = "NOT_STARTED";
      if (allDelivered) status = "COMPLETED";
      else if (allCancelled) status = "CANCELLED";
      else if (anyActive) status = "IN_PROGRESS";

      return {
        id,
        orders: group,
        courier,
        packages,
        distanceKm,
        cost,
        status,
        windowLabel: group[0]?.expectedDelivery || "TBD",
      };
    });
  }, [orders]);

  const filteredRoutes = routes.filter((r) => {
    if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      r.id.toLowerCase().includes(q) ||
      r.courier.toLowerCase().includes(q) ||
      r.orders.some((o) => o.pharmacyName.toLowerCase().includes(q))
    );
  });

  const selectedRoute = filteredRoutes.find((r) => r.id === selectedRouteId) || filteredRoutes[0] || null;

  const totalRoutes = routes.length;
  const activeRoutes = routes.filter((r) => r.status === "IN_PROGRESS").length;
  const pendingRoutes = routes.filter((r) => r.status === "NOT_STARTED").length;
  const completedRoutes = routes.filter((r) => r.status === "COMPLETED").length;
  const totalPackages = routes.reduce((sum, r) => sum + r.packages, 0);
  const activeCouriers = new Set(
    routes.filter((r) => r.status !== "COMPLETED" && r.status !== "CANCELLED").map((r) => r.courier)
  ).size;

  const summaryCards = [
    { label: "Total Routes", value: totalRoutes, icon: Truck },
    { label: "Active Routes", value: activeRoutes, icon: Navigation },
    { label: "Pending Routes", value: pendingRoutes, icon: Clock },
    { label: "Completed Routes", value: completedRoutes, icon: CheckCircle2 },
    { label: "Total Packages", value: totalPackages, icon: Package },
    { label: "Active Couriers", value: activeCouriers, icon: User },
  ];

  const markRouteDelivered = (route: IDeliveryRoute) => {
    route.orders.forEach((o) => {
      if (o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REJECTED) {
        updateOrderStatus(o.id, OrderStatus.DELIVERED);
      }
    });
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#087F4D] via-[#087F4D] to-[#16A765] p-5 rounded-3xl text-white shadow-xl">
        <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
          <Truck className="w-6 h-6 text-white" />
          <span>Delivery Routes</span>
        </h1>
        <p className="text-xs text-white/80 mt-0.5">
          Manage delivery routes, assign couriers, optimize stops, and monitor deliveries.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {summaryCards.map((c) => (
          <div key={c.label} className="premium-card p-3.5">
            <c.icon className="w-4 h-4 text-[#16A765] mb-1.5" />
            <div className="text-xl font-black text-slate-900">{c.value}</div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">{c.label}</div>
          </div>
        ))}
      </div>

      {/* Search & Filter Bar */}
      <div className="premium-card p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="flex items-center gap-2 flex-1 bg-slate-50 rounded-xl px-3 py-2">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by route ID, courier, or pharmacy..."
            className="flex-1 bg-transparent outline-none text-xs font-medium text-slate-700 placeholder:text-slate-400"
          />
        </div>
        <div className="relative">
          <button
            onClick={() => setShowStatusMenu((v) => !v)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 text-slate-700 text-xs font-bold hover:bg-slate-100 transition-all"
          >
            <span>{statusFilter === "ALL" ? "All Routes" : STATUS_TONE[statusFilter].label}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-60" />
          </button>
          {showStatusMenu && (
            <div className="absolute top-11 right-0 z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 w-44">
              {(["ALL", "NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setStatusFilter(s);
                    setShowStatusMenu(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    statusFilter === s ? "bg-[#E8F7EF] text-[#087F4D]" : "hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  {s === "ALL" ? "All Routes" : STATUS_TONE[s].label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3-Panel Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {/* LEFT: Route List */}
        <div className="premium-card overflow-hidden flex flex-col h-full max-h-[640px]">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
            <h3 className="font-bold text-sm text-slate-900">Routes</h3>
            <span className="text-[11px] text-slate-400">{filteredRoutes.length} routes</span>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {filteredRoutes.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-xs">No routes match this filter.</div>
            ) : (
              filteredRoutes.map((route) => {
                const isSelected = route.id === selectedRoute?.id;
                const tone = STATUS_TONE[route.status];
                return (
                  <button
                    key={route.id}
                    onClick={() => setSelectedRouteId(route.id)}
                    className={`w-full text-left p-3.5 rounded-xl border-2 transition-all ${
                      isSelected ? "border-[#16A765] bg-[#E8F7EF]/30" : "border-slate-100 hover:border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400">{route.packages} packages</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${tone.bg} ${tone.text}`}>
                        {tone.label}
                      </span>
                    </div>
                    <div className="font-black text-sm text-slate-900 mt-0.5">{route.id}</div>
                    <div className="mt-1.5 space-y-1 text-[11px] text-slate-500">
                      <div className="flex items-center gap-1.5">
                        <Navigation className="w-3 h-3 shrink-0" />
                        <span>{route.distanceKm} km (estimated)</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span className="truncate">{route.windowLabel}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <User className="w-3 h-3 shrink-0" />
                        <span className="truncate">{route.courier}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Wallet className="w-3 h-3 shrink-0" />
                        <span className="font-mono font-bold text-slate-700">৳{route.cost.toLocaleString()}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* MIDDLE: Package List */}
        <div className="premium-card overflow-hidden flex flex-col h-full max-h-[640px]">
          {!selectedRoute ? (
            <div className="p-8 text-center text-slate-400 text-xs">Select a route to view its packages.</div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-slate-100 shrink-0">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-slate-900">{selectedRoute.id} — Packages</h3>
                  <button
                    onClick={() => markRouteDelivered(selectedRoute)}
                    disabled={selectedRoute.status === "COMPLETED" || selectedRoute.status === "CANCELLED"}
                    className="text-[11px] font-bold text-[#16A765] hover:text-[#087F4D] disabled:text-slate-300 disabled:cursor-not-allowed flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mark Route Delivered
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-50 px-4">
                {selectedRoute.orders.map((order, idx) => {
                  const isDelivered = order.status === OrderStatus.DELIVERED || order.status === OrderStatus.COMPLETED;
                  const isCancelled = order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED;
                  return (
                    <div key={order.id} className="py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="font-bold text-xs text-slate-900 truncate">{order.orderNumber}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">{order.pharmacyName}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {order.totalItems} items · ৳{order.netPayableAmount.toLocaleString()}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                            isDelivered
                              ? "bg-[#E8F7EF] text-[#087F4D]"
                              : isCancelled
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {order.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      {!isDelivered && !isCancelled && (
                        <button
                          onClick={() => updateOrderStatus(order.id, OrderStatus.DELIVERED)}
                          className="mt-2 w-full py-1.5 rounded-lg bg-slate-100 hover:bg-[#E8F7EF] hover:text-[#087F4D] text-slate-700 text-[11px] font-bold transition-all"
                        >
                          Mark as Delivered
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* RIGHT: Stop Sequence (no real GPS/map backend available) */}
        <div className="premium-card overflow-hidden flex flex-col h-full max-h-[640px]">
          <div className="px-4 py-3 border-b border-slate-100 shrink-0">
            <h3 className="font-bold text-sm text-slate-900">Stop Sequence</h3>
            <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Estimated order — live GPS/road routing isn't wired to a provider yet.
            </p>
          </div>
          {!selectedRoute ? (
            <div className="p-8 text-center text-slate-400 text-xs">No route selected.</div>
          ) : (
            <div className="flex-1 overflow-y-auto p-4 space-y-0">
              <div className="flex items-start gap-3">
                <div className="flex flex-col items-center shrink-0">
                  <span className="w-7 h-7 rounded-full bg-[#17233B] text-white text-[10px] font-bold flex items-center justify-center">
                    D
                  </span>
                  <span className="w-0.5 flex-1 bg-slate-200 min-h-[20px]" />
                </div>
                <div className="pb-4">
                  <div className="text-xs font-bold text-slate-900">Depot (Pickup)</div>
                  <div className="text-[10px] text-slate-400">Route starts here</div>
                </div>
              </div>
              {selectedRoute.orders.map((order, idx) => (
                <div key={order.id} className="flex items-start gap-3">
                  <div className="flex flex-col items-center shrink-0">
                    <span className="w-7 h-7 rounded-full bg-[#E8F7EF] text-[#087F4D] text-[10px] font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    {idx < selectedRoute.orders.length - 1 && <span className="w-0.5 flex-1 bg-slate-200 min-h-[20px]" />}
                  </div>
                  <div className="pb-4">
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" /> {order.pharmacyName}
                    </div>
                    <div className="text-[10px] text-slate-400">{order.orderNumber}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
