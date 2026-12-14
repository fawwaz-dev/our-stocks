"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import {
  CardSectionHeader,
  DataCell,
  ToneBadge,
  type SemanticTone,
} from "@/components/ui/primitives";
import {
  CANDLE_INTERVAL_META,
  type Candle,
  type CandleInterval,
  type CurrencyCode,
  type MarketRegion,
} from "@/core/types/market";
import type {
  DivergenceSignal,
  ElliottWaveAnalysis,
  FrequencyAnalysis,
  FvgAnalysis,
  HarmonicAnalysis,
  IndicatorSnapshot,
  MarketPhaseAnalysis,
  VpvrAnalysis,
} from "@/core/types/technical";
import {
  formatCompactVolumeUnit,
  formatPlainPrice,
  formatPrice,
  volumeUnitShort,
} from "@/lib/format";

interface TechnicalAnalysisPanelProps {
  readonly currentPrice: number;
  readonly region?: MarketRegion;
  readonly currency?: CurrencyCode;
  readonly lotSize?: number;
  readonly interval?: CandleInterval;
  readonly candles: readonly Candle[];
  readonly indicators: IndicatorSnapshot;
  readonly marketPhase: MarketPhaseAnalysis;
  readonly elliottWave: ElliottWaveAnalysis;
  readonly divergences: readonly DivergenceSignal[];
  readonly fvg: FvgAnalysis;
  readonly harmonic: HarmonicAnalysis;
  readonly frequency: FrequencyAnalysis;
  readonly vpvr: VpvrAnalysis;
}

type InspectorTab = "STRUCTURE" | "SMC_HARMONIC" | "MOMENTUM_FREQ";

function phaseTone(phase: MarketPhaseAnalysis["phase"]): SemanticTone {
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

function footprintLabel(fp: FrequencyAnalysis["footprint"]): {
  label: string;
  tone: SemanticTone;
  note: string;
} {
  switch (fp) {
    case "BANDAR_SPLIT_SPIKE":
      return {
        label: "Stealth Split-Order",
        tone: "warn",
        note: "Lonjakan frekuensi signifikan dengan ukuran order terjaga (indikasi pemecahan order institusi).",
      };
    case "INSTITUTIONAL_BLOCK":
      return {
        label: "Institutional Block",
        tone: "bull",
        note: "Ukuran rata-rata per transaksi membesar jauh di atas normal tanpa keramaian ritel.",
      };
    case "RETAIL_CHURN":
      return {
        label: "Retail Churn",
        tone: "bear",
        note: "Frekuensi padat namun ukuran order menyusut kecil (dominasi transaksi ritel).",
      };
    case "NORMAL_FLOW":
      return {
        label: "Equilibrium Flow",
        tone: "neutral",
        note: "Frekuensi dan ukuran rata-rata order berada dalam batas simpangan baku normal.",
      };
  }
}

export function TechnicalAnalysisPanel({
  currentPrice,
  region = "IDX",
  currency = "IDR",
  lotSize = 100,
  interval = "1D",
  candles,
  indicators,
  marketPhase,
  elliottWave,
  divergences,
  fvg,
  harmonic,
  frequency,
  vpvr,
}: TechnicalAnalysisPanelProps) {
  const [tab, setTab] = useState<InspectorTab>("STRUCTURE");

  const span = Math.max(0.01, marketPhase.resistanceLevel - marketPhase.supportLevel);
  const pricePosPct = Math.max(
    3,
    Math.min(97, Math.round(((currentPrice - marketPhase.supportLevel) / span) * 100))
  );

  const lotDivisor = Math.max(1, lotSize);
  const lastCandle = candles.length > 0 ? candles[candles.length - 1] : null;
  const latestVolQty = lastCandle
    ? Math.round(lastCandle.volume / lotDivisor)
    : 0;
  const latestVolMa20Qty =
    indicators.volumeSma20.length > 0
      ? Math.round(
          indicators.volumeSma20[indicators.volumeSma20.length - 1].value /
            lotDivisor
        )
      : latestVolQty;
  const volRatio =
    latestVolMa20Qty > 0 ? latestVolQty / latestVolMa20Qty : 1.0;

  const latestRsi =
    indicators.rsi14.length > 0
      ? indicators.rsi14[indicators.rsi14.length - 1].value
      : 50;
  const latestRsiMa =
    indicators.rsiSma14.length > 0
      ? indicators.rsiSma14[indicators.rsiSma14.length - 1].value
      : null;
  const latestStoch =
    indicators.stochRsi.length > 0
      ? indicators.stochRsi[indicators.stochRsi.length - 1]
      : null;
  const prevStoch =
    indicators.stochRsi.length > 1
      ? indicators.stochRsi[indicators.stochRsi.length - 2]
      : latestStoch;
  const latestSma20 =
    indicators.sma20.length > 0
      ? indicators.sma20[indicators.sma20.length - 1].value
      : null;
  const latestSma50 =
    indicators.sma50.length > 0
      ? indicators.sma50[indicators.sma50.length - 1].value
      : null;

  const rsiState: { label: string; tone: SemanticTone } =
    latestRsi >= 70
      ? { label: "Overbought", tone: "warn" }
      : latestRsi <= 30
        ? { label: "Oversold", tone: "bull" }
        : latestRsi >= 52
          ? { label: "Bullish Zone", tone: "bull" }
          : latestRsi <= 48
            ? { label: "Bearish Zone", tone: "bear" }
            : { label: "Neutral 50", tone: "neutral" };

  const rsiClampedPct = Math.max(2, Math.min(98, Math.round(latestRsi)));

  const hp = harmonic.primaryPattern;
  const fpMeta = footprintLabel(frequency.footprint);
  const smcBadgeCount = (hp ? 1 : 0) + fvg.activeZones.length;
  const momBadgeCount =
    divergences.length + (frequency.footprint !== "NORMAL_FLOW" ? 1 : 0);
  const unit = volumeUnitShort(region);

  return (
    <aside className="flex flex-col gap-[13px]">
      {/* Kartu Telemetri Utama: RSI (14), StochRSI (14,14,3,3) & MA Volume (20) */}
      <div className="ui-card p-[21px]">
        <CardSectionHeader
          label={`Momentum & Volume • ${CANDLE_INTERVAL_META[interval].fullLabel}`}
          title="RSI, StochRSI & MA Volume"
          right={
            <ToneBadge tone={rsiState.tone} mono>
              RSI {latestRsi.toFixed(1)} • {rsiState.label}
            </ToneBadge>
          }
        />

        {/* Bar Meter RSI (14) vs Signal SMA (14) */}
        <div className="ui-inset mt-[13px] p-3">
          <div className="font-num flex items-center justify-between text-[11px]">
            <span className="text-emerald-400">OS 30</span>
            <span className="text-slate-300">
              RSI(14) <strong className="text-sky-300">{latestRsi.toFixed(1)}</strong>
              {latestRsiMa !== null && (
                <>
                  {" "}
                  • Signal MA(14){" "}
                  <strong className="text-amber-300">
                    {latestRsiMa.toFixed(1)}
                  </strong>
                </>
              )}
            </span>
            <span className="text-rose-400">OB 70</span>
          </div>

          <div className="relative mt-2 h-1.5 w-full rounded-full bg-white/[0.07]">
            <div
              className="absolute top-0 h-1.5 bg-sky-500/20"
              style={{ left: "30%", width: "40%" }}
            />
            <span
              className="absolute -top-1 h-3.5 w-1 -translate-x-1/2 rounded-full bg-sky-400"
              style={{ left: `${rsiClampedPct}%` }}
            />
          </div>

          {/* Baris Stochastic RSI Chande & Kroll (14, 14, 3, 3) */}
          {latestStoch !== null && (
            <div className="mt-2.5 border-t border-white/[0.05] pt-2.5">
              <div className="font-num flex flex-wrap items-center justify-between gap-1 text-[11px]">
                <span className="text-slate-400">
                  StochRSI{" "}
                  <strong className="text-sky-300">
                    %K {latestStoch.k.toFixed(1)}
                  </strong>{" "}
                  /{" "}
                  <strong className="text-amber-300">
                    %D {latestStoch.d.toFixed(1)}
                  </strong>
                </span>
                <span
                  className={`font-semibold ${
                    latestStoch.k > latestStoch.d &&
                    Math.min(latestStoch.k, prevStoch?.k ?? latestStoch.k) <= 28
                      ? "text-emerald-400"
                      : latestStoch.k < latestStoch.d &&
                          Math.max(latestStoch.k, prevStoch?.k ?? latestStoch.k) >= 80
                        ? "text-rose-400"
                        : latestStoch.k >= 80
                          ? "text-amber-300"
                          : latestStoch.k <= 20
                            ? "text-emerald-300"
                            : "text-slate-400"
                  }`}
                >
                  {latestStoch.k > latestStoch.d &&
                  Math.min(latestStoch.k, prevStoch?.k ?? latestStoch.k) <= 28
                    ? "Bullish Cross (OS)"
                    : latestStoch.k < latestStoch.d &&
                        Math.max(latestStoch.k, prevStoch?.k ?? latestStoch.k) >= 80
                      ? "Bearish Cross (OB)"
                      : latestStoch.k >= 80
                        ? "Overbought (≥80)"
                        : latestStoch.k <= 20
                          ? "Oversold (≤20)"
                          : latestStoch.k >= latestStoch.d
                            ? "%K > %D (Naik)"
                            : "%K < %D (Melambat)"}
                </span>
              </div>

              <div className="relative mt-1.5 h-1.5 w-full rounded-full bg-white/[0.07]">
                <div
                  className="absolute top-0 h-1.5 bg-cyan-500/15"
                  style={{ left: "20%", width: "60%" }}
                />
                <span
                  className="absolute -top-1 h-3.5 w-1 -translate-x-1/2 rounded-full bg-cyan-300"
                  style={{
                    left: `${Math.max(2, Math.min(98, Math.round(latestStoch.k)))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Grid Volume vs MA Volume (20) */}
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <DataCell
            label={`Volume (${interval})`}
            value={formatCompactVolumeUnit(latestVolQty, region)}
          />
          <DataCell
            label="MA Volume (20)"
            value={formatCompactVolumeUnit(latestVolMa20Qty, region)}
            tone="warn"
            align="center"
          />
          <DataCell
            label="Vol / MA20"
            value={`${volRatio.toFixed(2)}x`}
            subtext={
              volRatio >= 1.25
                ? "Di Atas Rata-Rata"
                : volRatio < 0.75
                  ? "Volume Sepi"
                  : "Normal"
            }
            tone={
              volRatio >= 1.25 ? "bull" : volRatio < 0.75 ? "warn" : "default"
            }
            align="right"
          />
        </div>

        {(latestSma20 !== null || latestSma50 !== null) && (
          <div className="font-num mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] pt-2 text-[11px] text-slate-500">
            {latestSma20 !== null && (
              <span>
                SMA(20){" "}
                <strong
                  className={
                    currentPrice >= latestSma20
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }
                >
                  {formatPlainPrice(latestSma20, currency)}
                </strong>
              </span>
            )}
            {latestSma50 !== null && (
              <span>
                SMA(50){" "}
                <strong
                  className={
                    currentPrice >= latestSma50
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }
                >
                  {formatPlainPrice(latestSma50, currency)}
                </strong>
              </span>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.07] bg-[#0c111d] p-1 text-xs">
        <button
          type="button"
          onClick={() => setTab("STRUCTURE")}
          className={`rounded-lg py-1.5 font-semibold transition ${
            tab === "STRUCTURE"
              ? "bg-white/[0.09] text-white"
              : "text-slate-500 hover:text-slate-300"
          }`}
        >
          Wave & Phase
        </button>

        <button
          type="button"
          onClick={() => setTab("SMC_HARMONIC")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition ${
            tab === "SMC_HARMONIC"
              ? "bg-white/[0.09] text-white"
              : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span>FVG & VPVR</span>
          {smcBadgeCount > 0 && (
            <span className="font-num rounded bg-white/[0.08] px-1.5 text-[10px] text-slate-300">
              {smcBadgeCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab("MOMENTUM_FREQ")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition ${
            tab === "MOMENTUM_FREQ"
              ? "bg-white/[0.09] text-white"
              : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span>Div & Freq</span>
          {momBadgeCount > 0 && (
            <span className="font-num rounded bg-white/[0.08] px-1.5 text-[10px] text-slate-300">
              {momBadgeCount}
            </span>
          )}
        </button>
      </div>

      {tab === "STRUCTURE" && (
        <>
          <div className="ui-card p-[21px]">
            <CardSectionHeader
              label="Market Phase"
              title={marketPhase.stageLabel.replace("Weinstein ", "")}
              right={
                <ToneBadge tone={phaseTone(marketPhase.phase)}>
                  {marketPhase.phase}
                </ToneBadge>
              }
            />

            <div className="ui-inset mt-[13px] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-num font-semibold text-emerald-400">
                  Sup {formatPlainPrice(marketPhase.supportLevel, currency)}
                </span>
                <span className="font-num text-[11px] text-slate-400">
                  Posisi {pricePosPct}%
                </span>
                <span className="font-num font-semibold text-rose-400">
                  Res {formatPlainPrice(marketPhase.resistanceLevel, currency)}
                </span>
              </div>

              <div className="relative mt-2 h-1.5 w-full rounded-full bg-white/[0.07]">
                <div
                  className="h-1.5 rounded-full bg-emerald-500/70"
                  style={{ width: `${pricePosPct}%` }}
                />
                <span
                  className="absolute -top-1 h-3.5 w-1 -translate-x-1/2 rounded-full bg-white"
                  style={{ left: `${pricePosPct}%` }}
                />
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <DataCell
                label="Struktur MA"
                value={marketPhase.maAlignment}
                tone={
                  marketPhase.maAlignment === "BULLISH"
                    ? "bull"
                    : marketPhase.maAlignment === "BEARISH"
                      ? "bear"
                      : "default"
                }
              />
              <DataCell
                label="Rasio ATR"
                value={`${marketPhase.volatilityRatio}x`}
                align="center"
              />
              <DataCell
                label="Confidence"
                value={`${marketPhase.confidence}%`}
                align="right"
              />
            </div>

            {marketPhase.reasons[1] && (
              <p className="mt-2.5 text-xs text-slate-400">
                {marketPhase.reasons[1]}
              </p>
            )}
          </div>

          <div className="ui-card p-[21px]">
            <CardSectionHeader
              label={
                elliottWave.degreeLabel
                  ? `Elliott Wave • ${elliottWave.degreeLabel}`
                  : "Elliott Wave (CMT Rules)"
              }
              title={elliottWave.currentWave}
              right={
                <div className="flex items-center gap-1.5">
                  <ToneBadge
                    tone={
                      elliottWave.completionStatus === "COMPLETED"
                        ? "bull"
                        : "warn"
                    }
                  >
                    {elliottWave.completionStatus === "COMPLETED"
                      ? "Confirmed"
                      : "Developing"}
                  </ToneBadge>
                  <ToneBadge tone="accent" mono>
                    {elliottWave.confidence}%
                  </ToneBadge>
                </div>
              }
            />

            {elliottWave.points.length >= 2 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1 text-[11px]">
                {elliottWave.points.map((pt, idx) => (
                  <span key={`${pt.label}-${pt.time}`} className="inline-flex items-center gap-1">
                    {idx > 0 && <span className="text-slate-600">→</span>}
                    <span
                      className={`font-num rounded px-1.5 py-0.5 ${
                        pt.isDeveloping
                          ? "border border-fuchsia-400/35 bg-fuchsia-500/10 text-fuchsia-300"
                          : "bg-white/[0.05] text-slate-300"
                      }`}
                    >
                      ({pt.label}
                      {pt.isDeveloping ? "?" : ""}){" "}
                      {formatPlainPrice(pt.price, currency)}
                    </span>
                  </span>
                ))}
                {!elliottWave.points[elliottWave.points.length - 1]?.isDeveloping &&
                  elliottWave.projectedPath &&
                  elliottWave.projectedPath.length >= 2 && (
                    <span className="inline-flex items-center gap-1">
                      <span className="text-slate-600">⇢</span>
                      <span className="font-num rounded border border-fuchsia-400/35 bg-fuchsia-500/10 px-1.5 py-0.5 text-fuchsia-300">
                        (
                        {
                          elliottWave.projectedPath[
                            elliottWave.projectedPath.length - 1
                          ].label
                        }
                        ){" "}
                        {formatPlainPrice(
                          elliottWave.projectedPath[
                            elliottWave.projectedPath.length - 1
                          ].price,
                          currency
                        )}
                      </span>
                    </span>
                  )}
              </div>
            )}

            {elliottWave.fibonacciTargets.length > 0 && (
              <div className="ui-inset mt-[13px] divide-y divide-white/[0.05] px-3 py-1">
                {elliottWave.fibonacciTargets.map((t, idx) => (
                  <div
                    key={t.label}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <span className="text-slate-400">{t.label}</span>
                    <span
                      className={`font-num font-bold ${
                        idx === 0 ? "text-emerald-400" : "text-slate-200"
                      }`}
                    >
                      {formatPrice(t.price, currency)}
                    </span>
                  </div>
                ))}
                {elliottWave.invalidationLevel !== null && (
                  <div className="flex items-center justify-between py-2 text-xs">
                    <span className="text-slate-400">Batas Invalidasi</span>
                    <span className="font-num font-bold text-rose-400">
                      {formatPrice(elliottWave.invalidationLevel, currency)}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="mt-3 space-y-1.5">
              {elliottWave.ruleChecks.map((rule) => (
                <div
                  key={rule.ruleName}
                  className="flex items-start gap-2 text-xs"
                >
                  {rule.passed ? (
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-200">{rule.ruleName}</div>
                    <div className="font-num text-[11px] text-slate-500">
                      {rule.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === "SMC_HARMONIC" && (
        <>
          <div className="ui-card p-[21px]">
            <CardSectionHeader
              label="Harmonic Pattern (Carney XABCD)"
              title={
                hp
                  ? `${hp.direction === "BULLISH" ? "Bullish" : "Bearish"} ${hp.name}`
                  : "Tidak Ada Pola Aktif"
              }
              right={
                hp ? (
                  <ToneBadge
                    tone={hp.status === "COMPLETED" ? "warn" : "neutral"}
                    mono
                  >
                    {hp.status === "COMPLETED" ? "PRZ Aktif" : "Forming CD"} •{" "}
                    {hp.accuracy}%
                  </ToneBadge>
                ) : undefined
              }
            />

            {!hp ? (
              <p className="mt-3 text-xs text-slate-500">
                Belum ada urutan X-A-B-C-D pada rentang ini yang memenuhi batas rasio Fibonacci ketat Scott Carney.
              </p>
            ) : (
              <>
                <div className="mt-[13px] grid grid-cols-3 gap-2">
                  <DataCell label="AB / XA" value={hp.ratios.abXa} align="center" />
                  <DataCell label="BC / AB" value={hp.ratios.bcAb} align="center" />
                  <DataCell label="AD / XA" value={hp.ratios.adXa} align="center" />
                </div>

                <div className="ui-inset mt-2.5 divide-y divide-white/[0.05] px-3 py-1 text-xs">
                  <div className="flex items-center justify-between py-2">
                    <span className="text-slate-400">Potential Reversal Zone (D)</span>
                    <span className="font-num font-bold text-amber-300">
                      {formatPlainPrice(hp.przLow, currency)} –{" "}
                      {formatPlainPrice(hp.przHigh, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-slate-400">TP1 (0.382 AD) / TP2 (0.618 AD)</span>
                    <span className="font-num font-bold text-emerald-400">
                      {formatPlainPrice(hp.tp1, currency)} /{" "}
                      {formatPlainPrice(hp.tp2, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-slate-400">Invalidasi Pola</span>
                    <span className="font-num font-bold text-rose-400">
                      {formatPrice(hp.stopLoss, currency)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="ui-card p-[21px]">
            <CardSectionHeader
              label="Displacement Fair Value Gap"
              title={`${fvg.activeZones.length} Zona Belum Termitigasi`}
              right={
                <div className="flex gap-1">
                  <ToneBadge tone="bull" mono>
                    +{fvg.freshBullishCount}
                  </ToneBadge>
                  <ToneBadge tone="bear" mono>
                    -{fvg.freshBearishCount}
                  </ToneBadge>
                </div>
              }
            />

            <div className="mt-[13px] space-y-2">
              {fvg.nearestBullish && (
                <div className="ui-inset p-3">
                  <div className="flex items-center justify-between text-xs">
                    <ToneBadge tone="bull">
                      Demand FVG • {fvg.nearestBullish.status}
                    </ToneBadge>
                    <span className="font-num text-[11px] text-slate-500">
                      {fvg.nearestBullish.time}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="font-num text-sm font-bold text-white">
                      {formatPrice(fvg.nearestBullish.bottom, currency)} –{" "}
                      {formatPlainPrice(fvg.nearestBullish.top, currency)}
                    </span>
                    <span className="font-num text-xs text-emerald-400">
                      CE {formatPlainPrice(fvg.nearestBullish.midpoint, currency)}
                    </span>
                  </div>
                  <div className="font-num mt-1 flex justify-between text-[11px] text-slate-500">
                    <span>Terisi {fvg.nearestBullish.mitigatedPercent}%</span>
                    <span>Jarak {fvg.nearestBullish.distancePercent}%</span>
                  </div>
                </div>
              )}

              {fvg.nearestBearish && (
                <div className="ui-inset p-3">
                  <div className="flex items-center justify-between text-xs">
                    <ToneBadge tone="bear">
                      Supply FVG • {fvg.nearestBearish.status}
                    </ToneBadge>
                    <span className="font-num text-[11px] text-slate-500">
                      {fvg.nearestBearish.time}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="font-num text-sm font-bold text-white">
                      {formatPrice(fvg.nearestBearish.bottom, currency)} –{" "}
                      {formatPlainPrice(fvg.nearestBearish.top, currency)}
                    </span>
                    <span className="font-num text-xs text-rose-400">
                      CE {formatPlainPrice(fvg.nearestBearish.midpoint, currency)}
                    </span>
                  </div>
                  <div className="font-num mt-1 flex justify-between text-[11px] text-slate-500">
                    <span>Terisi {fvg.nearestBearish.mitigatedPercent}%</span>
                    <span>Jarak {fvg.nearestBearish.distancePercent}%</span>
                  </div>
                </div>
              )}

              {!fvg.nearestBullish && !fvg.nearestBearish && (
                <p className="text-xs text-slate-500">
                  Seluruh celah likuiditas pada rentang aktif telah tertutup penuh.
                </p>
              )}
            </div>
          </div>

          <div className="ui-card p-[21px]">
            <CardSectionHeader
              label="Volume Profile (Steidlmayer 70% VA)"
              title={`POC ${formatPrice(vpvr.pocPrice, currency)}`}
              right={
                <ToneBadge
                  tone={
                    vpvr.positionStatus === "ABOVE_VA"
                      ? "bull"
                      : vpvr.positionStatus === "BELOW_VA"
                        ? "bear"
                        : "neutral"
                  }
                >
                  {vpvr.positionStatus.replace(/_/g, " ")}
                </ToneBadge>
              }
            />

            <div className="mt-[13px] grid grid-cols-3 gap-2">
              <DataCell
                label="VAL (Bawah)"
                value={formatPlainPrice(vpvr.valPrice, currency)}
                tone="bull"
              />
              <DataCell
                label="POC (Magnet)"
                value={formatPlainPrice(vpvr.pocPrice, currency)}
                tone="warn"
                align="center"
              />
              <DataCell
                label="VAH (Atas)"
                value={formatPlainPrice(vpvr.vahPrice, currency)}
                tone="bear"
                align="right"
              />
            </div>

            <div className="font-num mt-2 flex justify-between text-[11px] text-slate-500">
              <span>Cakupan VA: {vpvr.valueAreaVolumePercent}% Vol</span>
              {vpvr.nearestLvnVacuum !== null && (
                <span>
                  LVN Vacuum: {formatPrice(vpvr.nearestLvnVacuum, currency)}
                </span>
              )}
            </div>
          </div>
        </>
      )}

      {tab === "MOMENTUM_FREQ" && (
        <>
          <div className="ui-card p-[21px]">
            <CardSectionHeader
              label="Microstructure Footprint"
              title={fpMeta.label}
              right={<ToneBadge tone={fpMeta.tone}>{frequency.latestSpikeRatio}x MA</ToneBadge>}
            />

            <div className="mt-[13px] grid grid-cols-3 gap-2">
              <DataCell
                label="Frekuensi"
                value={`${frequency.latestFrequency.toLocaleString("id-ID")}x`}
                subtext={`MA ${frequency.avgFrequency.toLocaleString("id-ID")}x`}
              />
              <DataCell
                label="Ukuran / Tx"
                value={`${frequency.latestAvgLotPerTx} ${unit}`}
                subtext={`Norm ${frequency.baselineAvgLotPerTx} ${unit}`}
                tone={
                  frequency.latestAvgLotPerTx >= frequency.baselineAvgLotPerTx * 1.25
                    ? "bull"
                    : "default"
                }
              />
              <DataCell
                label="Skor Anomali"
                value={`${frequency.latestAnalyzerScore}/100`}
                subtext={`${frequency.spikeCountRecent} Spike Baru`}
                tone={frequency.latestAnalyzerScore >= 71 ? "warn" : "default"}
              />
            </div>

            <p className="mt-2.5 text-xs text-slate-400">{fpMeta.note}</p>
          </div>

          <div className="ui-card p-[21px]">
            <CardSectionHeader
              label="Momentum Divergence"
              title="RSI (14) & MACD"
              right={
                <ToneBadge tone="neutral" mono>
                  {divergences.length}
                </ToneBadge>
              }
            />

            {divergences.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                Tidak ada sinyal Bullish / Bearish Divergence aktif pada pivot terakhir.
              </p>
            ) : (
              <div className="mt-[13px] space-y-2">
                {divergences.slice(0, 3).map((div) => {
                  const isBull = div.type.includes("BULLISH");
                  return (
                    <div key={div.id} className="ui-inset p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <ToneBadge tone={isBull ? "bull" : "bear"}>
                          {div.type.replace("_", " ")} • {div.indicator.replace("_", " ")}
                        </ToneBadge>
                        <span className="font-num text-[11px] font-semibold text-slate-300">
                          {div.strength}%
                        </span>
                      </div>

                      <div className="font-num mt-2 grid grid-cols-2 gap-2 text-[11.5px]">
                        <div>
                          <span className="text-slate-500">Harga: </span>
                          <span className="font-semibold text-slate-200">
                            {formatPlainPrice(div.startPrice, currency)} →{" "}
                            {formatPlainPrice(div.endPrice, currency)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-500">Osc: </span>
                          <span
                            className={`font-semibold ${
                              isBull ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {div.startIndicatorValue.toFixed(1)} →{" "}
                            {div.endIndicatorValue.toFixed(1)}
                          </span>
                        </div>
                      </div>

                      <div className="font-num mt-1 text-[10.5px] text-slate-500">
                        {div.startTime} → {div.endTime}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
