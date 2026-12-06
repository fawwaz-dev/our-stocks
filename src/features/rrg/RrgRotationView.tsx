"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { RotationOverviewDTO } from "@/application/analyze-rotation.usecase";
import {
  CardSectionHeader,
  DataCell,
  ToneBadge,
  type SemanticTone,
} from "@/components/ui/primitives";
import { summarizeRrgConclusion } from "@/core/engines/rrg";
import type { RrgEntityLine, RrgQuadrant } from "@/core/types/technical";

interface RrgRotationViewProps {
  readonly data: RotationOverviewDTO | null;
  readonly loading: boolean;
  readonly focusTicker: string;
  readonly focusSector: string;
  readonly onSelectTicker: (ticker: string) => void;
}

type RrgScopeMode = "SECTORS" | "BY_INDEX" | "BY_SECTOR";

function quadrantColor(q: RrgQuadrant): string {
  switch (q) {
    case "LEADING":
      return "#10b981";
    case "WEAKENING":
      return "#f59e0b";
    case "LAGGING":
      return "#f43f5e";
    case "IMPROVING":
      return "#a78bfa";
  }
}

function quadrantTone(q: RrgQuadrant): SemanticTone {
  switch (q) {
    case "LEADING":
      return "bull";
    case "WEAKENING":
      return "warn";
    case "LAGGING":
      return "bear";
    case "IMPROVING":
      return "accent";
  }
}

export function RrgRotationView({
  data,
  loading,
  focusTicker,
  focusSector,
  onSelectTicker,
}: RrgRotationViewProps) {
  const [scope, setScope] = useState<RrgScopeMode>("SECTORS");
  const [selectedIndex, setSelectedIndex] = useState<string>("LQ45");
  const [selectedSector, setSelectedSector] = useState<string>(
    focusSector || "Financials"
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [syariahOnly, setSyariahOnly] = useState(false);

  // Reset pilihan indeks & sektor default saat berpindah antara IDX dan US
  useEffect(() => {
    if (!data) return;
    if (!data.availableIndices.some((i) => i.code === selectedIndex)) {
      setSelectedIndex(data.availableIndices[0]?.code ?? "LQ45");
    }
    if (focusSector && data.availableSectors.some((s) => s.name === focusSector)) {
      setSelectedSector(focusSector);
    } else if (!data.availableSectors.some((s) => s.name === selectedSector)) {
      setSelectedSector(data.availableSectors[0]?.name ?? "Financials");
    }
  }, [focusSector, data, selectedIndex, selectedSector]);

  const visibleLines = useMemo<readonly RrgEntityLine[]>(() => {
    if (!data) return [];
    if (scope === "SECTORS") {
      return data.sectors;
    }

    let list = data.stocks;
    if (syariahOnly) {
      list = list.filter((s) => s.isSyariah);
    }

    if (scope === "BY_INDEX") {
      const inIdx = list.filter(
        (s) => s.indices?.includes(selectedIndex) || s.id === focusTicker
      );
      return inIdx.slice(0, 16);
    }

    return list.filter(
      (s) => s.group === selectedSector || s.id === focusTicker
    );
  }, [data, scope, selectedIndex, selectedSector, syariahOnly, focusTicker]);

  // Kesimpulan Dinamis Berbahasa Jelas berdasarkan grafik yang sedang aktif
  const conclusion = useMemo(
    () =>
      summarizeRrgConclusion(
        visibleLines,
        scope === "SECTORS" ? "Sektor" : "Saham"
      ),
    [visibleLines, scope]
  );

  const plotBounds = useMemo(() => {
    let maxDevX = 3.5;
    let maxDevY = 3.5;
    for (const line of visibleLines) {
      for (const pt of line.trail) {
        maxDevX = Math.max(maxDevX, Math.abs(pt.rsRatio - 100));
        maxDevY = Math.max(maxDevY, Math.abs(pt.rsMomentum - 100));
      }
    }
    const spanX = Math.ceil(maxDevX * 1.18 * 10) / 10;
    const spanY = Math.ceil(maxDevY * 1.18 * 10) / 10;
    return {
      minX: 100 - spanX,
      maxX: 100 + spanX,
      minY: 100 - spanY,
      maxY: 100 + spanY,
    };
  }, [visibleLines]);

  if (loading || !data) {
    return (
      <section className="ui-card p-16 text-center text-xs text-slate-500">
        Menghitung Relative Rotation Graph (JdK RS-Ratio & RS-Momentum) terhadap IHSG...
      </section>
    );
  }

  const svgW = 760;
  const svgH = 490;
  const pad = 42;
  const innerW = svgW - pad * 2;
  const innerH = svgH - pad * 2;
  const centerX = pad + innerW / 2;
  const centerY = pad + innerH / 2;

  const toX = (rsRatio: number) =>
    pad +
    ((rsRatio - plotBounds.minX) / (plotBounds.maxX - plotBounds.minX)) * innerW;

  const toY = (rsMomentum: number) =>
    pad +
    ((plotBounds.maxY - rsMomentum) / (plotBounds.maxY - plotBounds.minY)) *
      innerH;

  return (
    <div className="space-y-[21px]">
      {/* KARTU KESIMPULAN EKSEKUTIF RRG (Agar pengguna langsung paham arti grafik cacing) */}
      <section className="ui-card-focal p-[21px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ToneBadge tone={data.region === "US" ? "accent" : "bull"}>
              {data.region === "US" ? "US Market" : "Indonesia IDX"}
            </ToneBadge>
            <span className="text-label">
              Kesimpulan Rotasi vs {data.benchmarkLabel}
            </span>
          </div>
          <ToneBadge tone="bull">{conclusion.rotationRegime}</ToneBadge>
        </div>

        <h1 className="mt-2 text-lg font-bold leading-snug text-white sm:text-xl">
          {conclusion.headline}
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">
          {conclusion.actionableTakeaway}
        </p>

        {/* 4 Kotak Terjemahan Praktis Kuadran */}
        <div className="mt-[16px] grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <DataCell
            label="1. Improving ↗ (Mulai Bangkit)"
            value={
              conclusion.sweetSpotItems.length > 0
                ? conclusion.sweetSpotItems.join(", ")
                : "—"
            }
            subtext="Momentum membaik, area pantau awal"
          />
          <DataCell
            label="2. Leading (Paling Kuat)"
            value={
              conclusion.leadingItems.length > 0
                ? conclusion.leadingItems.join(", ")
                : "—"
            }
            subtext="Tren & momentum di atas IHSG"
            tone="bull"
          />
          <DataCell
            label="3. Weakening ↘ (Mulai Lelah)"
            value={
              conclusion.profitTakingItems.length > 0
                ? conclusion.profitTakingItems.join(", ")
                : "—"
            }
            subtext="Masih kuat, tapi laju melambat"
            tone="warn"
          />
          <DataCell
            label="4. Lagging ↖ (Tertinggal)"
            value={
              conclusion.avoidLaggingItems.length > 0
                ? conclusion.avoidLaggingItems.join(", ")
                : "—"
            }
            subtext="Di bawah IHSG, hindari tangkap pisau"
            tone="bear"
          />
        </div>
      </section>

      {/* GOLDEN RATIO WORKSPACE: 61.8% Diagram RRG : 38.2% Tabel Peringkat */}
      <div className="grid-golden items-start">
        {/* KIRI (61.8%): Diagram Relative Rotation Graph */}
        <section className="ui-card p-[21px]">
          <div className="mb-[13px] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.07] bg-[#070a12] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setScope("SECTORS")}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  scope === "SECTORS"
                    ? "bg-white/[0.1] text-white"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {data.region === "US" ? "Sektor GICS AS" : "10 Sektor BEI"}
              </button>
              <button
                type="button"
                onClick={() => setScope("BY_INDEX")}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  scope === "BY_INDEX"
                    ? "bg-white/[0.1] text-white"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                Filter Indeks
              </button>
              <button
                type="button"
                onClick={() => setScope("BY_SECTOR")}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  scope === "BY_SECTOR"
                    ? "bg-white/[0.1] text-white"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                Filter Sektor
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {scope === "BY_INDEX" && (
                <select
                  value={selectedIndex}
                  onChange={(e) => setSelectedIndex(e.target.value)}
                  className="rounded-lg border border-white/[0.1] bg-[#070a12] px-2.5 py-1 text-xs font-semibold text-white focus:outline-none"
                >
                  {data.availableIndices.map((idx) => (
                    <option key={idx.code} value={idx.code}>
                      {idx.label}
                    </option>
                  ))}
                </select>
              )}

              {scope === "BY_SECTOR" && (
                <select
                  value={selectedSector}
                  onChange={(e) => setSelectedSector(e.target.value)}
                  className="rounded-lg border border-white/[0.1] bg-[#070a12] px-2.5 py-1 text-xs font-semibold text-white focus:outline-none"
                >
                  {data.availableSectors.map((sec) => (
                    <option key={sec.code} value={sec.name}>
                      {sec.name} ({sec.code})
                    </option>
                  ))}
                </select>
              )}

              {scope !== "SECTORS" && (
                <button
                  type="button"
                  onClick={() => setSyariahOnly((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1 font-semibold transition ${
                    syariahOnly
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-white/[0.08] bg-[#070a12] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Syariah Only
                </button>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#070a12]">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="h-auto w-full select-none"
            >
              <rect
                x={pad}
                y={pad}
                width={innerW / 2}
                height={innerH / 2}
                fill="rgba(167, 139, 250, 0.04)"
              />
              <rect
                x={centerX}
                y={pad}
                width={innerW / 2}
                height={innerH / 2}
                fill="rgba(16, 185, 129, 0.045)"
              />
              <rect
                x={pad}
                y={centerY}
                width={innerW / 2}
                height={innerH / 2}
                fill="rgba(244, 63, 94, 0.04)"
              />
              <rect
                x={centerX}
                y={centerY}
                width={innerW / 2}
                height={innerH / 2}
                fill="rgba(245, 158, 11, 0.04)"
              />

              <rect
                x={pad}
                y={pad}
                width={innerW}
                height={innerH}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
              />
              <line
                x1={centerX}
                y1={pad}
                x2={centerX}
                y2={svgH - pad}
                stroke="rgba(255,255,255,0.18)"
                strokeDasharray="4 4"
              />
              <line
                x1={pad}
                y1={centerY}
                x2={svgW - pad}
                y2={centerY}
                stroke="rgba(255,255,255,0.18)"
                strokeDasharray="4 4"
              />

              <text
                x={pad + 12}
                y={pad + 20}
                fill="#a78bfa"
                fontSize="11"
                fontWeight="700"
                letterSpacing="1"
              >
                IMPROVING ↗
              </text>
              <text
                x={svgW - pad - 12}
                y={pad + 20}
                textAnchor="end"
                fill="#10b981"
                fontSize="11"
                fontWeight="700"
                letterSpacing="1"
              >
                LEADING ↘
              </text>
              <text
                x={pad + 12}
                y={svgH - pad - 10}
                fill="#f43f5e"
                fontSize="11"
                fontWeight="700"
                letterSpacing="1"
              >
                ↖ LAGGING
              </text>
              <text
                x={svgW - pad - 12}
                y={svgH - pad - 10}
                textAnchor="end"
                fill="#f59e0b"
                fontSize="11"
                fontWeight="700"
                letterSpacing="1"
              >
                ↙ WEAKENING
              </text>

              <text
                x={centerX}
                y={svgH - 12}
                textAnchor="middle"
                fill="#64748b"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {`JdK RS-Ratio (Tren Relatif vs ${data.benchmark} • Pusat = 100)`}
              </text>
              <text
                x={15}
                y={centerY}
                textAnchor="middle"
                fill="#64748b"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
                transform={`rotate(-90 15 ${centerY})`}
              >
                JdK RS-Momentum (Pusat = 100)
              </text>

              {visibleLines.map((line) => {
                const color = quadrantColor(line.currentQuadrant);
                const isFocus =
                  line.id === focusTicker ||
                  (scope === "SECTORS" && line.name === focusSector);
                const isHovered = hoveredId === line.id;
                const dimmed = hoveredId !== null && !isHovered && !isFocus;

                const coords = line.trail.map((pt) => ({
                  x: toX(pt.rsRatio),
                  y: toY(pt.rsMomentum),
                }));
                const head = coords[coords.length - 1];

                return (
                  <g
                    key={line.id}
                    opacity={dimmed ? 0.22 : 1}
                    className="cursor-pointer transition-opacity"
                    onMouseEnter={() => setHoveredId(line.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => {
                      if (scope === "SECTORS") {
                        setSelectedSector(line.name);
                        setScope("BY_SECTOR");
                      } else {
                        onSelectTicker(line.id);
                      }
                    }}
                  >
                    {coords.map((pt, idx) => {
                      if (idx === 0) return null;
                      const prev = coords[idx - 1];
                      const progress = idx / (coords.length - 1);
                      return (
                        <line
                          key={idx}
                          x1={prev.x}
                          y1={prev.y}
                          x2={pt.x}
                          y2={pt.y}
                          stroke={color}
                          strokeWidth={
                            1.2 + progress * (isFocus || isHovered ? 2.4 : 1.6)
                          }
                          strokeOpacity={0.25 + progress * 0.7}
                          strokeLinecap="round"
                        />
                      );
                    })}

                    {coords.slice(0, -1).map((pt, idx) => (
                      <circle
                        key={idx}
                        cx={pt.x}
                        cy={pt.y}
                        r={2}
                        fill={color}
                        fillOpacity={0.45}
                      />
                    ))}

                    {(isFocus || isHovered) && (
                      <circle
                        cx={head.x}
                        cy={head.y}
                        r={10}
                        fill="none"
                        stroke="#ffffff"
                        strokeOpacity={0.55}
                        strokeWidth={1.5}
                      />
                    )}

                    <circle
                      cx={head.x}
                      cy={head.y}
                      r={isFocus || isHovered ? 5.5 : 4.2}
                      fill={color}
                      stroke="#070a12"
                      strokeWidth={1.5}
                    />

                    <text
                      x={head.x + 8}
                      y={head.y + 4}
                      fill={isFocus || isHovered ? "#ffffff" : "#cbd5e1"}
                      fontSize={isFocus || isHovered ? "11.5" : "10.5"}
                      fontWeight={isFocus || isHovered ? "800" : "600"}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {scope === "SECTORS" ? line.name : line.id}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between text-[11px] text-slate-500">
            <span>
              Titik besar adalah posisi terbaru; ekor tipis adalah jejak sebelumnya (berputar searah jarum jam).
            </span>
            <span>
              {scope === "SECTORS"
                ? "Klik sektor untuk membedah saham di dalamnya"
                : `Klik saham untuk membuka analisa penuh`}
            </span>
          </div>
        </section>

        {/* KANAN (38.2%): Peringkat Kuadran & Kekuatan Relatif */}
        <aside className="ui-card p-[21px]">
          <CardSectionHeader
            label="Relative Strength Ranking"
            title={
              scope === "SECTORS"
                ? data.region === "US"
                  ? "Peringkat Sektor GICS AS"
                  : "Peringkat 10 Sektor BEI"
                : scope === "BY_INDEX"
                  ? `Konstituen ${selectedIndex}`
                  : `Emiten Sektor ${selectedSector}`
            }
            right={
              <ToneBadge tone="neutral" mono>
                {visibleLines.length}
              </ToneBadge>
            }
          />

          <div className="mt-[13px] max-h-[495px] overflow-y-auto pr-1">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-label">
                  <th className="pb-2">Entitas</th>
                  <th className="pb-2">Kuadran</th>
                  <th className="pb-2 text-right">RS-Ratio</th>
                  <th className="pb-2 text-right">RS-Mom</th>
                  <th className="pb-2 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {visibleLines.map((row) => {
                  const isFocus =
                    row.id === focusTicker ||
                    (scope === "SECTORS" && row.name === focusSector);
                  return (
                    <tr
                      key={row.id}
                      onMouseEnter={() => setHoveredId(row.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => {
                        if (scope === "SECTORS") {
                          setSelectedSector(row.name);
                          setScope("BY_SECTOR");
                        } else {
                          onSelectTicker(row.id);
                        }
                      }}
                      className={`cursor-pointer transition hover:bg-white/[0.04] ${
                        isFocus ? "bg-white/[0.04]" : ""
                      }`}
                    >
                      <td className="py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-num font-bold text-white">
                            {scope === "SECTORS" ? row.name : row.id}
                          </span>
                          {row.isSyariah && (
                            <span className="rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold text-emerald-400">
                              S
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[10.5px] text-slate-500">
                          {scope === "SECTORS" ? row.id : row.group}
                        </div>
                      </td>
                      <td className="py-2.5">
                        <ToneBadge tone={quadrantTone(row.currentQuadrant)}>
                          {row.currentQuadrant}
                        </ToneBadge>
                      </td>
                      <td className="font-num py-2.5 text-right font-semibold text-slate-200">
                        {row.rsRatio.toFixed(1)}
                      </td>
                      <td
                        className={`font-num py-2.5 text-right font-semibold ${
                          row.rsMomentum >= 100
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        {row.rsMomentum.toFixed(1)}
                      </td>
                      <td className="py-2.5 text-right">
                        <ArrowUpRight className="inline h-3.5 w-3.5 text-slate-500" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </aside>
      </div>
    </div>
  );
}
