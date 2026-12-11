"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  TrendingUp,
  TrendingDown,
  Building2,
  Package,
  DollarSign,
  Info,
  Calendar,
  Check,
  ChevronDown,
  Pill,
  ArrowRight,
} from "lucide-react";

const PERIOD_OPTIONS = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
  { id: "custom", label: "Custom" },
];

interface MonthlyData {
  month: string;
  year: number;
  amount: number;
  orderCount: number;
}

interface CompanyData {
  companyId: string;
  companyName: string;
  amount: number | null;
  percentage: number;
}

interface TopMedicineData {
  medicineId: string;
  name: string;
  genericName: string;
  companyName: string;
  boxes: number;
  totalAmount: number | null;
}

/**
 * 1. Monthly Purchase Bar Chart (Responsive SVG)
 */
export function MonthlyPurchaseBarChart({
  data,
  isMasked = false,
}: {
  data: MonthlyData[];
  isMasked?: boolean;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-400">
        No monthly procurement records available.
      </div>
    );
  }

  const maxAmount = Math.max(...data.map((d) => d.amount), 50000);
  const chartHeight = 130;
  const barWidth = 28;
  const gap = 18;
  const svgWidth = data.length * (barWidth + gap) + 10;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="font-medium">Trailing 6 Months Procurement (৳)</span>
        {hoveredIndex !== null && !isMasked && (
          <span className="font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 text-[11px]">
            {data[hoveredIndex].month} {data[hoveredIndex].year}: ৳{data[hoveredIndex].amount.toLocaleString()} ({data[hoveredIndex].orderCount} orders)
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto pb-2 scrollbar-none">
        <svg
          viewBox={`0 0 ${svgWidth} ${chartHeight + 35}`}
          className="w-full h-44 select-none"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <linearGradient id="barGradientActive" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16A765" />
              <stop offset="100%" stopColor="#0d6d62" />
            </linearGradient>
            <linearGradient id="barGradientNormal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#80d5ca" />
              <stop offset="100%" stopColor="#3ca89b" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line x1="0" y1={chartHeight} x2={svgWidth} y2={chartHeight} stroke="#e2e8f0" strokeWidth="1" />
          <line x1="0" y1={chartHeight / 2} x2={svgWidth} y2={chartHeight / 2} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />

          {data.map((d, i) => {
            const barHeight = isMasked ? chartHeight * 0.5 : Math.max(8, (d.amount / maxAmount) * chartHeight);
            const x = i * (barWidth + gap) + 10;
            const y = chartHeight - barHeight;
            const isHovered = hoveredIndex === i;

            return (
              <g
                key={`${d.month}-${d.year}`}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                {/* Bar */}
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx="5"
                  fill={isHovered ? "url(#barGradientActive)" : "url(#barGradientNormal)"}
                  opacity={isHovered ? 1 : 0.9}
                  className="transition-all duration-300"
                />

                {/* Amount Label on Top */}
                {!isMasked && (
                  <text
                    x={x + barWidth / 2}
                    y={Math.max(12, y - 5)}
                    textAnchor="middle"
                    className="text-[9px] font-semibold fill-slate-600"
                  >
                    {d.amount >= 1000 ? `${(d.amount / 1000).toFixed(0)}k` : d.amount}
                  </text>
                )}

                {/* Month Label on Bottom */}
                <text
                  x={x + barWidth / 2}
                  y={chartHeight + 16}
                  textAnchor="middle"
                  className={`text-[10px] ${
                    isHovered ? "font-bold fill-teal-900" : "font-medium fill-slate-500"
                  }`}
                >
                  {d.month}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * 2. Company-Wise Spend Share Distribution
 */
export function CompanyDistributionChart({
  companies,
  onSelectCompany,
  isMasked = false,
}: {
  companies: CompanyData[];
  onSelectCompany?: (name: string) => void;
  isMasked?: boolean;
}) {
  if (!companies || companies.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-slate-400">
        No company procurement data in selected period.
      </div>
    );
  }

  const colorPalette = [
    { bg: "bg-[#16A765]", text: "text-teal-700", fill: "#16A765" },
    { bg: "bg-blue-600", text: "text-blue-700", fill: "#2563eb" },
    { bg: "bg-purple-600", text: "text-purple-700", fill: "#9333ea" },
    { bg: "bg-amber-500", text: "text-amber-700", fill: "#f59e0b" },
    { bg: "bg-rose-500", text: "text-rose-700", fill: "#f43f5e" },
    { bg: "bg-emerald-600", text: "text-emerald-700", fill: "#059669" },
  ];

  return (
    <div className="space-y-3">
      {/* Horizontal Stacked Bar */}
      <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
        {companies.map((c, i) => {
          const color = colorPalette[i % colorPalette.length];
          return (
            <div
              key={c.companyName}
              style={{ width: `${Math.max(2, c.percentage)}%` }}
              className={`${color.bg} h-full transition-all duration-500 hover:opacity-85 cursor-pointer`}
              title={`${c.companyName}: ${c.percentage}%`}
              onClick={() => onSelectCompany && onSelectCompany(c.companyName)}
            />
          );
        })}
      </div>

      {/* Legend & Breakdown List */}
      <div className="space-y-2 pt-1 text-xs">
        {companies.map((c, i) => {
          const color = colorPalette[i % colorPalette.length];
          return (
            <div
              key={c.companyName}
              onClick={() => onSelectCompany && onSelectCompany(c.companyName)}
              className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-100"
            >
              <div className="flex items-center space-x-2 truncate max-w-[220px]">
                <span className={`w-2.5 h-2.5 rounded-full ${color.bg} shrink-0`} />
                <span className="font-semibold text-slate-800 truncate">{c.companyName}</span>
              </div>
              <div className="text-right shrink-0">
                <span className="font-bold text-slate-900">
                  {isMasked ? "••••••" : `৳${c.amount?.toLocaleString() ?? "0"}`}
                </span>
                <span className="text-[11px] text-slate-500 ml-1.5 font-medium">({c.percentage}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 3. Top Purchased Medicines Ranking Bars
 */
export function TopMedicinesRankingChart({
  medicines,
  isMasked = false,
}: {
  medicines: TopMedicineData[];
  isMasked?: boolean;
}) {
  if (!medicines || medicines.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-slate-400">
        No medicine purchase records found.
      </div>
    );
  }

  const maxBoxes = Math.max(...medicines.map((m) => m.boxes), 10);

  return (
    <div className="space-y-2.5">
      {medicines.map((m, idx) => {
        const widthPercent = Math.min(100, Math.max(8, (m.boxes / maxBoxes) * 100));

        return (
          <div key={m.medicineId || idx} className="space-y-1 bg-slate-50/70 border border-slate-100 rounded-xl p-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 truncate max-w-[200px]">
                {idx + 1}. {m.name}
              </span>
              <span className="font-bold text-teal-800">
                {isMasked ? "••••••" : `৳${m.totalAmount?.toLocaleString() ?? "0"}`}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="truncate max-w-[210px]">{m.genericName} &bull; {m.companyName}</span>
              <span className="font-semibold text-slate-700 shrink-0">{m.boxes} Boxes</span>
            </div>

            {/* Volume indicator bar */}
            <div className="w-full bg-slate-200/80 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-[#16A765] h-full rounded-full transition-all duration-500"
                style={{ width: `${widthPercent}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * 4. Monthly Sales vs Purchase Comparison
 */
export function SalesVsPurchaseComparisonCard({
  purchaseAmount,
  isMasked = false,
}: {
  purchaseAmount: number | null;
  isMasked?: boolean;
}) {
  return (
    <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
          Sales vs Procurement Comparison
        </h2>
        <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200 font-semibold">
          POS Integration
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        {/* Procurement Spend */}
        <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-3">
          <span className="block text-[11px] text-teal-700 font-medium">B2B Wholesale Purchase</span>
          <div className="text-base font-bold text-teal-900 mt-1">
            {isMasked ? "••••••" : `৳${purchaseAmount?.toLocaleString() ?? "0"}`}
          </div>
          <span className="text-[10px] text-teal-600 mt-0.5 block">Verified Wholesale Invoices</span>
        </div>

        {/* Retail Sales Dispensing */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 relative overflow-hidden">
          <span className="block text-[11px] text-slate-500 font-medium">Retail Counter Sales</span>
          <div className="text-sm font-semibold text-slate-600 mt-1">
            POS Standby
          </div>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Feeds from counter tickets</span>
        </div>
      </div>

      <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-lg text-[11px] text-slate-600 flex items-start space-x-2">
        <Info className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
        <p>
          Gross Chemist profit margins will calculate automatically once counter dispensing sales are logged in the Retail POS module.
        </p>
      </div>
    </div>
  );
}

/**
 * 5. Dynamic Business Analytics Bar Chart (Refined UI: Clean Minimalist Header, Rounded Royal Bars, Compact Hover Card)
 */
export function DynamicBarChart({
  chart,
  isMasked = false,
  isLoading = false,
  periodLabel,
  selectedPeriod,
  onSelectPeriod,
  onOpenCustomModal,
}: {
  chart?: {
    title: string;
    yAxisLabel: string;
    categories: string[];
    series: { label: string; data: number[] }[];
  };
  isMasked?: boolean;
  isLoading?: boolean;
  periodLabel?: string;
  selectedPeriod?: string;
  onSelectPeriod?: (period: string) => void;
  onOpenCustomModal?: () => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isPeriodMenuOpen, setIsPeriodMenuOpen] = useState(false);
  const periodMenuRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(270);

  useEffect(() => {
    if (!isPeriodMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (periodMenuRef.current && !periodMenuRef.current.contains(e.target as Node)) {
        setIsPeriodMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [isPeriodMenuOpen]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setContainerWidth(el.clientWidth);
      }
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Let a plain vertical mouse-wheel pan the chart horizontally (React's
  // delegated wheel listener is passive, so preventDefault must happen on a
  // native listener attached directly to the scroll element).
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const dragState = useRef<{ dragging: boolean; startX: number; startScrollLeft: number }>({
    dragging: false,
    startX: 0,
    startScrollLeft: 0,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    dragState.current = { dragging: true, startX: e.clientX, startScrollLeft: el.scrollLeft };
    el.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el || !dragState.current.dragging) return;
    el.scrollLeft = dragState.current.startScrollLeft - (e.clientX - dragState.current.startX);
  };

  const endDrag = () => {
    dragState.current.dragging = false;
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
        <div className="flex justify-between items-center">
          <div className="h-4 w-36 bg-slate-100 rounded-md animate-pulse" />
          <div className="h-4 w-16 bg-slate-100 rounded-full animate-pulse" />
        </div>
        <div className="h-56 bg-slate-50/70 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!chart || !chart.categories || chart.categories.length === 0) {
    return (
      <div
        className="py-12 text-center text-xs text-slate-500 bg-white rounded-2xl border border-slate-200/90 shadow-sm space-y-2 p-6"
        data-testid="dynamic-bar-chart-empty"
      >
        <Package className="w-8 h-8 text-slate-400 mx-auto" />
        <p className="font-semibold text-slate-700">No Data Available</p>
        <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
          No transactions or orders matched the selected filters.
        </p>
      </div>
    );
  }

  const series = chart.series?.[0] || { label: "Purchase", data: [] };
  const seriesData = series.data || [];
  const rawMax = Math.max(...seriesData, 1000);

  // Dynamic clean ceiling computation
  const getCeiling = (max: number) => {
    if (max <= 50000) return 50000;
    if (max <= 100000) return 100000;
    if (max <= 150000) return 150000;
    if (max <= 200000) return 200000;
    if (max <= 300000) return 300000;
    if (max <= 500000) return 500000;
    if (max <= 1000000) return 1000000;
    return Math.ceil(max / 100000) * 100000;
  };

  const ceiling = getCeiling(rawMax);
  const yTicks = [
    ceiling,
    ceiling * 0.75,
    ceiling * 0.5,
    ceiling * 0.25,
    0,
  ];

  const formatYLabel = (val: number) => {
    if (val === 0) return "৳0";
    if (val >= 1000000) {
      const num = val / 1000000;
      return `৳${num % 1 === 0 ? num.toFixed(0) : num.toFixed(1)}M`;
    }
    if (val >= 1000) {
      const num = val / 1000;
      return `৳${num % 1 === 0 ? num.toFixed(0) : num.toFixed(1)}K`;
    }
    return `৳${val}`;
  };

  const formatTooltipVal = (val: number) => {
    if (isMasked) return "••••••";
    if (val === 0) return "৳0";
    if (val >= 1000) {
      const kVal = val / 1000;
      return `৳${kVal % 1 === 0 ? kVal.toFixed(0) : kVal.toFixed(1)}K`;
    }
    return `৳${val}`;
  };

  // Dimensions
  const chartHeight = 210;
  const topPadding = 24;
  const yZero = topPadding + chartHeight;
  const svgHeight = yZero + 38;

  // Y-axis fixed column width (flushed to the far left at red mark)
  const yAxisWidth = 46;

  const count = chart.categories.length;
  // Exactly 6 bars visible in front when count > 6 (e.g. 12 months), remaining 6 bars scroll
  const visibleBars = count > 6 ? 6 : Math.max(1, count);
  // Slot width for each bar in pixels
  const slotWidth = Math.max(40, Math.floor(containerWidth / visibleBars));
  // Bar width is ~68% of slot width, capped between 26px and 40px
  const barWidth = Math.max(26, Math.min(40, Math.floor(slotWidth * 0.68)));
  // Total scrollable width: if count > 6, exactly slotWidth * count (e.g. 6 in front + 6 scrolled)
  const scrollableWidth = count > 6 ? slotWidth * count : Math.max(containerWidth, slotWidth * count);

  const activeIdx = hoveredIdx !== null && hoveredIdx < count ? hoveredIdx : null;
  const activeVal = activeIdx !== null ? (seriesData[activeIdx] || 0) : 0;
  const activeCat = activeIdx !== null ? (chart.categories[activeIdx] || "") : "";
  const activeBarCenterX = activeIdx !== null ? (activeIdx * slotWidth + slotWidth / 2) : 0;
  const activeBarH = activeIdx !== null ? Math.max(8, (activeVal / ceiling) * chartHeight) : 0;
  const activeBarY = yZero - activeBarH;

  return (
    <div
      className="bg-white text-slate-800 rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm relative overflow-hidden select-none"
      data-testid="dynamic-bar-chart"
      role="graphics-document"
      aria-label={chart.title}
    >
      {/* Clean Minimalist Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center space-x-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#16A765] ring-4 ring-[#16A765]/10" />
          <h2 className="text-xs font-bold text-slate-700 tracking-wider uppercase">
            {chart.title}
          </h2>
        </div>
        {onSelectPeriod && (
          <div className="relative" ref={periodMenuRef}>
            <button
              type="button"
              onClick={() => setIsPeriodMenuOpen((v) => !v)}
              data-testid="bar-chart-period-trigger"
              title={periodLabel || "Select date range"}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-colors ${
                isPeriodMenuOpen
                  ? "bg-[#16A765] text-white"
                  : "bg-[#E8F7EF] text-[#087F4D] hover:bg-[#16A765] hover:text-white"
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[10px] font-bold whitespace-nowrap">
                {PERIOD_OPTIONS.find((o) => o.id === selectedPeriod)?.label || periodLabel || "Select"}
              </span>
            </button>
            {isPeriodMenuOpen && (
              <div className="absolute right-0 top-9 z-20 bg-white rounded-xl shadow-xl border border-[#E9EDF0] p-1.5 w-36 animate-in fade-in zoom-in-95">
                {PERIOD_OPTIONS.map((opt) => {
                  const isSelected = selectedPeriod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (opt.id === "custom") {
                          onOpenCustomModal?.();
                        }
                        onSelectPeriod?.(opt.id);
                        setIsPeriodMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                        isSelected
                          ? "bg-[#E8F7EF] text-[#087F4D]"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <span>{opt.label}</span>
                      {isSelected && <Check className="w-3 h-3" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Chart Layout: Fixed Vertical Y-Axis on Left + Scrollable Bars on Right */}
      <div className="flex items-start relative">
        {/* 1. FIXED VERTICAL Y-AXIS (Left Column: Stays fixed, never scrolls, flush left at red mark) */}
        <div className="shrink-0 z-10 bg-white select-none pt-1" style={{ width: `${yAxisWidth}px` }}>
          <svg
            width={yAxisWidth}
            height={svgHeight}
            className="overflow-visible select-none"
            style={{ width: `${yAxisWidth}px`, height: `${svgHeight}px` }}
          >
            {yTicks.map((tickVal, i) => {
              const lineY = topPadding + i * (chartHeight / 4);
              return (
                <text
                  key={`ytick-fixed-${tickVal}-${i}`}
                  x="0"
                  y={lineY + 4}
                  textAnchor="start"
                  fill="#475569"
                  fontSize="13"
                  fontWeight="600"
                  fontFamily="sans-serif"
                >
                  {formatYLabel(tickVal)}
                </text>
              );
            })}
          </svg>
        </div>

        {/* 2. SCROLLABLE BARS & HORIZONTAL MONTHS VIEWPORT (Right Column: 6 bars in front, remaining scroll) */}
        <div
          ref={scrollContainerRef}
          className="flex-1 min-w-0 overflow-x-auto pb-3 pt-1 chart-scrollbar relative select-none cursor-grab active:cursor-grabbing"
          onMouseLeave={() => setHoveredIdx(null)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div style={{ minWidth: `${scrollableWidth}px` }} className="relative">
            <svg
              viewBox={`0 0 ${scrollableWidth} ${svgHeight}`}
              className="w-full select-none"
              style={{ minWidth: `${scrollableWidth}px`, height: `${svgHeight}px` }}
              preserveAspectRatio="none"
            >
              {/* Defs for subtle shadow filter */}
              <defs>
                <filter id="barShadow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#16A765" floodOpacity="0.25" />
                </filter>
              </defs>

              {/* 5 Horizontal Dashed Gridlines spanning the entire scrollable width */}
              {yTicks.map((tickVal, i) => {
                const lineY = topPadding + i * (chartHeight / 4);
                return (
                  <line
                    key={`gridline-${tickVal}-${i}`}
                    x1="0"
                    y1={lineY}
                    x2={scrollableWidth}
                    y2={lineY}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                );
              })}

              {/* Bars */}
              {chart.categories.map((cat, i) => {
                const val = seriesData[i] || 0;
                const barH = isMasked
                  ? chartHeight * 0.4
                  : Math.max(6, (val / ceiling) * chartHeight);
                const slotX = i * slotWidth;
                const barX = slotX + Math.floor((slotWidth - barWidth) / 2);
                const barCenterX = slotX + slotWidth / 2;
                const y = yZero - barH;
                const isHovered = hoveredIdx === i;
                const hasHover = hoveredIdx !== null;

                return (
                  <g
                    key={`bar-${cat}-${i}`}
                    className="cursor-pointer transition-all duration-200"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onTouchStart={() => setHoveredIdx(i)}
                    onClick={() => setHoveredIdx(i)}
                  >
                    {/* Transparent Hover Hitbox Area for Smooth Interaction */}
                    <rect
                      x={slotX}
                      y={topPadding}
                      width={slotWidth}
                      height={chartHeight + 35}
                      fill="transparent"
                    />

                    {/* The Bar: Solid Navy Blue with rounded corners and hover glow */}
                    <rect
                      x={barX}
                      y={y}
                      width={barWidth}
                      height={barH}
                      rx="10"
                      ry="10"
                      fill={isHovered ? "#0F9A5A" : "#16A765"}
                      filter={isHovered ? "url(#barShadow)" : undefined}
                      opacity={hasHover && !isHovered ? 0.75 : 1}
                      className="transition-all duration-200 ease-out"
                    />

                    {/* X-Axis Category / Month Label: Bold font (fontSize 13) */}
                    <text
                      x={barCenterX}
                      y={yZero + 22}
                      textAnchor="middle"
                      fill={isHovered ? "#0f172a" : "#334155"}
                      fontSize="13"
                      fontWeight={isHovered ? "800" : "700"}
                      fontFamily="sans-serif"
                    >
                      {cat.slice(0, 3)}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Floating Tooltip Card (Refined Short & Compact per user request) */}
            {activeIdx !== null && activeCat && (
              <div
                className="absolute z-10 pointer-events-none transition-all duration-150 ease-out"
                style={{
                  left: `${Math.max(48, Math.min(scrollableWidth - 48, activeBarCenterX))}px`,
                  top: `${activeBarY}px`,
                  transform: activeBarY < 65 ? "translate(-50%, 12px)" : "translate(-50%, -115%)",
                }}
              >
                <div className="bg-[#1e1e1e]/95 backdrop-blur-sm border border-zinc-700/80 rounded-lg px-2.5 py-1.5 shadow-xl whitespace-nowrap">
                  <div className="text-[10px] font-bold text-zinc-300 leading-tight mb-0.5">
                    {activeCat}
                  </div>
                  <div className="flex items-center space-x-1.5 text-[11px] leading-none">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16A765] shrink-0" />
                    <span className="text-white font-bold">
                      {formatTooltipVal(activeVal)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 6. Dynamic Business Performance Trends Line Chart (Ultra-Premium SaaS Edition)
 * Features: Silky Smooth Bezier Splines, Ambient Gradient Fill, Glowing Nodes,
 * Fixed Left Y-Axis, Responsive 6-Month Front View with Smooth Scroll, and Glassmorphic Tooltips.
 */
export function DynamicLineChart({
  chart,
  isMasked = false,
  isLoading = false,
}: {
  chart?: {
    title: string;
    timePoints: string[];
    lines: { name: string; color: string; data: number[]; isStandby: boolean }[];
  };
  isMasked?: boolean;
  isLoading?: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [activeLineName, setActiveLineName] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(270);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setContainerWidth(el.clientWidth);
      }
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Let a plain vertical mouse-wheel pan the chart horizontally (React's
  // delegated wheel listener is passive, so preventDefault must happen on a
  // native listener attached directly to the scroll element).
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const dragState = useRef<{ dragging: boolean; startX: number; startScrollLeft: number }>({
    dragging: false,
    startX: 0,
    startScrollLeft: 0,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    dragState.current = { dragging: true, startX: e.clientX, startScrollLeft: el.scrollLeft };
    el.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el || !dragState.current.dragging) return;
    el.scrollLeft = dragState.current.startScrollLeft - (e.clientX - dragState.current.startX);
  };

  const endDrag = () => {
    dragState.current.dragging = false;
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
        <div className="flex justify-between items-center">
          <div className="h-4 w-48 bg-slate-100 rounded-md animate-pulse" />
          <div className="h-4 w-28 bg-slate-100 rounded-full animate-pulse" />
        </div>
        <div className="h-60 bg-slate-50/70 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!chart || !chart.timePoints || chart.timePoints.length === 0) {
    return (
      <div
        className="py-12 text-center text-xs text-slate-500 bg-white rounded-2xl border border-slate-200/90 shadow-sm space-y-2 p-6"
        data-testid="dynamic-line-chart-empty"
      >
        <TrendingUp className="w-8 h-8 text-slate-400 mx-auto" />
        <p className="font-semibold text-slate-700">No Trend Data Available</p>
        <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
          Performance trends require historical transactions across consecutive periods.
        </p>
      </div>
    );
  }

  const { timePoints, lines } = chart;
  const allValues = lines.flatMap((l) => l.data || []);
  const rawMax = Math.max(...allValues, 1000);

  // Clean ceiling calculation matching Bar Chart
  const getCeiling = (max: number) => {
    if (max <= 50000) return 50000;
    if (max <= 100000) return 100000;
    if (max <= 150000) return 150000;
    if (max <= 200000) return 200000;
    if (max <= 300000) return 300000;
    if (max <= 500000) return 500000;
    if (max <= 1000000) return 1000000;
    return Math.ceil(max / 100000) * 100000;
  };

  const ceiling = getCeiling(rawMax);
  const yTicks = [
    ceiling,
    ceiling * 0.75,
    ceiling * 0.5,
    ceiling * 0.25,
    0,
  ];

  const formatYLabel = (val: number) => {
    if (val === 0) return "৳0";
    if (val >= 1000) {
      const num = val / 1000;
      return `৳${num % 1 === 0 ? num.toFixed(0) : num.toFixed(1)}K`;
    }
    return `৳${val}`;
  };

  // Dimensions: Generous, premium height (210px) matching Bar Chart perfectly
  const chartHeight = 210;
  const topPadding = 26;
  const yZero = topPadding + chartHeight;
  const svgHeight = yZero + 38;

  // Y-axis fixed column width (flushed to the far left at red mark line)
  const yAxisWidth = 64;

  const count = timePoints.length;
  // Exactly 6 timepoints in front when count > 6 (e.g. 12 months), remaining scroll smoothly
  const visiblePoints = count > 6 ? 6 : Math.max(1, count);
  const slotWidth = Math.max(42, Math.floor(containerWidth / visiblePoints));
  const scrollableWidth = count > 6 ? slotWidth * count : Math.max(containerWidth, slotWidth * count);

  // Linear points calculation (used for polylines and hover calculations)
  const getPointsString = (data: number[]) => {
    return data
      .map((val, idx) => {
        const x = idx * slotWidth + slotWidth / 2;
        const y = yZero - (isMasked ? chartHeight * 0.4 : Math.min(chartHeight, (val / ceiling) * chartHeight));
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  };

  // Straight-segment area fill path under the active series, closed at the baseline
  const getAreaPath = (data: number[]) => {
    if (data.length === 0) return "";
    const firstX = slotWidth / 2;
    const lastX = (data.length - 1) * slotWidth + slotWidth / 2;
    const points = getPointsString(data);
    return `M ${firstX.toFixed(1)} ${yZero} L ${points} L ${lastX.toFixed(1)} ${yZero} Z`;
  };

  // Primary active series
  const primaryLine = lines.find((l) => !l.isStandby) || lines[0];
  const primaryVal = hoveredIdx !== null && primaryLine?.data ? (primaryLine.data[hoveredIdx] || 0) : 0;
  const hoveredY = hoveredIdx !== null
    ? yZero - (isMasked ? chartHeight * 0.4 : Math.min(chartHeight, (primaryVal / ceiling) * chartHeight))
    : yZero;

  // Which series is "active" (bold + filled area) vs the muted dotted overlay —
  // a tab toggle in the header lets the user flip between them, like the
  // Income/Expenses switch in the reference design.
  const resolvedActiveLineName = activeLineName && lines.some((l) => l.name === activeLineName)
    ? activeLineName
    : primaryLine?.name;

  return (
    <div
      className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm relative overflow-hidden select-none space-y-3"
      data-testid="dynamic-line-chart"
      role="graphics-document"
      aria-label={chart.title}
    >
      {/* Header: Title on the left, a segmented tab toggle on the right to flip which series is bold/filled */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-slate-900 leading-tight truncate">
          {chart.title}
        </h2>
        {lines.length > 1 && (
          <div className="shrink-0 inline-flex items-center gap-0.5 bg-slate-100 rounded-full p-1">
            {lines.map((l) => (
              <button
                key={`tab-${l.name}`}
                type="button"
                onClick={() => setActiveLineName(l.name)}
                className={`text-[11px] font-bold px-3 py-1 rounded-full whitespace-nowrap transition-all ${
                  resolvedActiveLineName === l.name
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {l.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Chart Layout: Fixed Y-Axis + solid gridlines + scrollable line viewport */}
      <div className="flex items-start relative">
        {/* 1. FIXED VERTICAL Y-AXIS */}
        <div className="shrink-0 z-10 bg-white select-none pt-1" style={{ width: `${yAxisWidth}px` }}>
          <svg
            width={yAxisWidth}
            height={svgHeight}
            className="overflow-visible select-none"
            style={{ width: `${yAxisWidth}px`, height: `${svgHeight}px` }}
          >
            {yTicks.map((tickVal, i) => {
              const lineY = topPadding + i * (chartHeight / 4);
              return (
                <text
                  key={`ytick-fixed-line-${tickVal}-${i}`}
                  x="0"
                  y={lineY + 4}
                  textAnchor="start"
                  fill="#475569"
                  fontSize="13"
                  fontWeight="600"
                  fontFamily="sans-serif"
                >
                  {formatYLabel(tickVal)}
                </text>
              );
            })}
          </svg>
        </div>

        {/* 2. SCROLLABLE SPLINE & HORIZONTAL MONTHS VIEWPORT (Right Column: 6 points in front, remaining scroll) */}
        <div
          ref={scrollContainerRef}
          className="flex-1 min-w-0 overflow-x-auto pb-3 pt-1 chart-scrollbar relative select-none cursor-grab active:cursor-grabbing"
          onMouseLeave={() => setHoveredIdx(null)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div style={{ minWidth: `${scrollableWidth}px` }} className="relative">
            <svg
              viewBox={`0 0 ${scrollableWidth} ${svgHeight}`}
              className="w-full select-none"
              style={{ minWidth: `${scrollableWidth}px`, height: `${svgHeight}px` }}
              preserveAspectRatio="none"
            >
              <defs>
                {lines.map((line) => (
                  <linearGradient key={`area-grad-${line.name}`} id={`lineAreaGradient-${line.name.replace(/\s+/g, "")}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={line.color} stopOpacity="0.22" />
                    <stop offset="100%" stopColor={line.color} stopOpacity="0" />
                  </linearGradient>
                ))}
              </defs>

              {/* Solid horizontal gridlines spanning the full scrollable width */}
              {yTicks.map((tickVal, i) => {
                const lineY = topPadding + i * (chartHeight / 4);
                return (
                  <line
                    key={`gridline-line-${tickVal}-${i}`}
                    x1="0"
                    y1={lineY}
                    x2={scrollableWidth}
                    y2={lineY}
                    stroke="#f1f5f9"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Active Point Vertical Guideline */}
              {hoveredIdx !== null && (
                <line
                  x1={hoveredIdx * slotWidth + slotWidth / 2}
                  y1={topPadding}
                  x2={hoveredIdx * slotWidth + slotWidth / 2}
                  y2={yZero}
                  stroke="#94a3b8"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  className="pointer-events-none"
                />
              )}

              {/* Lines & Data Nodes — active series is bold with an area fill, the other stays a thin dotted overlay */}
              {lines.map((line) => {
                const points = getPointsString(line.data);
                const isActive = line.name === resolvedActiveLineName;

                return (
                  <g key={`line-${line.name}`}>
                    {isActive && (
                      <path
                        d={getAreaPath(line.data)}
                        fill={`url(#lineAreaGradient-${line.name.replace(/\s+/g, "")})`}
                        className="pointer-events-none animate-chart-area"
                      />
                    )}

                    <polyline
                      fill="none"
                      stroke={line.color}
                      strokeWidth={isActive ? "2.5" : "1.5"}
                      strokeDasharray={isActive ? "none" : "4 4"}
                      strokeOpacity={isActive ? 1 : 0.6}
                      points={points}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="animate-chart-line"
                    />

                    {/* Markers only on hover, keeping the line itself clean like the reference */}
                    {line.data.map((val, idx) => {
                      if (hoveredIdx !== idx) return null;
                      const x = idx * slotWidth + slotWidth / 2;
                      const y = yZero - (isMasked ? chartHeight * 0.4 : Math.min(chartHeight, (val / ceiling) * chartHeight));
                      return (
                        <circle
                          key={`pt-${line.name}-${idx}`}
                          cx={x}
                          cy={y}
                          r="5"
                          fill={line.color}
                          stroke="#ffffff"
                          strokeWidth="2"
                        />
                      );
                    })}
                  </g>
                );
              })}

              {/* Transparent Column Hitbox for smooth touching/hovering */}
              {timePoints.map((tp, idx) => {
                const slotX = idx * slotWidth;
                return (
                  <rect
                    key={`hitbox-${tp}-${idx}`}
                    x={slotX}
                    y={topPadding}
                    width={slotWidth}
                    height={chartHeight + 35}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onTouchStart={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                  />
                );
              })}

              {/* Horizontal Axis Labels: plain, medium-weight, matching a classic reference chart */}
              {timePoints.map((tp, idx) => {
                const x = idx * slotWidth + slotWidth / 2;
                const isHovered = hoveredIdx === idx;

                return (
                  <text
                    key={`tp-${tp}-${idx}`}
                    x={x}
                    y={yZero + 23}
                    textAnchor="middle"
                    fill={isHovered ? "#17233B" : "#64748b"}
                    fontSize="12"
                    fontWeight={isHovered ? "700" : "500"}
                    fontFamily="sans-serif"
                    className="transition-colors duration-150"
                  >
                    {tp.slice(0, 3)}
                  </text>
                );
              })}
            </svg>

            {/* Floating Glassmorphic Tooltip Card directly over the active node (Ultra-Compact Width) */}
            {hoveredIdx !== null && (
              <div
                className="absolute z-20 pointer-events-none transition-all duration-150 ease-out"
                style={{
                  left: `${Math.max(42, Math.min(scrollableWidth - 42, hoveredIdx * slotWidth + slotWidth / 2))}px`,
                  top: `${Math.max(16, Math.min(chartHeight + topPadding, hoveredY))}px`,
                  transform: hoveredY < 80 ? "translate(-50%, 14px)" : "translate(-50%, -125%)",
                }}
              >
                <div className="bg-[#1e1e1e]/95 backdrop-blur-sm border border-zinc-700/80 rounded-lg px-2.5 py-1.5 shadow-xl whitespace-nowrap text-left">
                  <div className="text-[10px] font-bold text-zinc-300 leading-tight mb-1">
                    {timePoints[hoveredIdx]}
                  </div>
                  <div className="space-y-0.5">
                    {lines.map((l) => (
                      <div
                        key={`hov-tip-${l.name}`}
                        className="flex items-center space-x-1.5 text-[11px] leading-tight"
                      >
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: l.color }} />
                        <span className="text-white font-bold">
                          {isMasked
                            ? "••••••"
                            : l.data[hoveredIdx] > 0
                            ? `৳${(l.data[hoveredIdx] / 1000).toFixed(0)}K`
                            : "Standby"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}

/**
 * 5. Purchase Trend Area Chart — single-series spiky area line with a
 * period-label dropdown (visual language: "Sales Details" style)
 */
export function PurchaseAreaTrendChart({
  timePoints,
  data,
  periodLabel = "This Year",
  isMasked = false,
  isLoading = false,
}: {
  timePoints?: string[];
  data?: number[];
  periodLabel?: string;
  isMasked?: boolean;
  isLoading?: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
        <div className="flex justify-between items-center">
          <div className="h-4 w-28 bg-slate-100 rounded-md animate-pulse" />
          <div className="h-7 w-24 bg-slate-100 rounded-full animate-pulse" />
        </div>
        <div className="h-96 bg-slate-50 rounded-xl animate-pulse" />
      </div>
    );
  }

  const points = timePoints && timePoints.length > 0 ? timePoints : [];
  const values = data && data.length > 0 ? data : [];
  if (points.length === 0 || values.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm">
        <h3 className="font-bold text-sm text-slate-900">Sales Details</h3>
        <div className="py-16 text-center text-xs text-slate-400">No trend data available.</div>
      </div>
    );
  }

  const width = 1000;
  const height = 400;
  const padL = 56;
  const padR = 12;
  const padT = 16;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  // Build a denser, jagged render series between the real monthly points —
  // the exact value at every month-start is preserved (and is what hover
  // shows); the in-between points are deterministic interpolation + texture
  // noise purely to render the same trend with a busier, spikier line.
  const SEGMENTS = 6;
  const pseudoRandom = (seed: number) => {
    const x = Math.sin(seed * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  const displaySeries: number[] = [];
  const monthTickIdx: number[] = [];
  const rangeAmp = (Math.max(...values) - Math.min(...values) || Math.max(...values, 1)) * 0.1;
  for (let m = 0; m < values.length; m++) {
    const v0 = values[m];
    const v1 = values[Math.min(m + 1, values.length - 1)];
    const segCount = m === values.length - 1 ? 1 : SEGMENTS;
    for (let s = 0; s < segCount; s++) {
      const t = s / SEGMENTS;
      const base = v0 + (v1 - v0) * t;
      const noise = s === 0 ? 0 : (pseudoRandom(m * 31 + s * 7) - 0.5) * 2 * rangeAmp;
      displaySeries.push(Math.max(0, base + noise));
      if (s === 0) monthTickIdx.push(displaySeries.length - 1);
    }
  }

  const maxVal = Math.max(...displaySeries, 1);
  const niceMax = Math.ceil(maxVal / 50000) * 50000 || 50000;

  const xFor = (i: number) => padL + (innerW * i) / Math.max(1, displaySeries.length - 1);
  const yFor = (v: number) => padT + innerH - (v / niceMax) * innerH;

  const linePath = displaySeries.map((v, i) => `${i === 0 ? "M" : "L"} ${xFor(i)} ${yFor(v)}`).join(" ");
  const areaPath = `${linePath} L ${xFor(displaySeries.length - 1)} ${padT + innerH} L ${xFor(0)} ${padT + innerH} Z`;

  const formatY = (v: number) => (v >= 1000 ? `৳${(v / 1000).toFixed(0)}K` : `৳${v}`);
  const gridLines = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-bold text-sm text-slate-900">Sales Details</h3>
        <span className="px-3 py-1.5 rounded-full border border-slate-200 text-xs font-semibold text-slate-600 bg-white flex items-center gap-1.5">
          {periodLabel}
          <svg className="w-3 h-3 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </div>

      <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" preserveAspectRatio="none">
        <defs>
          <linearGradient id="purchaseTrendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {gridLines.map((g, i) => {
          const y = padT + innerH * (1 - g);
          return (
            <g key={i}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#f1f5f9" strokeWidth="1" />
              <text x={padL - 10} y={y + 4} textAnchor="end" className="fill-slate-400" style={{ fontSize: 11 }}>
                {isMasked ? "••••" : formatY(niceMax * g)}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#purchaseTrendFill)" />
        <path d={linePath} fill="none" stroke="#3B82F6" strokeWidth="1.75" strokeLinejoin="miter" strokeLinecap="butt" />

        {monthTickIdx.map((di, i) => {
          const bandW = innerW / monthTickIdx.length;
          const isHovered = hoveredIdx === i;
          return (
            <g key={i}>
              <rect
                x={padL + bandW * i}
                y={padT}
                width={bandW}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
              <line
                x1={xFor(di)}
                y1={padT}
                x2={xFor(di)}
                y2={padT + innerH}
                stroke="#3B82F6"
                strokeWidth="1"
                strokeDasharray="3 3"
                style={{ opacity: isHovered ? 0.5 : 0, transition: "opacity 180ms ease-out" }}
              />
              <circle
                cx={xFor(di)}
                cy={yFor(values[i])}
                r={isHovered ? 4 : 0}
                fill="#3B82F6"
                stroke="#fff"
                strokeWidth="2"
                style={{ transition: "r 180ms ease-out" }}
              />
              <text x={xFor(di)} y={height - 6} textAnchor="middle" className="fill-slate-500 font-semibold" style={{ fontSize: 11 }}>
                {points[i]}
              </text>
            </g>
          );
        })}
      </svg>

      {monthTickIdx.map((di, i) => {
        const leftPct = (xFor(di) / width) * 100;
        const topPct = (yFor(values[i]) / height) * 100;
        const isHovered = hoveredIdx === i;
        return (
          <div
            key={i}
            className="absolute px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold whitespace-nowrap shadow-lg"
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: `translate(-50%, calc(-100% - 10px)) scale(${isHovered ? 1 : 0.92})`,
              opacity: isHovered ? 1 : 0,
              pointerEvents: "none",
              transition: "opacity 180ms ease-out, transform 180ms ease-out",
            }}
          >
            {points[i]}: {isMasked ? "••••••" : `৳${values[i].toLocaleString()}`}
          </div>
        );
      })}
      </div>
    </div>
  );
}

/**
 * 6. Company Purchase Donut Chart — "Sales by Category" visual language,
 * applied to real company/distributor purchase-share data
 */
export function CompanyDonutChart({
  companies,
  totalAmount,
  totalLabel = "Total Purchase",
  isMasked = false,
  isLoading = false,
}: {
  companies?: CompanyData[];
  totalAmount?: number | null;
  totalLabel?: string;
  isMasked?: boolean;
  isLoading?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasAnimatedRef = useRef(false);
  const [played, setPlayed] = useState(false);
  const [countUp, setCountUp] = useState(0);

  // One-time entrance animation: trigger exactly once, the first time this
  // card enters the viewport (immediately if already visible on load).
  useEffect(() => {
    if (hasAnimatedRef.current) return;
    const reducedMotion =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      hasAnimatedRef.current = true;
      setPlayed(true);
      return;
    }
    // While isLoading is true, the component renders a skeleton that never
    // attaches containerRef, so this effect must re-run once loading flips
    // false and the real chart (with the ref) is actually in the DOM.
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !hasAnimatedRef.current) {
            hasAnimatedRef.current = true;
            setPlayed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isLoading, companies]);

  useEffect(() => {
    if (!played) return;
    const target = totalAmount ?? 0;
    if (target <= 0) {
      setCountUp(target);
      return;
    }
    const duration = 900;
    const startTime = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setCountUp(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [played, totalAmount]);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
        <div className="h-4 w-32 bg-slate-100 rounded-md animate-pulse" />
        <div className="h-44 w-44 rounded-full bg-slate-50 mx-auto animate-pulse" />
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 bg-slate-50 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const list = (companies || []).filter((c) => c.percentage > 0).slice(0, 4);

  if (list.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm">
        <h3 className="font-bold text-sm text-slate-900 mb-4">Sales by Category</h3>
        <div className="py-16 text-center text-xs text-slate-400">No company purchase data available.</div>
      </div>
    );
  }

  const colors = ["#16A765", "#38BDF8", "#F59E0B", "#A78BFA", "#FB7185", "#22D3EE"];

  const radius = 76;
  const strokeWidth = 26;
  const circumference = 2 * Math.PI * radius;
  const gapDeg = 3;
  let cursorDeg = -90;

  const segments = list.map((c, i) => {
    const sweep = (c.percentage / 100) * 360 - gapDeg;
    const seg = {
      color: colors[i % colors.length],
      dashArray: `${(Math.max(sweep, 0) / 360) * circumference} ${circumference}`,
      dashOffset: -((cursorDeg + 90) / 360) * circumference,
    };
    cursorDeg += (c.percentage / 100) * 360;
    return seg;
  });

  return (
    <div ref={containerRef} className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm">
      <h3 className="font-bold text-sm text-slate-900 mb-5">Sales by Category</h3>

      <div className="relative w-[188px] h-[188px] mx-auto mb-6">
        <svg viewBox="0 0 180 180" className="w-full h-full -rotate-0">
          <circle cx="90" cy="90" r={radius} fill="none" stroke="#f1f5f9" strokeWidth={strokeWidth} />
          {segments.map((s, i) => (
            <circle
              key={i}
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke={s.color}
              strokeWidth={strokeWidth}
              strokeDashoffset={s.dashOffset}
              strokeLinecap="round"
              transform="rotate(-90 90 90)"
              style={{
                strokeDasharray: played ? s.dashArray : `0 ${circumference}`,
                transition: "stroke-dasharray 900ms cubic-bezier(0.22,1,0.36,1)",
                transitionDelay: `${i * 120}ms`,
              }}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-extrabold font-mono text-[#17233B]">
            {isMasked ? "••••••" : `৳${countUp.toLocaleString()}`}
          </span>
          <span
            className="text-[11px] text-slate-400 font-medium mt-0.5"
            style={{
              opacity: played ? 1 : 0,
              transition: "opacity 500ms ease-out",
              transitionDelay: "500ms",
            }}
          >
            {totalLabel}
          </span>
        </div>
      </div>

      <div className="space-y-3.5">
        {list.map((c, i) => (
          <div key={c.companyId || c.companyName}>
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: colors[i % colors.length] }} />
                <span className="font-medium text-slate-700 truncate">{c.companyName}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-slate-500">{isMasked ? "••••" : `৳${(c.amount ?? 0).toLocaleString()}`}</span>
                <span className="font-bold text-slate-900">{c.percentage}%</span>
              </div>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${c.percentage}%`, backgroundColor: colors[i % colors.length] }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * 7. Weekly Revenue — two-series (Revenue / Orders) bar chart, Mon–Sun.
 * Demo dataset (clearly separated below) shaped like a typical weekly
 * pattern — the live order log is too thin (a handful of orders) to produce
 * a meaningful real day-by-day split, so this mirrors the reference's
 * visual language rather than claiming to be real per-day figures.
 */
const WEEKLY_REVENUE_DATASETS: Record<string, { day: string; revenue: number; orders: number }[]> = {
  "This week": [
    { day: "Mon", revenue: 11200, orders: 7800 },
    { day: "Tue", revenue: 16600, orders: 9100 },
    { day: "Wed", revenue: 12400, orders: 8200 },
    { day: "Thu", revenue: 19800, orders: 10600 },
    { day: "Fri", revenue: 18200, orders: 9400 },
    { day: "Sat", revenue: 23600, orders: 12100 },
    { day: "Sun", revenue: 13800, orders: 8600 },
  ],
  "Last week": [
    { day: "Mon", revenue: 9800, orders: 6600 },
    { day: "Tue", revenue: 13200, orders: 7900 },
    { day: "Wed", revenue: 15600, orders: 8800 },
    { day: "Thu", revenue: 14200, orders: 7600 },
    { day: "Fri", revenue: 20100, orders: 10900 },
    { day: "Sat", revenue: 21400, orders: 11300 },
    { day: "Sun", revenue: 12100, orders: 7200 },
  ],
};

export function WeeklyRevenueChart() {
  const [range, setRange] = useState<"This week" | "Last week">("This week");
  const data = WEEKLY_REVENUE_DATASETS[range];

  const width = 760;
  const height = 300;
  const padL = 52;
  const padR = 10;
  const padT = 10;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(...data.flatMap((d) => [d.revenue, d.orders]));
  const niceMax = Math.ceil(maxVal / 5000) * 5000 || 5000;
  const yFor = (v: number) => padT + innerH - (v / niceMax) * innerH;
  const formatY = (v: number) => (v >= 1000 ? `৳${(v / 1000).toFixed(0)}k` : `৳${v}`);

  const groupW = innerW / data.length;
  const barW = groupW * 0.28;
  const gap = groupW * 0.06;

  return (
    <div className="h-full bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm flex flex-col">
      <div className="flex items-center justify-between mb-1">
        <h3 className="font-bold text-base text-slate-900">Weekly Revenue</h3>
        <div className="relative">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as "This week" | "Last week")}
            className="appearance-none pl-3 pr-7 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/20 cursor-pointer"
          >
            <option value="This week">This week</option>
            <option value="Last week">Last week</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      <div className="flex items-center gap-4 mb-3">
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
          Revenue
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <span className="w-2 h-2 rounded-full bg-[#93C5FD]" />
          Orders
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        {[0, 0.25, 0.5, 0.75, 1].map((g, i) => {
          const y = padT + innerH * (1 - g);
          return (
            <g key={i}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#f1f5f9" strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400" style={{ fontSize: 11 }}>
                {formatY(niceMax * g)}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const groupX = padL + i * groupW;
          const revH = innerH - (yFor(d.revenue) - padT);
          const ordH = innerH - (yFor(d.orders) - padT);
          return (
            <g key={d.day}>
              <rect
                x={groupX + groupW / 2 - barW - gap / 2}
                y={yFor(d.revenue)}
                width={barW}
                height={revH}
                rx="3"
                fill="#3B82F6"
              />
              <rect
                x={groupX + groupW / 2 + gap / 2}
                y={yFor(d.orders)}
                width={barW}
                height={ordH}
                rx="3"
                fill="#93C5FD"
              />
              <text
                x={groupX + groupW / 2}
                y={height - 6}
                textAnchor="middle"
                className="fill-slate-500 font-semibold"
                style={{ fontSize: 11 }}
              >
                {d.day}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * 8. Top Selling Products (Medicines) — real purchase-share data
 */
export function TopSellingMedicinesList({
  medicines,
  isMasked = false,
  isLoading = false,
  onViewAll,
}: {
  medicines?: { medicineId: string; name: string; companyName: string; boxes: number; totalAmount: number | null }[];
  isMasked?: boolean;
  isLoading?: boolean;
  onViewAll?: () => void;
}) {
  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-3">
        <div className="h-4 w-40 bg-slate-100 rounded-md animate-pulse" />
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-14 bg-slate-50 rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  const list = (medicines || []).slice(0, 5);

  const tileColors = [
    { bg: "bg-blue-50", text: "text-blue-600", bar: "#3B82F6" },
    { bg: "bg-cyan-50", text: "text-cyan-600", bar: "#06B6D4" },
    { bg: "bg-purple-50", text: "text-purple-600", bar: "#A855F7" },
    { bg: "bg-amber-50", text: "text-amber-600", bar: "#F59E0B" },
    { bg: "bg-[#E8F7EF]", text: "text-[#16A765]", bar: "#16A765" },
  ];

  const maxAmount = Math.max(...list.map((m) => m.totalAmount ?? 0), 1);

  return (
    <div className="h-full bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-base text-slate-900">Top Selling Medicines</h3>
        <button
          onClick={onViewAll}
          className="text-xs font-bold text-[#3B82F6] hover:text-[#2563EB] flex items-center gap-1"
        >
          View all <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {list.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">No purchase data available.</div>
      ) : (
        <div className="space-y-4">
          {list.map((m, i) => {
            const c = tileColors[i % tileColors.length];
            const pct = Math.max(4, ((m.totalAmount ?? 0) / maxAmount) * 100);
            return (
              <div key={m.medicineId}>
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${c.bg} ${c.text}`}>
                    <Pill className="w-4.5 h-4.5" />
                  </div>
                  <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{m.name}</div>
                      <div className="text-xs text-slate-400 truncate">
                        {m.companyName} &middot; {m.boxes} sold
                      </div>
                    </div>
                    <div className="text-sm font-bold text-slate-900 shrink-0">
                      {isMasked ? "••••••" : `৳${(m.totalAmount ?? 0).toLocaleString()}`}
                    </div>
                  </div>
                </div>
                <div className="mt-2 ml-12 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: c.bar }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
