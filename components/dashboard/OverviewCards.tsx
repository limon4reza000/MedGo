"use client";

import React from "react";
import {
  ShoppingBag,
  TrendingUp,
  TrendingDown,
  DollarSign,
  CreditCard,
  Package,
} from "lucide-react";

export interface OverviewCardsData {
  totalPurchase: {
    amount: number | null;
    periodLabel: string;
    trendPercent: number | null;
    summary: string;
    totalYear?: number | null;
  };
  totalSales: {
    amount: number | null;
    isAvailable: boolean;
    periodLabel: string;
    summary: string;
  };
  outstandingBalance: {
    amount: number | null;
    creditLimit: number | null;
    utilizationPercent: number | null;
    pendingInvoicesCount: number;
    summary: string;
  };
  inventory: {
    totalStockItems: number;
    lowStockCount: number;
    outOfStockCount: number;
    nearExpiryCount: number;
    expiredCount: number;
    summary: string;
  };
}

interface OverviewCardsProps {
  cards?: OverviewCardsData;
  isMasked?: boolean;
  onCardClick?: (cardType: "purchase" | "sales" | "balance" | "inventory") => void;
}

export function OverviewCards({
  cards,
  isMasked = false,
  onCardClick,
}: OverviewCardsProps) {
  if (!cards) {
    return (
      <div className="grid grid-cols-2 gap-1.5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 bg-white rounded-2xl animate-pulse border border-[#E9EDF0]" />
        ))}
      </div>
    );
  }

  const { totalPurchase, totalSales, outstandingBalance, inventory } = cards;

  return (
    <div className="grid grid-cols-2 gap-1.5" data-testid="overview-cards-container">
      {/* =========================================================================
          CARD 1: Total Purchase
          ========================================================================= */}
      <div
        onClick={() => onCardClick && onCardClick("purchase")}
        className="relative bg-white rounded-2xl p-3 border border-[#E9EDF0] shadow-[0_2px_10px_-2px_rgba(23,35,59,0.06)] overflow-hidden cursor-pointer hover:shadow-[0_6px_18px_-4px_rgba(22,167,101,0.25)] hover:border-[#16A765]/40 hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-start"
        data-testid="card-total-purchase"
      >
        <div className="absolute -right-5 -top-5 w-20 h-20 rounded-full bg-gradient-to-br from-[#16A765]/10 to-[#087F4D]/5 blur-[2px] pointer-events-none" />
        <div className="relative">
          <div className="flex items-start justify-between gap-1.5 mb-1.5">
            <span className="text-[11px] font-bold text-[#7B8495] leading-tight min-w-0 break-words">Total Purchase</span>
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#16A765] to-[#087F4D] flex items-center justify-center text-white shadow-sm shadow-[#16A765]/30 group-hover:scale-110 transition-transform shrink-0">
              <ShoppingBag className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-lg font-black text-[#17233B] tracking-tight leading-tight">
            {isMasked ? "••••••" : `৳${(totalPurchase?.amount ?? 0).toLocaleString()}`}
          </div>
          <div className="flex items-center space-x-1.5 mt-1.5">
            <span className="text-[9px] font-bold bg-[#E8F7EF] text-[#087F4D] px-1.5 py-0.5 rounded-full leading-none">
              {totalPurchase?.periodLabel || "Period"}
            </span>
            {!isMasked && totalPurchase?.trendPercent !== null && totalPurchase?.trendPercent !== undefined && (
              <span
                className={`text-[9px] font-bold inline-flex items-center gap-0.5 leading-none px-1.5 py-0.5 rounded-full ${
                  totalPurchase.trendPercent >= 0
                    ? "bg-emerald-50 text-emerald-600"
                    : "bg-rose-50 text-rose-600"
                }`}
              >
                {totalPurchase.trendPercent >= 0 ? (
                  <TrendingUp className="w-2.5 h-2.5" />
                ) : (
                  <TrendingDown className="w-2.5 h-2.5" />
                )}
                {Math.abs(totalPurchase.trendPercent)}%
              </span>
            )}
          </div>
        </div>
      </div>

      {/* =========================================================================
          CARD 2: Total Sales
          ========================================================================= */}
      <div
        onClick={() => onCardClick && onCardClick("sales")}
        className="relative bg-white rounded-2xl p-3 border border-[#E9EDF0] shadow-[0_2px_10px_-2px_rgba(23,35,59,0.06)] overflow-hidden cursor-pointer hover:shadow-[0_6px_18px_-4px_rgba(37,99,235,0.25)] hover:border-blue-400/40 hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-start"
        data-testid="card-total-sales"
      >
        <div className="absolute -right-5 -top-5 w-20 h-20 rounded-full bg-gradient-to-br from-blue-400/10 to-blue-600/5 blur-[2px] pointer-events-none" />
        <div className="relative">
          <div className="flex items-start justify-between gap-1.5 mb-1.5">
            <span className="text-[11px] font-bold text-[#7B8495] leading-tight min-w-0 break-words">Total Sales</span>
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white shadow-sm shadow-blue-500/30 group-hover:scale-110 transition-transform shrink-0">
              <DollarSign className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-lg font-black text-[#17233B] tracking-tight leading-tight flex items-center space-x-1.5">
            {totalSales?.isAvailable ? (
              <span>{isMasked ? "••••••" : `৳${(totalSales.amount ?? 0).toLocaleString()}`}</span>
            ) : (
              <span className="text-[#7B8495] font-bold text-sm">POS Standby</span>
            )}
          </div>
          <div className="flex items-center space-x-1.5 mt-1.5">
            <span className="text-[9px] font-bold bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded-full leading-none">
              {totalSales?.periodLabel || "Period"}
            </span>
            <span className="text-[9px] text-[#7B8495] font-semibold leading-none">Counter Dispensing</span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          CARD 3: Outstanding Balance
          ========================================================================= */}
      <div
        onClick={() => onCardClick && onCardClick("balance")}
        className="relative bg-white rounded-2xl p-3 border border-[#E9EDF0] shadow-[0_2px_10px_-2px_rgba(23,35,59,0.06)] overflow-hidden cursor-pointer hover:shadow-[0_6px_18px_-4px_rgba(217,119,6,0.25)] hover:border-amber-400/40 hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-start"
        data-testid="card-outstanding-balance"
      >
        <div className="absolute -right-5 -top-5 w-20 h-20 rounded-full bg-gradient-to-br from-amber-400/10 to-amber-600/5 blur-[2px] pointer-events-none" />
        <div className="relative">
          <div className="flex items-start justify-between gap-1.5 mb-1.5">
            <span className="text-[11px] font-bold text-[#7B8495] leading-tight min-w-0 break-words">Outstanding Balance</span>
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 flex items-center justify-center text-white shadow-sm shadow-amber-500/30 group-hover:scale-110 transition-transform shrink-0">
              <CreditCard className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-lg font-black text-[#17233B] tracking-tight leading-tight">
            {isMasked ? "••••••" : `৳${(outstandingBalance?.amount ?? 0).toLocaleString()}`}
          </div>
          {/* Credit limit / utilization progress */}
          {!isMasked && (
            <div className="mt-1.5 space-y-1">
              <div className="flex justify-between text-[9px] text-[#7B8495] font-semibold leading-none">
                <span>Utilized {outstandingBalance?.utilizationPercent ?? 0}%</span>
                <span>Limit ৳{((outstandingBalance?.creditLimit ?? 0) / 1000).toFixed(0)}k</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ease-out bg-gradient-to-r ${
                    (outstandingBalance?.utilizationPercent ?? 0) > 80
                      ? "from-rose-400 to-rose-600"
                      : (outstandingBalance?.utilizationPercent ?? 0) > 50
                      ? "from-amber-400 to-amber-600"
                      : "from-[#16A765] to-[#087F4D]"
                  }`}
                  style={{ width: `${Math.min(100, outstandingBalance?.utilizationPercent ?? 0)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =========================================================================
          CARD 4: Inventory
          ========================================================================= */}
      <div
        onClick={() => onCardClick && onCardClick("inventory")}
        className="relative bg-white rounded-2xl p-3 border border-[#E9EDF0] shadow-[0_2px_10px_-2px_rgba(23,35,59,0.06)] overflow-hidden cursor-pointer hover:shadow-[0_6px_18px_-4px_rgba(124,58,237,0.25)] hover:border-violet-400/40 hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-start"
        data-testid="card-inventory"
      >
        <div className="absolute -right-5 -top-5 w-20 h-20 rounded-full bg-gradient-to-br from-violet-400/10 to-violet-600/5 blur-[2px] pointer-events-none" />
        <div className="relative">
          <div className="flex items-start justify-between gap-1.5 mb-1.5">
            <span className="text-[11px] font-bold text-[#7B8495] leading-tight min-w-0 break-words">Inventory</span>
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-violet-500 to-violet-600 flex items-center justify-center text-white shadow-sm shadow-violet-500/30 group-hover:scale-110 transition-transform shrink-0">
              <Package className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-lg font-black text-[#17233B] tracking-tight leading-tight flex items-baseline space-x-1">
            <span>{(inventory?.totalStockItems ?? 0).toLocaleString()}</span>
            <span className="text-[10px] font-semibold text-[#7B8495]">Items</span>
          </div>
          <div className="flex items-center flex-wrap gap-1 mt-1.5 text-[9px]">
            {(inventory?.lowStockCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded-full font-bold leading-none">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                {inventory.lowStockCount} Low
              </span>
            )}
            {(inventory?.nearExpiryCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded-full font-bold leading-none">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                {inventory.nearExpiryCount} Near Exp
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
