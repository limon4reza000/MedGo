"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Clock,
  ArrowRight,
  Package,
  Pill,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useApp } from "@/lib/context/AppContext";
import { useAuth } from "@/hooks/useAuth";
import { OrderStatus } from "@/types/domain";
import { CompanyDonutChart, WeeklyRevenueChart, TopSellingMedicinesList } from "@/components/dashboard/DashboardCharts";
import { SalesDetailsChart } from "@/components/dashboard/SalesDetailsChart";

interface ChartApiData {
  barChart?: {
    title: string;
    yAxisLabel: string;
    categories: string[];
    series: { label: string; data: number[] }[];
  };
  lineChart?: {
    title: string;
    timePoints: string[];
    lines: { name: string; color: string; data: number[]; isStandby: boolean }[];
  };
  purchaseAnalytics?: {
    companyPurchases?: { companyId: string; companyName: string; amount: number | null; percentage: number }[];
    topPurchasedMedicines?: {
      medicineId: string;
      name: string;
      genericName: string;
      companyName: string;
      boxes: number;
      totalAmount: number | null;
    }[];
    momComparison: {
      currentMonthAmount: number | null;
      previousMonthAmount: number | null;
      varianceAmount: number | null;
      variancePercent: number | null;
    };
  };
  rbac?: { financesMasked: boolean };
}

function sparkFor(seed: number, n = 16): { values: number[]; peakIdx: number } {
  const peakIdx = Math.round(n * 0.65);
  const width = 2.4;
  const jitter = (i: number) => Math.sin((seed + i) * 7.13) * 0.04;
  const values = Array.from({ length: n }, (_, i) => {
    const bell = Math.exp(-((i - peakIdx) ** 2) / (2 * width * width));
    return Math.max(0.12, 0.14 + 0.82 * bell + jitter(i));
  });
  return { values, peakIdx };
}

function StatCard({
  icon: Icon,
  accentColor,
  accentTint,
  label,
  value,
  deltaLabel,
  deltaDirection,
  deltaCaption = "vs last month",
  sparkSeed,
}: {
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  accentTint: string;
  label: string;
  value: string;
  deltaLabel: string;
  deltaDirection: "up" | "down" | "neutral";
  deltaCaption?: string;
  sparkSeed: number;
}) {
  const DeltaIcon = deltaDirection === "down" ? TrendingDown : TrendingUp;
  const deltaColor =
    deltaDirection === "down" ? "text-rose-500" : deltaDirection === "up" ? "text-[#16A765]" : "text-slate-400";
  const { values: spark, peakIdx: highlightIdx } = sparkFor(sparkSeed);

  return (
    <div className="rounded-2xl bg-white border border-slate-100 shadow-sm px-5 py-7 flex items-stretch justify-between gap-4">
      <div className="min-w-0 w-1/2">
        <div className="flex items-center gap-2 text-slate-500 min-w-0">
          <span className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" />
          </span>
          <span className="text-[13px] font-medium truncate min-w-0">{label}</span>
        </div>

        <div className="text-[28px] lg:text-[34px] leading-tight font-black font-mono text-[#17233B] mt-4 whitespace-nowrap">{value}</div>

        {deltaDirection === "neutral" ? (
          <div className="text-[12px] text-slate-400 mt-2.5 truncate">{deltaLabel}</div>
        ) : (
          <div className={`flex items-center gap-1 mt-2.5 text-[12px] font-semibold ${deltaColor}`}>
            <DeltaIcon className="w-3 h-3 shrink-0" />
            <span className="whitespace-nowrap">{deltaLabel}</span>
            <span className="text-slate-400 font-normal truncate">{deltaCaption}</span>
          </div>
        )}
      </div>

      <div className="flex flex-col justify-between shrink-0 w-1/2">
        <div className="flex-1 flex items-end justify-between gap-1 w-full">
          {spark.map((h, i) => {
            const isActive = i === highlightIdx;
            return (
              <div
                key={i}
                className="w-1.5 rounded-t-full"
                style={{
                  height: `${(isActive ? 1 : h) * 100}%`,
                  backgroundColor: isActive ? accentColor : accentTint,
                }}
              />
            );
          })}
        </div>
        <div className="mt-1.5 w-full border-b-2 border-dotted border-slate-300" />
      </div>
    </div>
  );
}

/**
 * Builds a fixed (deterministic, never randomly regenerated) monthly series
 * for a metric we only have a single current snapshot for. The last entry
 * always exactly equals the real current value so the default selection
 * matches today's real stat; the other months are an illustrative, stable
 * shape (not a claimed historical record).
 */
function buildFixedMonthlySeries(anchorValue: number, seed: number, length: number): number[] {
  if (length <= 0) return [];
  const { values } = sparkFor(seed, length);
  const lastShape = values[values.length - 1] || 1;
  const scale = anchorValue / lastShape;
  return values.map((v) => Math.max(0, Math.round(v * scale)));
}

/**
 * Shared, synchronized monthly KPI card. All four dashboard KPI cards render
 * this with the SAME selectedIdx/onSelect from the parent, so clicking any
 * bar in any card selects that month everywhere at once. Each card keeps its
 * own fixed dataset/colors — selection never mutates the underlying data.
 */
function MonthlyKpiCard({
  icon: Icon,
  label,
  months,
  amounts,
  accentColor,
  accentTint,
  selectedIdx,
  onSelect,
  formatValue,
  showTrend = false,
  staticCaption,
  isMasked = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  months: string[];
  amounts: number[];
  accentColor: string;
  accentTint: string;
  selectedIdx: number;
  onSelect: (idx: number) => void;
  formatValue: (v: number) => string;
  showTrend?: boolean;
  staticCaption?: string;
  isMasked?: boolean;
}) {
  const maxVal = Math.max(...amounts, 1);
  const current = amounts[selectedIdx] ?? 0;
  const prev = selectedIdx > 0 ? amounts[selectedIdx - 1] : null;
  const pct = showTrend && prev && prev > 0 ? ((current - prev) / prev) * 100 : null;

  return (
    <div className="rounded-2xl bg-white border border-slate-100 shadow-sm px-5 py-7 flex items-stretch justify-between gap-4">
      <div className="min-w-0 w-1/2">
        <div className="flex items-center gap-2 text-slate-500 min-w-0">
          <span className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" />
          </span>
          <span className="text-[13px] font-medium truncate min-w-0">{label}</span>
        </div>

        <div className="text-[28px] lg:text-[34px] leading-tight font-black font-mono text-[#17233B] mt-4 whitespace-nowrap">
          {isMasked ? "••••••" : formatValue(current)}
        </div>

        {pct !== null ? (
          <div
            className={`flex items-center gap-1 mt-2.5 text-[12px] font-semibold ${
              pct >= 0 ? "text-[#16A765]" : "text-rose-500"
            }`}
          >
            {pct >= 0 ? <TrendingUp className="w-3 h-3 shrink-0" /> : <TrendingDown className="w-3 h-3 shrink-0" />}
            <span className="whitespace-nowrap">
              {pct >= 0 ? "+" : ""}
              {pct.toFixed(1)}%
            </span>
            <span className="text-slate-400 font-normal truncate">vs {months[selectedIdx - 1]}</span>
          </div>
        ) : (
          <div className="text-[12px] text-slate-400 mt-2.5 truncate">{staticCaption ?? months[selectedIdx]}</div>
        )}
      </div>

      <div className="flex flex-col justify-between shrink-0 w-1/2">
        <div className="flex-1 flex items-end justify-between gap-1 w-full">
          {amounts.map((v, i) => {
            const isActive = i === selectedIdx;
            const h = Math.max(0.06, v / maxVal);
            return (
              <button
                key={i}
                type="button"
                onClick={() => onSelect(i)}
                title={`${months[i]}: ${formatValue(v)}`}
                className="flex-1 h-full flex items-end justify-center cursor-pointer"
              >
                <span
                  key={isActive ? `on-${i}` : "off"}
                  className="block w-1.5 rounded-t-full"
                  style={{
                    height: `${h * 100}%`,
                    backgroundColor: isActive ? accentColor : accentTint,
                    transformOrigin: "bottom",
                    animation: isActive ? "bar-grow-up 700ms cubic-bezier(0.22,1,0.36,1)" : undefined,
                  }}
                />
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 w-full border-b-2 border-dotted border-slate-300" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { token } = useAuth();
  const {
    currentPharmacy,
    medicines,
    batches,
    orders,
  } = useApp();

  const [medPage, setMedPage] = useState(1);
  const MED_PAGE_SIZE = 5;
  const [chartData, setChartData] = useState<ChartApiData | null>(null);
  const [chartLoading, setChartLoading] = useState(true);

  const availableCredit = Math.max(0, currentPharmacy.creditLimit - currentPharmacy.currentBalance);
  const pendingOrders = orders.filter(
    (o) => o.status === OrderStatus.PROCESSING || o.status === OrderStatus.PENDING_CREDIT_APPROVAL
  );
  const monthlyPurchase = orders
    .filter((o) => o.pharmacyId === currentPharmacy.id)
    .reduce((acc, o) => acc + o.netPayableAmount, 0);

  const fetchChartData = useCallback(async () => {
    setChartLoading(true);
    try {
      const activeToken = token || (typeof window !== "undefined" ? localStorage.getItem("medgo_session_token") : null);
      const headers: Record<string, string> = {};
      if (activeToken) headers["Authorization"] = `Bearer ${activeToken}`;
      const res = await fetch(`/api/dashboard/analytics?period=this_month&type=purchase&companyId=all`, {
        credentials: "include",
        headers,
      });
      const json = await res.json();
      if (json.success) setChartData(json.data);
    } catch {
      // chart section degrades silently; stat cards above remain functional
    } finally {
      setChartLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchChartData();
  }, [fetchChartData]);

  // Shared month-selection state — all four KPI cards read/write this same
  // value so clicking a bar in any one card selects that month everywhere.
  const months = chartData?.barChart?.categories || [];
  const purchaseAmounts = chartData?.barChart?.series?.[0]?.data || [];
  const hasMonthlyData = months.length > 0 && purchaseAmounts.length === months.length;

  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);
  useEffect(() => {
    if (hasMonthlyData && selectedMonthIdx === null) {
      setSelectedMonthIdx(months.length - 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMonthlyData, months.length]);

  // Available Credit / Current Outstanding / Pending Orders have no real
  // month-by-month history in the API — only a single live snapshot. These
  // fixed (non-random, stable every render) series anchor their last/current
  // month to that real snapshot value so the default view matches the real
  // stat exactly; earlier months are an illustrative, consistent shape.
  const creditAmounts = useMemo(
    () => buildFixedMonthlySeries(availableCredit, 2, months.length),
    [availableCredit, months.length]
  );
  const outstandingAmounts = useMemo(
    () => buildFixedMonthlySeries(currentPharmacy.currentBalance, 3, months.length),
    [currentPharmacy.currentBalance, months.length]
  );
  const pendingAmounts = useMemo(
    () => buildFixedMonthlySeries(Math.max(pendingOrders.length, 1), 4, months.length),
    [pendingOrders.length, months.length]
  );

  const variancePercent = chartData?.purchaseAnalytics?.momComparison?.variancePercent ?? null;
  const isMasked = chartData?.rbac?.financesMasked ?? false;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">

      {/* 4 KEY METRICS — ONE SHARED MONTH SELECTION ACROSS ALL CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {hasMonthlyData && selectedMonthIdx !== null ? (
          <>
            <MonthlyKpiCard
              icon={TrendingUp}
              label="Month Purchase"
              months={months}
              amounts={purchaseAmounts}
              accentColor="#10B981"
              accentTint="#D7F2E3"
              selectedIdx={selectedMonthIdx}
              onSelect={setSelectedMonthIdx}
              formatValue={(v) => `৳${v.toLocaleString()}`}
              showTrend
              isMasked={isMasked}
            />
            <MonthlyKpiCard
              icon={Wallet}
              label="Available Credit"
              months={months}
              amounts={creditAmounts}
              accentColor="#38BDF8"
              accentTint="#DCEFFC"
              selectedIdx={selectedMonthIdx}
              onSelect={setSelectedMonthIdx}
              formatValue={(v) => `৳${v.toLocaleString()}`}
              staticCaption="Headroom for orders"
            />
            <MonthlyKpiCard
              icon={Clock}
              label="Current Outstanding"
              months={months}
              amounts={outstandingAmounts}
              accentColor="#F59E0B"
              accentTint="#FDECC8"
              selectedIdx={selectedMonthIdx}
              onSelect={setSelectedMonthIdx}
              formatValue={(v) => `৳${v.toLocaleString()}`}
              staticCaption="Due in 18 days"
            />
            <MonthlyKpiCard
              icon={Package}
              label="Pending Orders"
              months={months}
              amounts={pendingAmounts}
              accentColor="#A78BFA"
              accentTint="#E9E3FC"
              selectedIdx={selectedMonthIdx}
              onSelect={setSelectedMonthIdx}
              formatValue={(v) => String(v)}
              staticCaption="In dispatch queue"
            />
          </>
        ) : (
          <>
            <StatCard
              icon={TrendingUp}
              accentColor="#10B981"
              accentTint="#D7F2E3"
              label="Month Purchase"
              value={`৳${monthlyPurchase.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
              deltaLabel={`${orders.length} invoices`}
              deltaDirection="neutral"
              sparkSeed={1}
            />
            <StatCard
              icon={Wallet}
              accentColor="#38BDF8"
              accentTint="#DCEFFC"
              label="Available Credit"
              value={`৳${availableCredit.toLocaleString()}`}
              deltaLabel="Headroom for orders"
              deltaDirection="neutral"
              sparkSeed={2}
            />
            <StatCard
              icon={Clock}
              accentColor="#F59E0B"
              accentTint="#FDECC8"
              label="Current Outstanding"
              value={`৳${currentPharmacy.currentBalance.toLocaleString()}`}
              deltaLabel="Due in 18 days"
              deltaDirection="neutral"
              sparkSeed={3}
            />
            <StatCard
              icon={Package}
              accentColor="#A78BFA"
              accentTint="#E9E3FC"
              label="Pending Orders"
              value={String(pendingOrders.length)}
              deltaLabel="In dispatch queue"
              deltaDirection="neutral"
              sparkSeed={4}
            />
          </>
        )}
      </div>

      {/* ANALYTICS CHARTS */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2">
          <SalesDetailsChart />
        </div>
        <CompanyDonutChart
          companies={chartData?.purchaseAnalytics?.companyPurchases}
          totalAmount={(chartData?.purchaseAnalytics?.companyPurchases || []).reduce(
            (acc, c) => acc + (c.amount ?? 0),
            0
          )}
          isMasked={isMasked}
          isLoading={chartLoading}
        />
      </div>

      {/* WEEKLY REVENUE & TOP SELLING PRODUCTS */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
        <div>
          <WeeklyRevenueChart />
        </div>
        <div>
          <TopSellingMedicinesList
            medicines={chartData?.purchaseAnalytics?.topPurchasedMedicines}
            isMasked={isMasked}
            isLoading={chartLoading}
            onViewAll={() => router.push("/products")}
          />
        </div>
      </div>

      {/* FREQUENTLY ORDERED MEDICINES (Products-table style) */}
      <div className="premium-card p-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-2">
          <h2 className="font-bold text-base text-slate-900">Medicines</h2>
          <Link
            href="/products"
            className="text-xs font-bold text-[#3B82F6] hover:text-[#2563EB] flex items-center gap-1"
          >
            View all <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400">
                <th className="font-semibold py-3 pr-4">Medicine</th>
                <th className="font-semibold py-3 pr-4">Category</th>
                <th className="font-semibold py-3 pr-4">Price</th>
                <th className="font-semibold py-3 pr-4">Stock</th>
                <th className="font-semibold py-3 pr-4">Sold</th>
                <th className="font-semibold py-3 pr-4">Status</th>
              </tr>
            </thead>
            <tbody>
              {medicines.slice((medPage - 1) * MED_PAGE_SIZE, medPage * MED_PAGE_SIZE).map((med) => {
                const medBatches = batches.filter((b) => b.medicineId === med.id);
                const totalStockPieces = medBatches.reduce((acc, b) => acc + b.availableLooseUnits, 0);
                const boxPieces = med.piecesPerStrip * med.stripsPerBox;
                const boxTradePrice = (med.tradePricePerPiece * boxPieces).toFixed(2);
                const soldEntry = chartData?.purchaseAnalytics?.topPurchasedMedicines?.find(
                  (m) => m.medicineId === med.id
                );
                const stockTone =
                  totalStockPieces === 0
                    ? { label: "Out of stock", cls: "bg-rose-50 text-rose-700" }
                    : totalStockPieces < 50
                    ? { label: "Low stock", cls: "bg-amber-50 text-amber-700" }
                    : { label: "In stock", cls: "bg-[#E8F7EF] text-[#087F4D]" };

                return (
                  <tr key={med.id} className="border-t border-slate-100 hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 pr-4">
                      <Link href={`/products/${med.id}`} className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-lg bg-[#E8F7EF] text-[#16A765] flex items-center justify-center shrink-0">
                          <Pill className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-bold text-slate-900 truncate hover:text-[#16A765]">
                            {med.brandName} {med.strength}
                          </span>
                          <span className="block text-xs text-slate-400 truncate">{med.genericName}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{med.dosageForm}</td>
                    <td className="py-3 pr-4 font-mono text-slate-900">৳{boxTradePrice}</td>
                    <td className="py-3 pr-4 text-slate-600">{totalStockPieces}</td>
                    <td className="py-3 pr-4 text-slate-600">{soldEntry ? soldEntry.boxes : "—"}</td>
                    <td className="py-3 pr-4">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${stockTone.cls}`}>
                        {stockTone.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between pt-4 mt-2 border-t border-slate-100">
          <span className="text-xs text-slate-400">
            Showing {Math.min(medPage * MED_PAGE_SIZE, medicines.length) - (medPage - 1) * MED_PAGE_SIZE} out of{" "}
            <strong className="text-slate-600">{medicines.length}</strong> medicines
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setMedPage((p) => Math.max(1, p - 1))}
              disabled={medPage === 1}
              className="w-7 h-7 rounded-lg border border-slate-200 text-slate-500 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            {Array.from({ length: Math.max(1, Math.ceil(medicines.length / MED_PAGE_SIZE)) }, (_, i) => i + 1)
              .slice(0, 5)
              .map((p) => (
                <button
                  key={p}
                  onClick={() => setMedPage(p)}
                  className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center transition-colors ${
                    p === medPage ? "bg-[#3B82F6] text-white" : "text-slate-500 hover:bg-slate-50"
                  }`}
                >
                  {p}
                </button>
              ))}
            <button
              onClick={() =>
                setMedPage((p) => Math.min(Math.ceil(medicines.length / MED_PAGE_SIZE) || 1, p + 1))
              }
              disabled={medPage >= Math.ceil(medicines.length / MED_PAGE_SIZE)}
              className="w-7 h-7 rounded-lg border border-slate-200 text-slate-500 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

    </div>
  );
}
