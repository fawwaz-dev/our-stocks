"use client";

import {
  CardSectionHeader,
  DataCell,
  ToneBadge,
  type SemanticTone,
} from "@/components/ui/primitives";
import type {
  AltmanZone,
  FundamentalAnalysis,
  ValuationRegime,
} from "@/core/types/fundamental";
import type { CurrencyCode } from "@/core/types/market";
import { formatPlainPrice, formatPrice } from "@/lib/format";

interface FundamentalAnalysisPanelProps {
  readonly ticker: string;
  readonly currentPrice: number;
  readonly currency: CurrencyCode;
  readonly fundamentals: FundamentalAnalysis;
}

function valuationTone(regime: ValuationRegime): SemanticTone {
  switch (regime) {
    case "DEEP_UNDERVALUED":
    case "UNDERVALUED":
      return "bull";
    case "FAIR_VALUE":
      return "neutral";
    case "PREMIUM_GROWTH":
      return "accent";
    case "OVERVALUED":
      return "warn";
  }
}

function altmanTone(zone: AltmanZone): SemanticTone {
  switch (zone) {
    case "SAFE":
      return "bull";
    case "GREY":
      return "warn";
    case "DISTRESS":
      return "bear";
  }
}

export function FundamentalAnalysisPanel({
  ticker,
  currentPrice,
  currency,
  fundamentals,
}: FundamentalAnalysisPanelProps) {
  const mos = fundamentals.marginOfSafetyPct;
  const valTone = valuationTone(fundamentals.valuationRegime);
  const fScore = fundamentals.piotroski.totalScore;

  // Posisi visual harga terhadap Nilai Intrinsik (50% = tepat di Fair Value)
  const ratioToFair =
    fundamentals.fairValue > 0 ? currentPrice / fundamentals.fairValue : 1;
  const gaugePct = Math.max(6, Math.min(94, Math.round(ratioToFair * 50)));

  const factorBars: readonly {
    readonly label: string;
    readonly score: number;
    readonly color: string;
  }[] = [
    {
      label: "Value (MoS & Yield)",
      score: fundamentals.factors.valueScore,
      color: "bg-emerald-400",
    },
    {
      label: "Quality (ROE / ROIC / QMJ)",
      score: fundamentals.factors.qualityScore,
      color: "bg-sky-400",
    },
    {
      label: "Growth (EPS & Revenue YoY)",
      score: fundamentals.factors.growthScore,
      color: "bg-violet-400",
    },
    {
      label: "Safety & Dividend",
      score: fundamentals.factors.incomeSafetyScore,
      color: "bg-amber-400",
    },
  ];

  return (
    <section className="grid-golden items-stretch">
      {/* KIRI (61.8%): Valuasi Intrinsik, Multiples vs Sektor, Profitabilitas & Pertumbuhan */}
      <div className="ui-card flex flex-col justify-between p-[21px]">
        <div>
          <CardSectionHeader
            label={`Fundamental & Valuation Quant • ${
              fundamentals.valuationMethod === "GORDON_ROE_PBV_BANK"
                ? "Gordon Growth ROE-PBV Model"
                : "2-Stage DCF + Graham + Sector Multiples"
            }`}
            title={`Estimasi Nilai Wajar ${ticker}: ${formatPrice(
              fundamentals.fairValue,
              currency
            )}`}
            right={
              <ToneBadge tone={valTone} mono>
                {mos >= 0 ? `MoS +${mos}%` : `Prem ${Math.abs(mos)}%`} •{" "}
                {fundamentals.valuationLabel}
              </ToneBadge>
            }
          />

          {/* Meter Harga Pasar vs Nilai Intrinsik */}
          <div className="ui-inset mt-[13px] p-3">
            <div className="font-num flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-emerald-400">Zona Diskon (Undervalued)</span>
              <span className="text-slate-300">
                Harga{" "}
                <strong className="text-white">
                  {formatPrice(currentPrice, currency)}
                </strong>{" "}
                vs Fair{" "}
                <strong className="text-emerald-300">
                  {formatPrice(fundamentals.fairValue, currency)}
                </strong>
              </span>
              <span className="text-amber-400">Zona Premi (Overvalued)</span>
            </div>

            <div className="relative mt-2 h-2 w-full rounded-full bg-white/[0.07]">
              {/* Penanda garis tengah Fair Value (50%) */}
              <span
                className="absolute -top-0.5 h-3 w-[2px] bg-emerald-400/70"
                style={{ left: "50%" }}
                title="1.00x Intrinsic Fair Value"
              />
              <div
                className={`h-2 rounded-full ${
                  mos >= 8
                    ? "bg-emerald-500/70"
                    : mos >= -12
                      ? "bg-sky-400/65"
                      : "bg-amber-400/70"
                }`}
                style={{ width: `${gaugePct}%` }}
              />
              <span
                className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded-full bg-white"
                style={{ left: `${gaugePct}%` }}
              />
            </div>
          </div>

          {/* Baris 1: Matriks Rasio Valuasi (vs Median Sektor) */}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <DataCell
              label="P/E (TTM)"
              value={fundamentals.peTtm > 0 ? `${fundamentals.peTtm}x` : "N/A"}
              subtext={`Sektor ${fundamentals.sectorMedianPe}x`}
              tone={
                fundamentals.peTtm > 0 &&
                fundamentals.peTtm < fundamentals.sectorMedianPe * 0.9
                  ? "bull"
                  : "default"
              }
            />
            <DataCell
              label="Forward P/E"
              value={
                fundamentals.peForward > 0
                  ? `${fundamentals.peForward}x`
                  : "N/A"
              }
              subtext={
                fundamentals.pegRatio > 0
                  ? `PEG ${fundamentals.pegRatio}x`
                  : "PEG —"
              }
            />
            <DataCell
              label="P/BV"
              value={`${fundamentals.pbv}x`}
              subtext={`Wajar ${fundamentals.justifiedPbv}x`}
              tone={
                fundamentals.pbv <= fundamentals.justifiedPbv
                  ? "bull"
                  : "default"
              }
            />
            <DataCell
              label="EV / EBITDA"
              value={`${fundamentals.evToEbitda}x`}
              subtext={`FCF Yield ${fundamentals.fcfYieldPct}%`}
            />
            <DataCell
              label="Div. Yield"
              value={`${fundamentals.dividendYieldPct}%`}
              subtext={`Payout ${fundamentals.payoutRatioPct}%`}
              tone={fundamentals.dividendYieldPct >= 4 ? "bull" : "default"}
            />
            <DataCell
              label="EPS (TTM)"
              value={formatPlainPrice(fundamentals.epsTtm, currency)}
              subtext={`BV ${formatPlainPrice(fundamentals.bvps, currency)}`}
            />
          </div>

          {/* Baris 2: Profitabilitas, Pertumbuhan & Solvabilitas */}
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <DataCell
              label="ROE"
              value={`${fundamentals.roePct}%`}
              subtext={`ROA ${fundamentals.roaPct}%`}
              tone={
                fundamentals.roePct >= 15
                  ? "bull"
                  : fundamentals.roePct < 5
                    ? "bear"
                    : "default"
              }
            />
            <DataCell
              label="ROIC"
              value={`${fundamentals.roicPct}%`}
              subtext="Return on Cap"
              tone={fundamentals.roicPct >= 13 ? "bull" : "default"}
            />
            <DataCell
              label="Net Margin"
              value={`${fundamentals.netMarginPct}%`}
              subtext={`OPM ${fundamentals.operatingMarginPct}%`}
            />
            <DataCell
              label="EPS YoY"
              value={`${fundamentals.epsGrowthYoYPct > 0 ? "+" : ""}${
                fundamentals.epsGrowthYoYPct
              }%`}
              subtext={`Rev ${fundamentals.revenueGrowthYoYPct > 0 ? "+" : ""}${
                fundamentals.revenueGrowthYoYPct
              }%`}
              tone={
                fundamentals.epsGrowthYoYPct >= 10
                  ? "bull"
                  : fundamentals.epsGrowthYoYPct < 0
                    ? "bear"
                    : "default"
              }
            />
            <DataCell
              label="Debt / Equity"
              value={`${fundamentals.debtToEquity}x`}
              subtext={`Int Cov ${fundamentals.interestCoverage}x`}
              tone={fundamentals.debtToEquity <= 0.6 ? "bull" : "default"}
            />
            <DataCell
              label="OCF / Net Inc"
              value={`${fundamentals.ocfToNetIncome}x`}
              subtext={
                fundamentals.ocfToNetIncome >= 1.0
                  ? "Cash-Backed"
                  : "Accrual Heavy"
              }
              tone={fundamentals.ocfToNetIncome >= 1.0 ? "bull" : "warn"}
            />
          </div>
        </div>

        <p className="mt-3 border-t border-white/[0.05] pt-2.5 text-xs text-slate-400">
          {fundamentals.summary}
        </p>
      </div>

      {/* KANAN (38.2%): Piotroski F-Score (0-9), Altman Z''-Score & 4-Factor Quant Radar */}
      <div className="ui-card flex flex-col justify-between p-[21px]">
        <div>
          <CardSectionHeader
            label="Academic Quality & Multi-Factor"
            title={fundamentals.styleLabel}
            right={
              <ToneBadge
                tone={
                  fundamentals.factors.compositeScore >= 70
                    ? "bull"
                    : fundamentals.factors.compositeScore <= 45
                      ? "bear"
                      : "accent"
                }
                mono
              >
                Quant {fundamentals.factors.compositeScore}/100
              </ToneBadge>
            }
          />

          {/* Piotroski F-Score (0 - 9) */}
          <div className="ui-inset mt-[13px] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                Piotroski F-Score
              </span>
              <span
                className={`font-num font-bold ${
                  fScore >= 7
                    ? "text-emerald-400"
                    : fScore >= 4
                      ? "text-amber-300"
                      : "text-rose-400"
                }`}
              >
                {fScore} / 9 ({fundamentals.piotroski.label})
              </span>
            </div>

            <div className="mt-2 grid grid-cols-9 gap-1">
              {Array.from({ length: 9 }, (_, i) => {
                const active = i < fScore;
                return (
                  <div
                    key={i}
                    className={`h-2 rounded-sm ${
                      active
                        ? fScore >= 7
                          ? "bg-emerald-400"
                          : "bg-amber-400"
                        : "bg-white/[0.07]"
                    }`}
                  />
                );
              })}
            </div>

            <div className="font-num mt-2 flex justify-between text-[10.5px] text-slate-500">
              <span>
                Profit {fundamentals.piotroski.profitabilityScore}/4
              </span>
              <span>
                Solvency {fundamentals.piotroski.leverageLiquidityScore}/3
              </span>
              <span>
                Efficiency {fundamentals.piotroski.efficiencyScore}/2
              </span>
            </div>
          </div>

          {/* Altman Z''-Score & Net Debt/EBITDA */}
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div className="ui-inset flex items-center justify-between px-3 py-2 text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  Altman Z&apos;&apos;-Score
                </div>
                <div className="font-num mt-0.5 text-sm font-bold text-white">
                  {fundamentals.altmanZScore}
                </div>
              </div>
              <ToneBadge tone={altmanTone(fundamentals.altmanZone)}>
                {fundamentals.altmanZone}
              </ToneBadge>
            </div>

            <div className="ui-inset flex items-center justify-between px-3 py-2 text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  Net Debt / EBITDA
                </div>
                <div className="font-num mt-0.5 text-sm font-bold text-white">
                  {fundamentals.netDebtToEbitda <= 0
                    ? "Net Cash"
                    : `${fundamentals.netDebtToEbitda}x`}
                </div>
              </div>
              <ToneBadge
                tone={
                  fundamentals.netDebtToEbitda <= 1.2
                    ? "bull"
                    : fundamentals.netDebtToEbitda <= 2.8
                      ? "neutral"
                      : "warn"
                }
              >
                {fundamentals.netDebtToEbitda <= 0 ? "Cash+" : "Lev"}
              </ToneBadge>
            </div>
          </div>

          {/* 4-Factor Quant Style Bars (AQR / Fama-French) */}
          <div className="mt-3 space-y-2">
            {factorBars.map((fb) => (
              <div key={fb.label}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">{fb.label}</span>
                  <span className="font-num font-bold text-slate-200">
                    {fb.score}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-white/[0.06]">
                  <div
                    className={`h-1.5 rounded-full ${fb.color}`}
                    style={{ width: `${fb.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
