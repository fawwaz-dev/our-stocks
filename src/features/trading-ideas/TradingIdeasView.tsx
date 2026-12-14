"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ShieldAlert, Target } from "lucide-react";
import type { TradingIdeasCollectionDTO } from "@/application/generate-trading-ideas.usecase";
import { ToneBadge, type SemanticTone } from "@/components/ui/primitives";
import { HORIZON_PRESETS, type MarketRegion } from "@/core/types/market";
import type {
  TradeSetupType,
  TradingIdeaPlan,
} from "@/core/types/trading-idea";
import { formatCompactMoney, formatPlainPrice, formatPrice } from "@/lib/format";

interface TradingIdeasViewProps {
  readonly region: MarketRegion;
  readonly data: TradingIdeasCollectionDTO | null;
  readonly loading: boolean;
}

type SetupFilter = "ALL" | Exclude<TradeSetupType, "WAIT_FOR_TRIGGER">;

function setupTone(st: TradeSetupType): SemanticTone {
  switch (st) {
    case "PULLBACK_ACCUMULATION":
      return "bull";
    case "MOMENTUM_BREAKOUT":
      return "accent";
    case "REVERSAL_CONFLUENCE":
      return "warn";
    case "WAIT_FOR_TRIGGER":
      return "neutral";
  }
}

export function TradingIdeasView({
  region,
  data,
  loading,
}: TradingIdeasViewProps) {
  const isUs = region === "US";
  const [setupFilter, setSetupFilter] = useState<SetupFilter>("ALL");
  const [syariahOnly, setSyariahOnly] = useState(false);

  // Kalkulator Risiko Portofolio Van Tharp (1% Equity Risk Sizing)
  const [capitalInput, setCapitalInput] = useState<number>(
    isUs ? 10_000 : 100_000_000
  );
  const [riskPerTradePct, setRiskPerTradePct] = useState<number>(1.0);

  useEffect(() => {
    setCapitalInput(region === "US" ? 10_000 : 100_000_000);
    setSetupFilter("ALL");
  }, [region]);

  const filteredIdeas = useMemo(() => {
    if (!data) return [];
    return data.ideas.filter((idea) => {
      if (syariahOnly && !idea.isSyariah) return false;
      if (setupFilter !== "ALL" && idea.setupType !== setupFilter) return false;
      return true;
    });
  }, [data, syariahOnly, setupFilter]);

  const computePositionSize = (idea: TradingIdeaPlan) => {
    const safeCap = Math.max(0, capitalInput);
    const maxRiskMoney = safeCap * (riskPerTradePct / 100);
    const riskPerShare = Math.max(0.01, idea.entryMid - idea.stopLoss);
    const riskPerUnit = riskPerShare * Math.max(1, idea.lotSize);

    // Batasi nilai posisi maksimum 30% dari total modal agar portofolio tetap terdiversifikasi
    const maxUnitsByRisk = Math.floor(maxRiskMoney / riskPerUnit);
    const unitCost = idea.entryMid * Math.max(1, idea.lotSize);
    const maxUnitsByCap =
      unitCost > 0 ? Math.floor((safeCap * 0.3) / unitCost) : 0;

    const units = Math.max(0, Math.min(maxUnitsByRisk, maxUnitsByCap));
    const positionValue = units * unitCost;
    const actualRiskMoney = units * riskPerUnit;

    return {
      units,
      positionValue,
      actualRiskMoney,
    };
  };

  if (loading || !data) {
    return (
      <div className="ui-card p-16 text-center text-xs text-slate-500">
        Memindai konfluensi saham berpotensi tinggi beserta kalkulasi{" "}
        <span className="font-semibold text-slate-300">
          Area Entry, Stop Loss (SL), TP1 & TP2
        </span>
        ...
      </div>
    );
  }

  const horizonPreset = HORIZON_PRESETS[data.horizon];
  const unitLabel = isUs ? "Shares" : "Lot";

  return (
    <div className="space-y-[21px]">
      {/* Header & Kalkulator Position Sizing Portofolio */}
      <section className="ui-card p-[21px]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.06] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ToneBadge tone={isUs ? "accent" : "bull"}>
                {isUs ? "US Market • Wall Street" : "Indonesia • BEI / IDX"}
              </ToneBadge>
              <span className="text-label">
                Quantitative Trading Ideas • {horizonPreset.targetHoldingLabel}
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-extrabold tracking-tight text-white">
              Rencana Trading Berpotensi Tinggi ({filteredIdeas.length} Setup)
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Terfilter ketat dari {data.totalScanned} emiten menggunakan konfluensi
              fase pasar, aliran dana institusi, bukti *win-rate* historis, dan
              rasio *Risk:Reward* terukur.
            </p>
          </div>

          {/* Interactive Position Sizing Calculator (Van Tharp R-Multiple Rule) */}
          <div className="ui-inset flex flex-wrap items-center gap-3 px-3.5 py-2.5 text-xs">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Modal Portofolio ({data.currency})
              </label>
              <input
                type="number"
                min={0}
                step={isUs ? 1000 : 10_000_000}
                value={capitalInput}
                onChange={(e) => setCapitalInput(Number(e.target.value) || 0)}
                className="font-num mt-1 w-36 rounded-md border border-white/[0.1] bg-[#070a12] px-2.5 py-1 text-xs font-bold text-white focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Risiko Maks / Trade
              </span>
              <div className="mt-1 flex items-center gap-1">
                {[0.5, 1.0, 1.5, 2.0].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setRiskPerTradePct(pct)}
                    className={`font-num rounded px-2 py-1 text-[11px] font-bold transition ${
                      riskPerTradePct === pct
                        ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                        : "bg-[#070a12] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Filter Tipe Setup & Syariah */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.06] bg-[#070a12] p-1">
            {[
              { id: "ALL", label: "Semua Setup" },
              {
                id: "PULLBACK_ACCUMULATION",
                label: "Buy on Pullback (Demand)",
              },
              { id: "MOMENTUM_BREAKOUT", label: "Momentum Breakout" },
              {
                id: "REVERSAL_CONFLUENCE",
                label: "Reversal (Div / Harmonik)",
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSetupFilter(tab.id as SetupFilter)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                  setupFilter === tab.id
                    ? "bg-white/[0.11] text-white"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSyariahOnly((v) => !v)}
            className={`rounded-lg border px-3 py-1.5 font-semibold transition ${
              syariahOnly
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-white/[0.08] bg-[#070a12] text-slate-400 hover:text-slate-200"
            }`}
          >
            {isUs ? "Shariah Only (S&P)" : "Syariah Only (ISSI)"}
          </button>
        </div>
      </section>

      {/* Grid Kartu Trading Ideas */}
      {filteredIdeas.length === 0 ? (
        <div className="ui-card p-12 text-center text-xs text-slate-500">
          Tidak ada ide trading yang cocok dengan filter strategi saat ini.
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-[18px] lg:grid-cols-2">
          {filteredIdeas.map((idea) => {
            const sizing = computePositionSize(idea);
            return (
              <article
                key={idea.ticker}
                className="ui-card flex flex-col justify-between p-[21px] transition hover:border-white/[0.14]"
              >
                <div>
                  {/* Header Kartu Emiten & Skor Konviksi */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/stocks/${idea.ticker}?region=${idea.region}`}
                          className="font-num text-lg font-extrabold text-white transition hover:text-emerald-400"
                        >
                          {idea.ticker}
                        </Link>
                        {idea.isSyariah && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-400">
                            {isUs ? "HALAL" : "SYARIAH"}
                          </span>
                        )}
                        <ToneBadge tone={setupTone(idea.setupType)}>
                          {idea.setupLabel}
                        </ToneBadge>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        {idea.name} •{" "}
                        <span className="text-slate-500">{idea.sector}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="font-num text-sm font-extrabold text-white">
                        {formatPrice(idea.currentPrice, idea.currency)}
                      </div>
                      <div className="font-num text-[11px] font-bold text-emerald-400">
                        Conviction {idea.convictionScore}/100
                      </div>
                    </div>
                  </div>

                  {/* Tangga Eksekusi 4-Kolom: Area Entry | Stop Loss | TP1 | TP2 */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="ui-inset border-l-2 border-l-sky-400 p-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Area Entry
                      </div>
                      <div className="font-num mt-1 text-xs font-extrabold text-white">
                        {formatPlainPrice(idea.entryLow, idea.currency)} –{" "}
                        {formatPlainPrice(idea.entryHigh, idea.currency)}
                      </div>
                      <div className="font-num mt-0.5 text-[10px] text-sky-300">
                        Mid {formatPlainPrice(idea.entryMid, idea.currency)}
                      </div>
                    </div>

                    <div className="ui-inset border-l-2 border-l-rose-500 p-2.5">
                      <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                        <ShieldAlert className="h-3 w-3" />
                        <span>Stop Loss</span>
                      </div>
                      <div className="font-num mt-1 text-xs font-extrabold text-rose-400">
                        {formatPrice(idea.stopLoss, idea.currency)}
                      </div>
                      <div className="font-num mt-0.5 text-[10px] text-rose-300/80">
                        {idea.stopLossPct}% Risiko
                      </div>
                    </div>

                    <div className="ui-inset border-l-2 border-l-emerald-400 p-2.5">
                      <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                        <Target className="h-3 w-3" />
                        <span>Target 1 (TP1)</span>
                      </div>
                      <div className="font-num mt-1 text-xs font-extrabold text-emerald-400">
                        {formatPrice(idea.tp1, idea.currency)}
                      </div>
                      <div className="font-num mt-0.5 text-[10px] text-emerald-300/80">
                        +{idea.tp1Pct}% • 1:{idea.rrTp1}
                      </div>
                    </div>

                    <div className="ui-inset border-l-2 border-l-teal-300 p-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-300">
                        Target 2 (TP2)
                      </div>
                      <div className="font-num mt-1 text-xs font-extrabold text-teal-300">
                        {formatPrice(idea.tp2, idea.currency)}
                      </div>
                      <div className="font-num mt-0.5 text-[10px] text-teal-200/80">
                        +{idea.tp2Pct}% • 1:{idea.rrTp2}
                      </div>
                    </div>
                  </div>

                  {/* Katalis Konfluensi */}
                  {idea.catalysts.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {idea.catalysts.map((cat) => (
                        <span
                          key={cat}
                          className="font-num rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 text-[10.5px] font-medium text-slate-300"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
                    {idea.thesis}
                  </p>
                </div>

                {/* Footer Sizing Portofolio & Link Chart */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
                  <div className="font-num text-[11px] text-slate-400">
                    Sizing ({riskPerTradePct}% Risk):{" "}
                    <strong className="text-white">
                      {sizing.units.toLocaleString("id-ID")} {unitLabel}
                    </strong>{" "}
                    ({formatCompactMoney(sizing.positionValue, idea.currency)} •
                    Max Rugi{" "}
                    <span className="text-rose-400">
                      {formatCompactMoney(sizing.actualRiskMoney, idea.currency)}
                    </span>
                    )
                  </div>

                  <Link
                    href={`/stocks/${idea.ticker}?region=${idea.region}`}
                    className="inline-flex items-center gap-1 font-semibold text-emerald-400 transition hover:text-emerald-300"
                  >
                    <span>Buka Chart & Eksekusi</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
