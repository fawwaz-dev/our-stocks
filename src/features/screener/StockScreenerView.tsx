"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { ScreenerRowDTO } from "@/application/screen-stocks.usecase";
import { ToneBadge, type SemanticTone } from "@/components/ui/primitives";
import type { MarketRegion } from "@/core/types/market";
import { formatPrice, volumeUnitShort } from "@/lib/format";

interface StockScreenerViewProps {
  readonly region: MarketRegion;
  readonly availableIndices: readonly { code: string; label: string }[];
  readonly rows: readonly ScreenerRowDTO[];
  readonly loading: boolean;
  readonly onSelectTicker: (ticker: string) => void;
}

type FilterMode =
  | "ALL"
  | "BANDAR_ACCUM"
  | "RRG_LEADING"
  | "FREQ_SPIKE"
  | "HARMONIC"
  | "FRESH_FVG";

function phaseTone(phase: ScreenerRowDTO["phase"]): SemanticTone {
  switch (phase) {
    case "MARKUP":
      return "bull";
    case "ACCUMULATION":
      return "neutral";
    case "DISTRIBUTION":
      return "warn";
    case "MARKDOWN":
      return "bear";
  }
}

export function StockScreenerView({
  region,
  availableIndices,
  rows,
  loading,
  onSelectTicker,
}: StockScreenerViewProps) {
  const [filter, setFilter] = useState<FilterMode>("ALL");
  const [indexFilter, setIndexFilter] = useState<string>("ALL");
  const [syariahOnly, setSyariahOnly] = useState<boolean>(false);

  useEffect(() => {
    setIndexFilter("ALL");
  }, [region]);

  const filtered = rows.filter((r) => {
    if (syariahOnly && !r.isSyariah) return false;
    if (indexFilter !== "ALL" && !r.indices.includes(indexFilter)) return false;

    if (filter === "BANDAR_ACCUM") return r.bandarScore >= 12;
    if (filter === "RRG_LEADING")
      return r.rrgQuadrant === "LEADING" || r.rrgQuadrant === "IMPROVING";
    if (filter === "FREQ_SPIKE")
      return (
        r.frequencyFootprint === "BANDAR_SPLIT_SPIKE" ||
        r.frequencyFootprint === "INSTITUTIONAL_BLOCK" ||
        r.spikeRatio >= 1.4
      );
    if (filter === "HARMONIC") return r.harmonicPattern !== null;
    if (filter === "FRESH_FVG") return r.freshBullishFvgCount > 0;
    return true;
  });

  const isUs = region === "US";
  const unit = volumeUnitShort(region);

  return (
    <section className="ui-card p-[21px]">
      <div className="mb-[18px] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ToneBadge tone={isUs ? "accent" : "bull"}>
              {isUs ? "US Market • Wall Street" : "Indonesia • IDX"}
            </ToneBadge>
            <span className="text-label">Multi-Factor Equity Screener</span>
          </div>
          <h2 className="mt-1 text-[18px] font-bold tracking-tight text-white">
            Pemindaian Konfluensi Saham ({filtered.length} Emiten)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={indexFilter}
            onChange={(e) => setIndexFilter(e.target.value)}
            className="rounded-lg border border-white/[0.08] bg-[#070a12] px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none"
          >
            <option value="ALL">Semua Indeks</option>
            {availableIndices.map((idx) => (
              <option key={idx.code} value={idx.code}>
                {idx.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSyariahOnly((v) => !v)}
            className={`rounded-lg border px-2.5 py-1.5 font-semibold transition ${
              syariahOnly
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-white/[0.08] bg-[#070a12] text-slate-400 hover:text-slate-200"
            }`}
          >
            {isUs ? "Shariah (S&P)" : "Syariah (ISSI)"}
          </button>

          <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-white/[0.07] bg-[#070a12] p-0.5">
            {[
              { id: "ALL", label: "Semua" },
              { id: "BANDAR_ACCUM", label: "Inst Flow +" },
              { id: "RRG_LEADING", label: "RRG Leading" },
              { id: "FREQ_SPIKE", label: `Freq / Big ${unit}` },
              { id: "HARMONIC", label: "Harmonik" },
              { id: "FRESH_FVG", label: "Bull FVG" },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id as FilterMode)}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  filter === btn.id
                    ? "bg-white/[0.1] text-white"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-14 text-center text-xs text-slate-500">
          Memindai saham unggulan {isUs ? "NYSE & NASDAQ" : "Bursa Efek Indonesia"}...
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-label">
                <th className="pb-2.5">Ticker & Indeks</th>
                <th className="pb-2.5 text-right">Harga</th>
                <th className="pb-2.5">Phase & RRG</th>
                <th className="pb-2.5">Elliott Wave</th>
                <th className="pb-2.5">Harmonik & FVG</th>
                <th className="pb-2.5">Order Footprint</th>
                <th className="pb-2.5">Flow HHI</th>
                <th className="pb-2.5 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {filtered.map((row) => (
                <tr
                  key={row.ticker}
                  onClick={() => onSelectTicker(row.ticker)}
                  className="group cursor-pointer transition hover:bg-white/[0.03]"
                >
                  <td className="py-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-num font-bold text-white group-hover:text-emerald-400">
                        {row.ticker}
                      </span>
                      {row.isSyariah && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.2 text-[9.5px] font-bold text-emerald-400">
                          {isUs ? "HALAL" : "SYARIAH"}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {row.sector}
                      {row.indices.length > 0
                        ? ` • ${row.indices.slice(0, 2).join(", ")}`
                        : ""}
                    </div>
                  </td>
                  <td className="py-3 text-right">
                    <div className="font-num font-bold text-slate-100">
                      {formatPrice(row.close, row.currency)}
                    </div>
                    <div
                      className={`font-num text-[11px] font-semibold ${
                        row.changePercent >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {row.changePercent > 0 ? "+" : ""}
                      {row.changePercent}%
                    </div>
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap items-center gap-1">
                      <ToneBadge tone={phaseTone(row.phase)}>{row.phase}</ToneBadge>
                      {row.rrgQuadrant && (
                        <ToneBadge
                          tone={
                            row.rrgQuadrant === "LEADING"
                              ? "bull"
                              : row.rrgQuadrant === "IMPROVING"
                                ? "accent"
                                : row.rrgQuadrant === "WEAKENING"
                                  ? "warn"
                                  : "bear"
                          }
                        >
                          {row.rrgQuadrant}
                        </ToneBadge>
                      )}
                    </div>
                  </td>
                  <td className="py-3 text-slate-300">{row.currentWave}</td>
                  <td className="py-3">
                    <div className="flex flex-wrap items-center gap-1">
                      {row.harmonicPattern && (
                        <ToneBadge
                          tone={row.harmonicDirection === "BULLISH" ? "warn" : "bear"}
                        >
                          {row.harmonicPattern}
                        </ToneBadge>
                      )}
                      {row.freshBullishFvgCount > 0 && (
                        <ToneBadge tone="bull" mono>
                          +{row.freshBullishFvgCount} FVG
                        </ToneBadge>
                      )}
                      {!row.harmonicPattern && row.freshBullishFvgCount === 0 && (
                        <span className="text-slate-600">—</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3">
                    <div className="font-num font-semibold text-slate-200">
                      {row.avgLotPerTx} {unit}/Tx
                    </div>
                    <div className="font-num text-[11px] text-slate-500">
                      {row.spikeRatio}x • {row.frequencyFootprint.replace(/_/g, " ")}
                    </div>
                  </td>
                  <td className="py-3">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-num font-bold ${
                          row.bandarScore >= 12
                            ? "text-emerald-400"
                            : row.bandarScore <= -12
                              ? "text-rose-400"
                              : "text-slate-300"
                        }`}
                      >
                        {row.bandarScore > 0 ? `+${row.bandarScore}` : row.bandarScore}
                      </span>
                      <ToneBadge tone="neutral" mono>
                        {row.topAccumulatorCode}
                      </ToneBadge>
                    </div>
                  </td>
                  <td className="py-3 text-right">
                    <ArrowUpRight className="inline h-4 w-4 text-slate-500 transition group-hover:text-emerald-400" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
