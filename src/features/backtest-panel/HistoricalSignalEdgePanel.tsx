"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import {
  CardSectionHeader,
  DataCell,
  ToneBadge,
  type SemanticTone,
} from "@/components/ui/primitives";
import type {
  SignalBacktestStat,
  StockHistoricalSignalAttribution,
} from "@/core/types/backtest";
import {
  CANDLE_INTERVAL_META,
  type CandleInterval,
  type CurrencyCode,
} from "@/core/types/market";
import { formatPlainPrice } from "@/lib/format";

interface HistoricalSignalEdgePanelProps {
  readonly ticker: string;
  readonly currency: CurrencyCode;
  readonly interval: CandleInterval;
  readonly attribution: StockHistoricalSignalAttribution;
}

function categoryLabel(cat: SignalBacktestStat["category"]): {
  label: string;
  tone: SemanticTone;
} {
  switch (cat) {
    case "ORDER_FLOW":
      return { label: "Order Flow", tone: "bull" };
    case "TREND_BREAKOUT":
      return { label: "Breakout", tone: "accent" };
    case "MEAN_REVERSION":
      return { label: "Dip / Pullback", tone: "warn" };
    case "MOMENTUM":
      return { label: "Momentum", tone: "neutral" };
  }
}

export function HistoricalSignalEdgePanel({
  ticker,
  currency,
  interval,
  attribution,
}: HistoricalSignalEdgePanelProps) {
  const {
    forwardHoldingBars,
    evaluatedBarsCount,
    baselineWinRatePct,
    baselineAvgReturnPct,
    archetypeLabel,
    rankedSignals,
    activeProvenSignals,
    executiveSummary,
  } = attribution;

  const [selectedId, setSelectedId] = useState<string>(
    rankedSignals[0]?.id ?? ""
  );

  useEffect(() => {
    if (rankedSignals.length > 0) {
      const stillExists = rankedSignals.some((s) => s.id === selectedId);
      if (!stillExists) {
        setSelectedId(rankedSignals[0].id);
      }
    }
  }, [rankedSignals, selectedId]);

  if (rankedSignals.length === 0) return null;

  const focusedSignal =
    rankedSignals.find((s) => s.id === selectedId) ?? rankedSignals[0];
  const ivLabel = CANDLE_INTERVAL_META[interval].shortLabel;

  return (
    <section className="grid-golden items-stretch">
      {/* KIRI (61.8%): Papan Peringkat Indikator Paling Terbukti Secara Historis */}
      <div className="ui-card flex flex-col justify-between p-[21px]">
        <div>
          <CardSectionHeader
            label={`Historical Signal Backtest • ${evaluatedBarsCount} Bar Teruji (Proyeksi ${forwardHoldingBars}×${ivLabel})`}
            title={`Indikator Pemicu Kenaikan Paling Terbukti pada ${ticker}`}
            right={<ToneBadge tone="accent">{archetypeLabel}</ToneBadge>}
          />

          {/* Banner Pemicu Aktif bila ada sinyal teruji yang menyala sekarang */}
          {activeProvenSignals.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  <strong>Trigger Terbukti Sedang Aktif:</strong>{" "}
                  {activeProvenSignals.map((a) => a.label).join(" • ")}
                </span>
              </div>
              <span className="font-num font-bold text-emerald-300">
                WR {activeProvenSignals[0].winRatePct}% (
                {activeProvenSignals[0].sampleCount}x Historis)
              </span>
            </div>
          )}

          {/* Ringkasan Eksekutif vs Tolok Ukur Acak */}
          <div className="ui-inset mt-3 p-3 text-xs text-slate-300">
            <div className="font-num mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                Tolok Ukur Beli Acak ({ticker}):{" "}
                <strong className="text-slate-200">
                  Win Rate {baselineWinRatePct}%
                </strong>{" "}
                • Avg Return{" "}
                <strong className="text-slate-200">
                  {baselineAvgReturnPct > 0 ? "+" : ""}
                  {baselineAvgReturnPct}%
                </strong>
              </span>
              <span className="text-slate-500">
                Klik baris untuk melihat bukti tanggal kejadian →
              </span>
            </div>
            <p className="leading-relaxed text-slate-300">{executiveSummary}</p>
          </div>

          {/* Tabel Leaderboard Bukti Historis Indikator */}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-label">
                  <th className="pb-2 pr-2"># Indikator Pemicu</th>
                  <th className="pb-2 pr-2 text-center">Sampel</th>
                  <th className="pb-2 pr-2">Win Rate (vs Acak)</th>
                  <th className="pb-2 pr-2 text-right">
                    Avg {forwardHoldingBars} Bar
                  </th>
                  <th className="pb-2 pr-2 text-right">MFE / MAE</th>
                  <th className="pb-2 text-right">PF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {rankedSignals.map((sig, idx) => {
                  const isSelected = sig.id === focusedSignal.id;
                  const catMeta = categoryLabel(sig.category);
                  return (
                    <tr
                      key={sig.id}
                      onClick={() => setSelectedId(sig.id)}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? "bg-white/[0.06]"
                          : "hover:bg-white/[0.025]"
                      }`}
                    >
                      <td className="py-2.5 pr-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-num text-[11px] font-bold text-slate-500">
                            {idx + 1}.
                          </span>
                          <span className="font-semibold text-white">
                            {sig.label}
                          </span>
                          {sig.isActiveNow && (
                            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-emerald-300 ring-1 ring-emerald-500/40">
                              AKTIF
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-500">
                          <ToneBadge tone={catMeta.tone}>
                            {catMeta.label}
                          </ToneBadge>
                          {sig.reliability === "LIMITED_SAMPLE" && (
                            <span className="text-amber-400/80">
                              • Sampel Kecil
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="font-num py-2.5 pr-2 text-center font-semibold text-slate-300">
                        {sig.sampleCount}x
                      </td>

                      <td className="py-2.5 pr-2">
                        <div className="font-num flex items-center gap-1.5">
                          <span
                            className={`font-bold ${
                              sig.winRatePct >= 65
                                ? "text-emerald-400"
                                : sig.winRatePct < 45
                                  ? "text-rose-400"
                                  : "text-slate-200"
                            }`}
                          >
                            {sig.winRatePct}%
                          </span>
                          <span
                            className={`text-[10.5px] ${
                              sig.winRateLiftPct >= 0
                                ? "text-emerald-400/80"
                                : "text-rose-400/80"
                            }`}
                          >
                            ({sig.winRateLiftPct >= 0 ? "+" : ""}
                            {sig.winRateLiftPct}%)
                          </span>
                        </div>
                        <div className="mt-1 h-1 w-24 rounded-full bg-white/[0.07]">
                          <div
                            className={`h-1 rounded-full ${
                              sig.winRatePct >= 60
                                ? "bg-emerald-400"
                                : "bg-sky-400"
                            }`}
                            style={{
                              width: `${Math.min(100, Math.round(sig.winRatePct))}%`,
                            }}
                          />
                        </div>
                      </td>

                      <td className="font-num py-2.5 pr-2 text-right">
                        <div
                          className={`font-bold ${
                            sig.avgReturnPct > 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {sig.avgReturnPct > 0 ? "+" : ""}
                          {sig.avgReturnPct}%
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          α {sig.alphaVsBaselinePct > 0 ? "+" : ""}
                          {sig.alphaVsBaselinePct}%
                        </div>
                      </td>

                      <td className="font-num py-2.5 pr-2 text-right text-[11px]">
                        <span className="text-emerald-400">
                          +{sig.avgMfePct}%
                        </span>{" "}
                        /{" "}
                        <span className="text-rose-400">{sig.avgMaePct}%</span>
                      </td>

                      <td className="font-num py-2.5 text-right font-bold text-slate-200">
                        {sig.profitFactor}x
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* KANAN (38.2%): Audit Bukti Kejadian Historis (Realized Trigger Log) */}
      <div className="ui-card flex flex-col justify-between p-[21px]">
        <div>
          <CardSectionHeader
            label="Realized Signal Proof Log"
            title={focusedSignal.label}
            right={
              <ToneBadge
                tone={
                  focusedSignal.reliability === "PROVEN"
                    ? "bull"
                    : focusedSignal.reliability === "MODERATE"
                      ? "neutral"
                      : "warn"
                }
                mono
              >
                Edge {focusedSignal.edgeScore}/100
              </ToneBadge>
            }
          />

          <p className="mt-2 text-xs text-slate-400">
            {focusedSignal.ruleSummary}
          </p>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <DataCell
              label="Win / Total"
              value={`${focusedSignal.winCount} / ${focusedSignal.sampleCount}`}
              tone={focusedSignal.winRatePct >= 60 ? "bull" : "default"}
            />
            <DataCell
              label="Max Upside Rata2"
              value={`+${focusedSignal.avgMfePct}%`}
              tone="bull"
              align="center"
            />
            <DataCell
              label="Status Sekarang"
              value={focusedSignal.isActiveNow ? "AKTIF" : "IDLE"}
              tone={focusedSignal.isActiveNow ? "bull" : "default"}
              align="right"
            />
          </div>

          <div className="mt-3">
            <div className="text-label mb-2">
              Riwayat Kejadian Nyata Terakhir ({forwardHoldingBars}×{ivLabel}{" "}
              Hold)
            </div>
            <div className="space-y-2">
              {focusedSignal.recentSamples.map((smp) => {
                const won = smp.forwardReturnPct > 0;
                return (
                  <div
                    key={`${smp.triggerTime}-${smp.exitTime}`}
                    className="ui-inset px-3 py-2 text-xs"
                  >
                    <div className="font-num flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">
                        {smp.triggerTime} → {smp.exitTime}
                      </span>
                      <span
                        className={`font-bold ${
                          won ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {won ? "+" : ""}
                        {smp.forwardReturnPct}%
                      </span>
                    </div>
                    <div className="font-num mt-1 flex items-center justify-between text-[11px] text-slate-300">
                      <span>
                        Entry {formatPlainPrice(smp.entryPrice, currency)} → Exit{" "}
                        {formatPlainPrice(smp.exitPrice, currency)}
                      </span>
                      <span className="text-slate-500">
                        Peak{" "}
                        <strong className="text-emerald-400">
                          +{smp.maxUpsideMfePct}%
                        </strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-3 border-t border-white/[0.05] pt-2.5 text-[11px] text-slate-500">
          Metodologi kausal <em>Event-Study</em> tanpa bias masa depan (entri
          pada harga penutupan saat sinyal muncul, dengan <em>cooldown</em>{" "}
          anti-tumpang-tindih).
        </div>
      </div>
    </section>
  );
}
