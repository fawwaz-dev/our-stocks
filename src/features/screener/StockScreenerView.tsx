"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
} from "lucide-react";
import type { ScreenerRowDTO } from "@/application/screen-stocks.usecase";
import { ToneBadge, type SemanticTone } from "@/components/ui/primitives";
import type { LiquidityTier, MarketRegion } from "@/core/types/market";
import { formatPlainPrice, formatPrice } from "@/lib/format";

interface StockScreenerViewProps {
  readonly region: MarketRegion;
  readonly availableIndices: readonly { code: string; label: string }[];
  readonly availableSectors: readonly { code: string; name: string }[];
  readonly rows: readonly ScreenerRowDTO[];
  readonly liveSyncedCount: number;
  readonly totalCount: number;
  readonly generatedAt: string | null;
  readonly loading: boolean;
  readonly syncingBatch: boolean;
  readonly onSyncNextBatch: () => void;
  readonly onSelectTicker: (ticker: string) => void;
}

type StrategyPreset =
  | "ALL"
  | "VALUE_ACCUM"
  | "UNDERVALUED"
  | "QUALITY_COMPOUNDER"
  | "HIGH_DIVIDEND"
  | "BANDAR_ACCUM"
  | "RRG_LEADING"
  | "STOCH_RSI_CROSS"
  | "TECHNICAL_SETUP";

type SortKey =
  | "CONFLUENCE"
  | "MOS"
  | "QUANT_FUND"
  | "PE"
  | "ROE"
  | "DIV"
  | "BANDAR"
  | "CHANGE";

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
  availableSectors,
  rows,
  liveSyncedCount,
  totalCount,
  loading,
  syncingBatch,
  onSyncNextBatch,
  onSelectTicker,
}: StockScreenerViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [preset, setPreset] = useState<StrategyPreset>("ALL");
  const [indexFilter, setIndexFilter] = useState<string>("ALL");
  const [sectorFilter, setSectorFilter] = useState<string>("ALL");
  const [liquidityFilter, setLiquidityFilter] = useState<
    "ALL" | LiquidityTier
  >("ALL");
  const [syariahOnly, setSyariahOnly] = useState<boolean>(false);

  const [sortBy, setSortBy] = useState<SortKey>("CONFLUENCE");
  const [sortDesc, setSortDesc] = useState<boolean>(true);
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const isUs = region === "US";

  useEffect(() => {
    setIndexFilter("ALL");
    setSectorFilter("ALL");
    setCurrentPage(1);
  }, [region]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    preset,
    indexFilter,
    sectorFilter,
    liquidityFilter,
    syariahOnly,
    sortBy,
    sortDesc,
    pageSize,
  ]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();

    const filtered = rows.filter((r) => {
      if (q.length > 0) {
        const matchTicker = r.ticker.includes(q);
        const matchName = r.name.toUpperCase().includes(q);
        if (!matchTicker && !matchName) return false;
      }
      if (syariahOnly && !r.isSyariah) return false;
      if (indexFilter !== "ALL" && !r.indices.includes(indexFilter)) {
        return false;
      }
      if (sectorFilter !== "ALL" && r.sector !== sectorFilter) return false;
      if (liquidityFilter !== "ALL" && r.liquidityTier !== liquidityFilter) {
        return false;
      }

      switch (preset) {
        case "VALUE_ACCUM":
          return (
            r.marginOfSafetyPct >= 6 &&
            r.bandarScore >= 10 &&
            r.piotroskiScore >= 5
          );
        case "UNDERVALUED":
          return r.marginOfSafetyPct >= 10 && r.peTtm > 0 && r.piotroskiScore >= 5;
        case "QUALITY_COMPOUNDER":
          return r.roePct >= 15 && r.piotroskiScore >= 7;
        case "HIGH_DIVIDEND":
          return r.dividendYieldPct >= (isUs ? 2.5 : 4.5) && r.piotroskiScore >= 5;
        case "BANDAR_ACCUM":
          return r.bandarScore >= 12;
        case "RRG_LEADING":
          return (
            r.rrgQuadrant === "LEADING" || r.rrgQuadrant === "IMPROVING"
          );
        case "STOCH_RSI_CROSS":
          return r.stochRsiBullCross === true;
        case "TECHNICAL_SETUP":
          return (
            r.harmonicPattern !== null ||
            r.freshBullishFvgCount > 0 ||
            r.latestDivergence === "REGULAR_BULLISH" ||
            r.latestDivergence === "HIDDEN_BULLISH"
          );
        case "ALL":
          return true;
      }
    });

    const sorted = [...filtered].sort((a, b) => {
      let va = 0;
      let vb = 0;
      switch (sortBy) {
        case "CONFLUENCE":
          va = a.totalConfluenceScore;
          vb = b.totalConfluenceScore;
          break;
        case "MOS":
          va = a.marginOfSafetyPct;
          vb = b.marginOfSafetyPct;
          break;
        case "QUANT_FUND":
          va = a.quantFundamentalScore;
          vb = b.quantFundamentalScore;
          break;
        case "PE":
          va = a.peTtm > 0 ? a.peTtm : 9999;
          vb = b.peTtm > 0 ? b.peTtm : 9999;
          break;
        case "ROE":
          va = a.roePct;
          vb = b.roePct;
          break;
        case "DIV":
          va = a.dividendYieldPct;
          vb = b.dividendYieldPct;
          break;
        case "BANDAR":
          va = a.bandarScore;
          vb = b.bandarScore;
          break;
        case "CHANGE":
          va = a.changePercent;
          vb = b.changePercent;
          break;
      }
      return sortDesc ? vb - va : va - vb;
    });

    return sorted;
  }, [
    rows,
    searchQuery,
    syariahOnly,
    indexFilter,
    sectorFilter,
    liquidityFilter,
    preset,
    isUs,
    sortBy,
    sortDesc,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSorted.length / pageSize)
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = filteredAndSorted.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDesc((v) => !v);
    } else {
      setSortBy(key);
      // Untuk P/E, bawaan urutkan dari termurah (kecil ke besar); sisanya besar ke kecil
      setSortDesc(key !== "PE");
    }
  };

  return (
    <section className="ui-card p-[21px]">
      {/* Baris Header Utama + Status Snapshot & Tombol Batch Sync */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <ToneBadge tone={isUs ? "accent" : "bull"}>
              {isUs ? "US Market • 90 Emiten" : "Indonesia IDX • 116 Emiten"}
            </ToneBadge>
            <span className="text-label">
              Multi-Factor Quant Screener (Technical + Flow + Fundamental)
            </span>
          </div>
          <h2 className="mt-1 text-[18px] font-bold tracking-tight text-white">
            Hasil Pemindaian: {filteredAndSorted.length}{" "}
            <span className="text-sm font-normal text-slate-400">
              dari {totalCount || rows.length} Emiten
            </span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-num rounded-lg border border-white/[0.06] bg-[#070a12] px-2.5 py-1.5 text-[11px] text-slate-400">
            Snapshot Cache • Live OHLCV{" "}
            <strong className="text-emerald-400">
              {liveSyncedCount}/{totalCount || rows.length}
            </strong>
          </span>

          <button
            type="button"
            disabled={syncingBatch || loading}
            onClick={onSyncNextBatch}
            title="Segarkan 12 emiten berikutnya dari Yahoo Finance secara bertahap (aman dari rate-limit)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncingBatch ? "animate-spin" : ""}`}
            />
            <span>{syncingBatch ? "Syncing Batch..." : "Sync Batch (+12)"}</span>
          </button>
        </div>
      </div>

      {/* Baris Filter Kontrol: Search, Indeks, Sektor, Liquidity Gate, Syariah */}
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <div className="relative min-w-[200px] flex-1 sm:max-w-[260px]">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode atau nama emiten..."
            className="w-full rounded-lg border border-white/[0.08] bg-[#070a12] py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-emerald-500/50 focus:outline-none"
          />
        </div>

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

        <select
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          className="rounded-lg border border-white/[0.08] bg-[#070a12] px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none"
        >
          <option value="ALL">Semua Sektor</option>
          {availableSectors.map((sec) => (
            <option key={sec.code} value={sec.name}>
              {sec.name}
            </option>
          ))}
        </select>

        <select
          value={liquidityFilter}
          onChange={(e) =>
            setLiquidityFilter(e.target.value as "ALL" | LiquidityTier)
          }
          className="rounded-lg border border-white/[0.08] bg-[#070a12] px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none"
        >
          <option value="ALL">Semua Likuiditas</option>
          <option value="TIER_1_INSTITUTIONAL">
            Likuid Utama (Bluechip / Institusi)
          </option>
          <option value="TIER_2_MIDCAP">Mid-Cap / Lapis Dua Aktif</option>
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
      </div>

      {/* Baris Preset Strategi Kuantitatif (Fundamental + Teknikal + Flow) */}
      <div className="mb-4 flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.06] bg-[#070a12] p-1 text-xs">
        {[
          { id: "ALL", label: "Semua Emiten" },
          { id: "VALUE_ACCUM", label: "Undervalued + Akumulasi" },
          { id: "UNDERVALUED", label: "Deep Value (MoS ≥ 10%)" },
          { id: "QUALITY_COMPOUNDER", label: "Quality (ROE ≥ 15% & F ≥ 7)" },
          { id: "HIGH_DIVIDEND", label: "High Dividend" },
          { id: "BANDAR_ACCUM", label: "Inst Flow +" },
          { id: "RRG_LEADING", label: "RRG Leading" },
          { id: "STOCH_RSI_CROSS", label: "StochRSI Bull Cross" },
          { id: "TECHNICAL_SETUP", label: "Div / Harmonik / FVG" },
        ].map((btn) => (
          <button
            key={btn.id}
            type="button"
            onClick={() => setPreset(btn.id as StrategyPreset)}
            className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
              preset === btn.id
                ? "bg-white/[0.11] text-white"
                : "text-slate-500 hover:text-slate-300"
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-slate-500">
          Memuat matriks *snapshot* kuantitatif{" "}
          {isUs ? "NYSE & NASDAQ" : "Bursa Efek Indonesia"}...
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-label">
                  <th className="pb-2.5 pr-2">Emiten & Sektor</th>
                  <th className="pb-2.5 pr-2 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("CHANGE")}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>Harga</span>
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="pb-2.5 pr-2 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("PE")}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>P/E • P/BV</span>
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="pb-2.5 pr-2 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("MOS")}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>Fair Value • MoS</span>
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="pb-2.5 pr-2">
                    <button
                      type="button"
                      onClick={() => toggleSort("ROE")}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>ROE • F-Score • Div</span>
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="pb-2.5 pr-2">Phase, RRG & Sinyal</th>
                  <th className="pb-2.5 pr-2">
                    <button
                      type="button"
                      onClick={() => toggleSort("BANDAR")}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>Flow HHI</span>
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="pb-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("CONFLUENCE")}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>Skor</span>
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {paginatedRows.map((row) => (
                  <tr
                    key={row.ticker}
                    onClick={() => onSelectTicker(row.ticker)}
                    className="group cursor-pointer transition hover:bg-white/[0.03]"
                  >
                    {/* 1. Emiten */}
                    <td className="py-2.5 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-num font-bold text-white group-hover:text-emerald-400">
                          {row.ticker}
                        </span>
                        {row.isSyariah && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.2 text-[9px] font-bold text-emerald-400">
                            {isUs ? "HALAL" : "SYARIAH"}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 max-w-[180px] truncate text-[11px] text-slate-500">
                        {row.name}
                      </div>
                      <div className="text-[10px] text-slate-600">
                        {row.sector}
                      </div>
                    </td>

                    {/* 2. Harga & Perubahan */}
                    <td className="py-2.5 pr-2 text-right">
                      <div className="font-num font-bold text-slate-100">
                        {formatPrice(row.close, row.currency)}
                      </div>
                      <div
                        className={`font-num text-[11px] font-semibold ${
                          row.changePercent >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        {row.changePercent > 0 ? "+" : ""}
                        {row.changePercent}%
                      </div>
                    </td>

                    {/* 3. Valuasi P/E & P/BV */}
                    <td className="py-2.5 pr-2 text-right">
                      <div className="font-num font-semibold text-slate-200">
                        {row.peTtm > 0 ? `${row.peTtm}x` : "N/A"}
                      </div>
                      <div className="font-num text-[11px] text-slate-500">
                        PBV {row.pbv}x
                      </div>
                    </td>

                    {/* 4. Nilai Intrinsik & Margin of Safety */}
                    <td className="py-2.5 pr-2 text-right">
                      <div className="font-num font-semibold text-slate-200">
                        {formatPlainPrice(row.fairValue, row.currency)}
                      </div>
                      <div
                        className={`font-num text-[11px] font-bold ${
                          row.marginOfSafetyPct >= 10
                            ? "text-emerald-400"
                            : row.marginOfSafetyPct <= -15
                              ? "text-amber-400"
                              : "text-slate-400"
                        }`}
                      >
                        {row.marginOfSafetyPct >= 0
                          ? `MoS +${row.marginOfSafetyPct}%`
                          : `Prem ${Math.abs(row.marginOfSafetyPct)}%`}
                      </div>
                    </td>

                    {/* 5. Kualitas ROE, Piotroski F-Score & Dividen */}
                    <td className="py-2.5 pr-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`font-num font-semibold ${
                            row.roePct >= 15
                              ? "text-emerald-400"
                              : row.roePct < 0
                                ? "text-rose-400"
                                : "text-slate-200"
                          }`}
                        >
                          ROE {row.roePct}%
                        </span>
                        <ToneBadge
                          tone={
                            row.piotroskiScore >= 7
                              ? "bull"
                              : row.piotroskiScore <= 3
                                ? "bear"
                                : "neutral"
                          }
                          mono
                        >
                          F-{row.piotroskiScore}/9
                        </ToneBadge>
                      </div>
                      <div className="font-num mt-0.5 text-[11px] text-slate-500">
                        Div {row.dividendYieldPct}% • {row.equityStyleLabel.split(" ")[0]}
                      </div>
                    </td>

                    {/* 6. Phase, RRG & Sinyal Teknikal */}
                    <td className="py-2.5 pr-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <ToneBadge tone={phaseTone(row.phase)}>
                          {row.phase}
                        </ToneBadge>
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
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10.5px] text-slate-400">
                        <span className="truncate max-w-[165px]">
                          {row.currentWave}
                        </span>
                        {row.latestDivergence && (
                          <span className="font-semibold text-sky-400">
                            • {row.latestDivergence.includes("BULL") ? "Bull Div" : "Bear Div"}
                          </span>
                        )}
                        {row.stochRsiBullCross && (
                          <span className="font-semibold text-emerald-400">
                            • Stoch %K&gt;%D
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 7. Bandar / Institutional Flow */}
                    <td className="py-2.5 pr-2">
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
                          {row.bandarScore > 0
                            ? `+${row.bandarScore}`
                            : row.bandarScore}
                        </span>
                        <ToneBadge tone="neutral" mono>
                          {row.topAccumulatorCode}
                        </ToneBadge>
                      </div>
                      <div className="font-num mt-0.5 text-[10.5px] text-slate-500">
                        Vol {row.volumeVsMaRatio}x MA20
                      </div>
                    </td>

                    {/* 8. Skor Konfluensi Total */}
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className={`font-num rounded-md px-2 py-0.5 text-xs font-extrabold ${
                            row.totalConfluenceScore >= 68
                              ? "bg-emerald-500/15 text-emerald-300"
                              : row.totalConfluenceScore <= 42
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-white/[0.06] text-slate-200"
                          }`}
                        >
                          {row.totalConfluenceScore}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:text-emerald-400" />
                      </div>
                    </td>
                  </tr>
                ))}

                {paginatedRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-xs text-slate-500"
                    >
                      Tidak ada emiten yang cocok dengan kombinasi filter saat ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Paginasi Bersih */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span>Tampilkan:</span>
              {[25, 50, 120].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPageSize(sz)}
                  className={`font-num rounded px-2 py-1 font-semibold ${
                    pageSize === sz
                      ? "bg-white/[0.1] text-white"
                      : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  {sz === 120 ? "Semua" : sz}
                </button>
              ))}
            </div>

            <div className="font-num flex items-center gap-2">
              <span>
                Halaman <strong className="text-white">{safePage}</strong> /{" "}
                {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-white/[0.08] p-1 text-slate-300 hover:bg-white/[0.06] disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                className="rounded-md border border-white/[0.08] p-1 text-slate-300 hover:bg-white/[0.06] disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
