"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Demo dataset reproducing the reference chart's distinctive peaks/valleys.
 * This is intentionally NOT tied to real currency figures — it renders on an
 * abstract 5k–70k / 0–100% scale, exactly as specified. Real monthly purchase
 * trends are shown elsewhere on the dashboard (stat cards, donut breakdown).
 */
const BASE_SALES_DATA: { x: number; y: number }[] = [
  { x: 5000, y: 20 }, { x: 5500, y: 26 }, { x: 7000, y: 26 }, { x: 8000, y: 29 },
  { x: 8800, y: 29 }, { x: 9500, y: 34 }, { x: 10200, y: 44 }, { x: 10800, y: 48 },
  { x: 12000, y: 40 }, { x: 13000, y: 39 }, { x: 13800, y: 41 }, { x: 14500, y: 51 },
  { x: 15800, y: 40 }, { x: 17000, y: 31 }, { x: 18000, y: 39 }, { x: 19200, y: 35 },
  { x: 19800, y: 44 }, { x: 20500, y: 47 }, { x: 21200, y: 52 }, { x: 21600, y: 42 },
  { x: 22000, y: 41 }, { x: 22400, y: 43 }, { x: 23300, y: 86 }, { x: 24000, y: 34 },
  { x: 24800, y: 40 }, { x: 26000, y: 52 }, { x: 28800, y: 47 }, { x: 29500, y: 48 },
  { x: 30200, y: 42 }, { x: 31000, y: 47 }, { x: 31800, y: 54 }, { x: 32300, y: 47 },
  { x: 33300, y: 43 }, { x: 34600, y: 47 }, { x: 35200, y: 50 }, { x: 36000, y: 57 },
  { x: 37000, y: 55 }, { x: 37600, y: 61 }, { x: 38800, y: 24 }, { x: 39700, y: 31 },
  { x: 41000, y: 32 }, { x: 42500, y: 27 }, { x: 43300, y: 47 }, { x: 44200, y: 46 },
  { x: 44700, y: 49 }, { x: 45500, y: 48 }, { x: 46200, y: 43 }, { x: 47000, y: 42 },
  { x: 47900, y: 43 }, { x: 48300, y: 72 }, { x: 49200, y: 62 }, { x: 50200, y: 58 },
  { x: 52300, y: 65 }, { x: 53300, y: 60 }, { x: 54000, y: 60 }, { x: 55000, y: 53 },
  { x: 57000, y: 52 }, { x: 59000, y: 52 }, { x: 59600, y: 57 }, { x: 61400, y: 42 },
  { x: 62600, y: 56 }, { x: 63600, y: 51 }, { x: 65000, y: 57 }, { x: 66500, y: 51 },
  { x: 68000, y: 48 }, { x: 69400, y: 52 }, { x: 70000, y: 56 },
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const X_MIN = 5000;
const X_MAX = 70000;
const X_TICKS = [5000, 10000, 15000, 20000, 25000, 30000, 35000, 40000, 45000, 50000, 55000, 60000, 65000, 70000];
const Y_TICKS = [0, 20, 40, 60, 80, 100];

function seriesForMonth(monthIdx: number): { x: number; y: number }[] {
  // Deterministic per-month variation of the demo dataset — not real data,
  // just gives the functional dropdown something distinct to switch between.
  const scale = 0.88 + 0.22 * ((Math.sin(monthIdx * 1.7) + 1) / 2);
  const shift = (Math.sin(monthIdx * 2.9) * 6);
  return BASE_SALES_DATA.map((p) => ({
    x: p.x,
    y: Math.max(2, Math.min(98, p.y * scale + shift)),
  }));
}

function formatX(x: number) {
  return `${(x / 1000).toFixed(1).replace(/\.0$/, "")}k`;
}

export function SalesDetailsChart() {
  const gradientId = useId();
  const [monthIdx, setMonthIdx] = useState(9); // October
  const data = useMemo(() => seriesForMonth(monthIdx), [monthIdx]);

  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [isHovering, setIsHovering] = useState(false);
  const [entered, setEntered] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setEntered(true);
      return;
    }
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
    return () => cancelAnimationFrame(raf);
  }, []);

  const width = 1000;
  const height = 420;
  const padL = 44;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const xScale = (x: number) => padL + ((x - X_MIN) / (X_MAX - X_MIN)) * innerW;
  const yScale = (y: number) => padT + innerH - (y / 100) * innerH;

  const linePath = data.map((p, i) => `${i === 0 ? "M" : "L"} ${xScale(p.x)} ${yScale(p.y)}`).join(" ");
  const areaPath = `${linePath} L ${xScale(data[data.length - 1].x)} ${padT + innerH} L ${xScale(data[0].x)} ${padT + innerH} Z`;

  const findInterpolatedY = (dataX: number) => {
    const clamped = Math.max(X_MIN, Math.min(X_MAX, dataX));
    for (let i = 0; i < data.length - 1; i++) {
      const a = data[i];
      const b = data[i + 1];
      if (clamped >= a.x && clamped <= b.x) {
        const t = b.x === a.x ? 0 : (clamped - a.x) / (b.x - a.x);
        return a.y + (b.y - a.y) * t;
      }
    }
    return data[data.length - 1].y;
  };

  /**
   * Single source of truth for mouse -> data coordinate mapping. The SVG
   * uses viewBox="0 0 width height" with preserveAspectRatio="none", so a
   * fraction of the *rendered* width maps linearly to that same fraction of
   * the full `width` viewBox units (not the inner plot width) — this must
   * exactly invert `xScale` or the dot/tooltip drift from the real cursor
   * position, worse near the padded edges.
   */
  const updateFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const fracX = (clientX - rect.left) / rect.width;
    const svgX = fracX * width; // mouse position in SVG viewBox coordinates
    const dataX = X_MIN + ((svgX - padL) / innerW) * (X_MAX - X_MIN); // inverse of xScale
    const dataXClamped = Math.max(X_MIN, Math.min(X_MAX, dataX));
    const dataY = findInterpolatedY(dataXClamped);
    setHover({ x: dataXClamped, y: dataY });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    setIsHovering(true);
    updateFromClientX(e.clientX);
  };
  const handlePointerLeave = () => setIsHovering(false);
  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    const t = e.touches[0];
    if (!t) return;
    setIsHovering(true);
    updateFromClientX(t.clientX);
  };
  const handleTouchEnd = () => setIsHovering(false);

  const dotLeftPct = hover ? (xScale(hover.x) / width) * 100 : 0;
  const dotTopPct = hover ? (yScale(hover.y) / height) * 100 : 0;

  return (
    <div className="bg-[#F8F9FB] rounded-[9px] border border-[#ECEFF3] shadow-sm p-5">
      <div className="flex items-center justify-between mb-7">
        <h3 className="text-[19px] font-bold text-[#111827]">Sales Details</h3>

        <div className="relative">
          <select
            value={MONTHS[monthIdx]}
            onChange={(e) => {
              setMonthIdx(MONTHS.indexOf(e.target.value));
              setIsHovering(false);
              setHover(null);
            }}
            className="appearance-none w-[144px] h-[30px] pl-3 pr-7 rounded-[4px] border border-[#D8DFE8] bg-white text-[13px] text-[#374151] font-medium focus:outline-none focus:ring-2 focus:ring-[#1683FF]/30 cursor-pointer"
            aria-label="Select month"
          >
            {MONTHS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-[#687386] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto touch-none"
          preserveAspectRatio="none"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <defs>
            <linearGradient id={`salesGrad-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1683FF" stopOpacity="0.17" />
              <stop offset="55%" stopColor="#1683FF" stopOpacity="0.07" />
              <stop offset="100%" stopColor="#1683FF" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`salesReveal-${gradientId}`}>
              <rect
                x={0}
                y={0}
                width={entered ? width : 0}
                height={height}
                style={{ transition: "width 720ms ease-out" }}
              />
            </clipPath>
          </defs>

          {Y_TICKS.map((ty) => {
            const y = yScale(ty);
            return (
              <g key={ty}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#D7DEE8" strokeWidth="1" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fill="#687386" style={{ fontSize: 12 }}>
                  {ty}%
                </text>
              </g>
            );
          })}

          <g clipPath={`url(#salesReveal-${gradientId})`}>
            <path d={areaPath} fill={`url(#salesGrad-${gradientId})`} style={{ transition: "opacity 600ms ease-out", opacity: entered ? 1 : 0 }} />
            <path d={linePath} fill="none" stroke="#1683FF" strokeWidth="2" strokeLinejoin="miter" strokeLinecap="butt" />
          </g>

          {X_TICKS.map((tx) => (
            <text
              key={tx}
              x={xScale(tx)}
              y={height - 6}
              textAnchor="middle"
              fill="#687386"
              style={{ fontSize: 12 }}
            >
              {formatX(tx)}
            </text>
          ))}

          {isHovering && hover && (
            <circle
              cx={xScale(hover.x)}
              cy={yScale(hover.y)}
              r="4.5"
              fill="#1683FF"
              stroke="#fff"
              strokeWidth="2"
            />
          )}
        </svg>

        <div
          className="absolute px-2 py-1 rounded-[4px] bg-[#1683FF] text-white text-[11px] font-medium whitespace-nowrap"
          style={{
            left: `${dotLeftPct}%`,
            top: `${dotTopPct}%`,
            transform: "translate(-50%, 14px)",
            opacity: isHovering && hover ? 1 : 0,
            pointerEvents: "none",
            transition: "left 150ms cubic-bezier(0.22,1,0.36,1), top 150ms cubic-bezier(0.22,1,0.36,1), opacity 150ms ease-out",
          }}
        >
          {hover ? `${formatX(hover.x)}   ${Math.round(hover.y)}%` : ""}
        </div>
      </div>
    </div>
  );
}
