"use client";

import React, { useEffect, useRef } from "react";
import {
  Calendar,
  Layers,
  Building2,
  RotateCcw,
  Check,
  ChevronDown,
} from "lucide-react";

// Lets a plain vertical mouse-wheel (and click-drag) pan a horizontally
// scrolling pill row. React's delegated wheel listener is passive, so
// preventDefault must happen on a native listener attached directly to the
// scroll element — see DashboardCharts.tsx for the same pattern.
const DRAG_THRESHOLD_PX = 6;

function useHorizontalWheelScroll() {
  const ref = useRef<HTMLDivElement>(null);
  const dragState = useRef<{
    active: boolean;
    dragging: boolean;
    pointerId: number;
    startX: number;
    startScrollLeft: number;
  }>({
    active: false,
    dragging: false,
    pointerId: -1,
    startX: 0,
    startScrollLeft: 0,
  });

  useEffect(() => {
    const el = ref.current;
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

  // Only starts tracking on pointerdown; capture (and therefore scroll-drag)
  // only kicks in once the pointer actually moves past a small threshold, so
  // a plain tap/click still reaches the pill button underneath normally.
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    dragState.current = {
      active: true,
      dragging: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    const state = dragState.current;
    if (!el || !state.active) return;
    const delta = e.clientX - state.startX;
    if (!state.dragging) {
      if (Math.abs(delta) < DRAG_THRESHOLD_PX) return;
      state.dragging = true;
      el.setPointerCapture(state.pointerId);
    }
    el.scrollLeft = state.startScrollLeft - delta;
  };

  const endDrag = () => {
    dragState.current.active = false;
    dragState.current.dragging = false;
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragState.current.dragging) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return { ref, handlePointerDown, handlePointerMove, endDrag, handleClickCapture };
}

export const TOP_45_COMPANIES = [
  "Square Pharmaceuticals PLC",
  "Incepta Pharmaceuticals Ltd.",
  "Opsonin Pharma Limited",
  "Drug International Ltd.",
  "Advanced Chemical Industries PLC.",
  "Renata PLC",
  "The ACME Laboratories Ltd.",
  "Beximco Pharmaceuticals Ltd.",
  "Aristopharma Limited",
  "Popular Pharmaceuticals PLC",
  "Eskayef Pharmaceuticals Ltd.",
  "Unimed Unihealth Pharmaceuticals Ltd.",
  "Healthcare Pharmaceuticals Ltd.",
  "Beacon Pharmaceuticals PLC",
  "General Pharmaceuticals Ltd.",
  "Techno Drugs Ltd.",
  "Ibn Sina Pharmaceutical Ind. Ltd.",
  "Navana Pharmaceuticals Ltd.",
  "Globe Pharmaceuticals Ltd.",
  "Albion Laboratories Ltd.",
  "Biopharma Ltd.",
  "Orion Pharma Ltd.",
  "Synovia Pharma PLC.",
  "Ziska Pharmaceuticals Ltd.",
  "Delta Pharma PLC.",
  "G. A. Company Ltd.",
  "Kemiko Pharmaceuticals Ltd.",
  "Pacific Pharmaceuticals Ltd.",
  "Chemist Laboratories Ltd.",
  "Everest Pharmaceuticals Ltd.",
  "Jayson Pharmaceuticals Ltd.",
  "Apex Pharma Ltd.",
  "Asiatic Laboratories Ltd.",
  "Jenphar Bangladesh Ltd.",
  "Pharmasia Ltd.",
  "Euro Pharma Ltd.",
  "NIPRO JMI Pharma Limited",
  "EDCL (Dhaka)",
  "Gonoshasthaya Pharmaceuticals Ltd.",
  "Nevian Lifescience PLC",
  "Radiant Pharmaceuticals Ltd.",
  "Sharif Pharmaceuticals Ltd.",
  "Silva Pharmaceuticals Ltd.",
  "Nuvista Pharma Ltd.",
  "SMC Enterprise Ltd.",
];

export interface AnalyticsFiltersProps {
  selectedPeriod: string;
  onSelectPeriod: (period: string) => void;
  selectedType: string;
  onSelectType: (type: string) => void;
  selectedCompany: string;
  onSelectCompany: (company: string) => void;
  periodLabel?: string;
  onOpenCustomModal: () => void;
  onResetFilters: () => void;
}

export function AnalyticsFilters({
  selectedPeriod,
  onSelectPeriod,
  selectedType,
  onSelectType,
  selectedCompany,
  onSelectCompany,
  periodLabel,
  onOpenCustomModal,
  onResetFilters,
}: AnalyticsFiltersProps) {
  const isFiltered =
    selectedPeriod !== "monthly" ||
    selectedType !== "purchase" ||
    selectedCompany !== "all";

  const periodScroll = useHorizontalWheelScroll();
  const typeScroll = useHorizontalWheelScroll();

  const periodOptions = [
    { id: "daily", label: "Daily" },
    { id: "weekly", label: "Weekly" },
    { id: "monthly", label: "Monthly" },
    { id: "yearly", label: "Yearly" },
    { id: "custom", label: "Custom 📅" },
  ];

  const typeOptions = [
    { id: "purchase", label: "Purchase" },
    { id: "sales", label: "Sales" },
    { id: "company_purchase", label: "Company-wise Purchase" },
    { id: "company_sales", label: "Company-wise Sales" },
    { id: "medicine_purchase", label: "Medicine-wise Purchase" },
    { id: "medicine_sales", label: "Medicine-wise Sales" },
  ];

  return (
    <div
      className="bg-white rounded-2xl p-3.5 border border-[#E9EDF0] shadow-[0_2px_10px_-2px_rgba(23,35,59,0.06)] space-y-3.5"
      data-testid="analytics-filters-section"
    >
      {/* Top Header: Period summary and Reset action */}
      <div className="flex items-center justify-between flex-wrap gap-y-1.5">
        <span className="flex items-center gap-1.5 shrink-0">
          <span className="w-6 h-6 rounded-lg bg-[#E8F7EF] flex items-center justify-center text-[#087F4D] shrink-0">
            <Calendar className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-bold text-[#17233B] whitespace-nowrap">Date Range</span>
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {periodLabel && (
            <span className="text-[10px] text-[#087F4D] font-bold bg-[#E8F7EF] px-2.5 py-1 rounded-full whitespace-nowrap">
              {periodLabel}
            </span>
          )}
          {isFiltered && (
            <button
              onClick={onResetFilters}
              data-testid="reset-filters-btn"
              className="text-[10px] text-[#7B8495] hover:text-rose-600 font-bold flex items-center gap-1 transition-colors bg-slate-50 hover:bg-rose-50 px-2.5 py-1 rounded-full border border-[#E9EDF0] whitespace-nowrap shrink-0"
              title="Reset all filters to defaults"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Date Range Pills */}
      <div
        ref={periodScroll.ref}
        onPointerDown={periodScroll.handlePointerDown}
        onPointerMove={periodScroll.handlePointerMove}
        onPointerUp={periodScroll.endDrag}
        onPointerLeave={periodScroll.endDrag}
        onClickCapture={periodScroll.handleClickCapture}
        className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none cursor-grab active:cursor-grabbing"
        data-testid="period-filter-pills"
      >
        {periodOptions.map((p) => {
          const isSelected = selectedPeriod === p.id;
          return (
            <button
              key={p.id}
              onClick={() => {
                if (p.id === "custom") {
                  onOpenCustomModal();
                }
                onSelectPeriod(p.id);
              }}
              data-testid={`period-pill-${p.id}`}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all text-[11px] ${
                isSelected
                  ? "bg-gradient-to-r from-[#16A765] to-[#087F4D] text-white shadow-sm shadow-[#16A765]/30"
                  : "bg-slate-50 text-[#7B8495] border border-[#E9EDF0] hover:bg-slate-100 hover:text-[#17233B]"
              }`}
            >
              {isSelected && <Check className="w-3 h-3" />}
              {p.label}
            </button>
          );
        })}
        <span className="shrink-0 w-1" aria-hidden="true" />
      </div>

      {/* Analytics Type Filter */}
      <div className="space-y-1.5 pt-3 border-t border-[#E9EDF0]" data-testid="analytics-type-section">
        <div className="flex items-center justify-between flex-wrap gap-y-1.5">
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="w-6 h-6 rounded-lg bg-[#E8F7EF] flex items-center justify-center text-[#087F4D] shrink-0">
              <Layers className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-bold text-[#17233B] whitespace-nowrap">Analytics Type</span>
          </span>
          <span className="text-[10px] text-[#087F4D] font-bold bg-[#E8F7EF] px-2.5 py-1 rounded-full capitalize whitespace-nowrap shrink-0 max-w-full truncate">
            {selectedType.replace(/_/g, " ")}
          </span>
        </div>
        <div
          ref={typeScroll.ref}
          onPointerDown={typeScroll.handlePointerDown}
          onPointerMove={typeScroll.handlePointerMove}
          onPointerUp={typeScroll.endDrag}
          onPointerLeave={typeScroll.endDrag}
          onClickCapture={typeScroll.handleClickCapture}
          className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none cursor-grab active:cursor-grabbing"
          data-testid="type-filter-pills"
        >
          {typeOptions.map((t) => {
            const isSelected = selectedType === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onSelectType(t.id)}
                data-testid={`type-pill-${t.id}`}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all text-[11px] ${
                  isSelected
                    ? "bg-gradient-to-r from-[#16A765] to-[#087F4D] text-white shadow-sm shadow-[#16A765]/30"
                    : "bg-slate-50 text-[#7B8495] border border-[#E9EDF0] hover:bg-slate-100 hover:text-[#17233B]"
                }`}
              >
                {isSelected && <Check className="w-3 h-3" />}
                {t.label}
              </button>
            );
          })}
          <span className="shrink-0 w-1" aria-hidden="true" />
        </div>
      </div>

      {/* Company Filter Dropdown */}
      <div className="pt-3 border-t border-[#E9EDF0]" data-testid="company-filter-section">
        <div className="relative flex items-center gap-2 bg-slate-50 border border-[#E9EDF0] rounded-xl px-2.5 py-2 hover:border-[#16A765]/40 transition-colors">
          <span className="w-6 h-6 rounded-lg bg-[#E8F7EF] flex items-center justify-center text-[#087F4D] shrink-0">
            <Building2 className="w-3.5 h-3.5" />
          </span>
          <select
            value={selectedCompany}
            onChange={(e) => onSelectCompany(e.target.value)}
            data-testid="company-select-dropdown"
            className="w-full bg-transparent text-xs text-[#17233B] focus:outline-none font-bold appearance-none pr-5"
          >
            <option value="all">All Companies ({TOP_45_COMPANIES.length} Licensed)</option>
            {TOP_45_COMPANIES.map((comp) => {
              const shortCode = comp.split(" ")[0];
              return (
                <option key={comp} value={shortCode}>
                  {comp}
                </option>
              );
            })}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-[#7B8495] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>
    </div>
  );
}

