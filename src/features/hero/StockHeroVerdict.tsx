"use client";

import type { StockCompleteAnalysisDTO } from "@/application/analyze-stock.usecase";
import { ToneBadge, type SemanticTone } from "@/components/ui/primitives";
import type { ConfluenceBias, RrgQuadrant } from "@/core/types/technical";
import {
  formatPlainPrice,
  formatPrice,
  formatVolumeUnit,
  volumeUnitShort,
} from "@/lib/format";

interface StockHeroVerdictProps {
  readonly analysis: StockCompleteAnalysisDTO;
  readonly onOpenRrg?: () => void;
}

function biasTone(bias: ConfluenceBias): SemanticTone {
  switch (bias) {
    case "STRONG_BULLISH":
    case "BULLISH_BIAS":
      return "bull";
    case "BEARISH_CAUTION":
      return "bear";
    case "NEUTRAL_WAIT":
      return "neutral";
  }
}

function quadrantTone(q: RrgQuadrant): SemanticTone {
  switch (q) {
    case "LEADING":
      return "bull";
    case "IMPROVING":
      return "accent";
    case "WEAKENING":
      return "warn";
    case "LAGGING":
      return "bear";
  }
}

export function StockHeroVerdict({ analysis, onOpenRrg }: StockHeroVerdictProps) {
  const {
    profile,
    quote,
    confluence,
    horizon,
    stockRrg,
    benchmarkSymbol,
    tradingIdea,
  } = analysis;
  const { currency, region } = profile;
  const isUp = quote.change >= 0;
  const verdictTone = biasTone(confluence.bias);
  const unit = volumeUnitShort(region);

  return (
    <section className="grid-golden items-stretch">
      {/* KIRI (61.8%): Identitas, Negara/Bursa, Status Syariah, Indeks, RRG & Harga */}
      <div className="ui-card flex flex-col justify-between p-[21px]">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="font-num text-xl font-extrabold tracking-tight text-white">
                {profile.ticker}
              </h1>
              <span className="text-sm text-slate-400">{profile.name}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <ToneBadge tone={region === "US" ? "accent" : "neutral"}>
                {region === "US" ? `US • ${profile.board}` : `IDX • Papan ${profile.board.replace("_", " ")}`}
              </ToneBadge>
              <ToneBadge tone={profile.isSyariah ? "bull" : "neutral"}>
                {profile.isSyariah
                  ? region === "US"
                    ? "Shariah (S&P/DJIM)"
                    : "Syariah (DES/ISSI)"
                  : "Non-Syariah"}
              </ToneBadge>
              <ToneBadge tone="neutral">{profile.sector}</ToneBadge>
              {stockRrg && (
                <button
                  type="button"
                  onClick={onOpenRrg}
                  className="cursor-pointer transition hover:opacity-85"
                  title={`Lihat posisi rotasi terhadap ${benchmarkSymbol} pada RRG`}
                >
                  <ToneBadge tone={quadrantTone(stockRrg.currentQuadrant)}>
                    RRG: {stockRrg.currentQuadrant}
                  </ToneBadge>
                </button>
              )}
            </div>
          </div>

          {profile.indices.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-500">Indeks:</span>
              {profile.indices.map((idxCode) => (
                <span
                  key={idxCode}
                  className="font-num rounded bg-white/[0.04] px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-300"
                >
                  {idxCode}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Focal Anchor #1: Harga Penutupan & Perubahan Harian */}
        <div className="my-[14px] flex flex-wrap items-baseline gap-3">
          <span className="text-hero-num text-white">
            {formatPrice(quote.close, currency)}
          </span>
          <ToneBadge tone={isUp ? "bull" : "bear"} mono>
            {isUp ? "+" : ""}
            {formatPlainPrice(quote.change, currency)} ({isUp ? "+" : ""}
            {quote.changePercent}%)
          </ToneBadge>
        </div>

        {/* Micro-Tape Harian */}
        <div className="grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-[13px] sm:grid-cols-4">
          <div>
            <div className="text-label">Low – High</div>
            <div className="font-num mt-0.5 text-xs font-semibold text-slate-200">
              {formatPlainPrice(quote.low, currency)} –{" "}
              {formatPlainPrice(quote.high, currency)}
            </div>
          </div>
          <div>
            <div className="text-label">Volume</div>
            <div className="font-num mt-0.5 text-xs font-semibold text-slate-200">
              {formatVolumeUnit(quote.volumeLot, region)}
            </div>
          </div>
          <div>
            <div className="text-label">Frekuensi</div>
            <div className="font-num mt-0.5 text-xs font-semibold text-slate-200">
              {quote.frequency.toLocaleString("id-ID")}x
            </div>
          </div>
          <div>
            <div className="text-label">Ukuran / Match</div>
            <div className="font-num mt-0.5 text-xs font-bold text-slate-100">
              {quote.avgLotPerTx} {unit}/Tx
            </div>
          </div>
        </div>
      </div>

      {/* KANAN (38.2%): Sintesis Konfluensi & Level Eksekusi */}
      <div className="ui-card-focal flex flex-col justify-between p-[21px]">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-label">
              Confluence • {horizon.targetHoldingLabel.replace("Proyeksi ", "")}
            </span>
            <ToneBadge tone={verdictTone}>{confluence.label}</ToneBadge>
          </div>

          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span
              className={`text-hero-num ${
                verdictTone === "bull"
                  ? "text-emerald-400"
                  : verdictTone === "bear"
                    ? "text-rose-400"
                    : "text-slate-100"
              }`}
            >
              {confluence.convictionScore}
            </span>
            <span className="font-num text-xs text-slate-500">/ 100 Skor Konfluensi</span>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {confluence.pillars.map((p) => (
              <ToneBadge
                key={p.name}
                tone={
                  p.tone === "POSITIVE"
                    ? "bull"
                    : p.tone === "NEGATIVE"
                      ? "bear"
                      : "neutral"
                }
              >
                {p.value}
              </ToneBadge>
            ))}
          </div>
        </div>

        {/* Rencana Trading Eksekusi (Entry, Stop Loss, TP1, TP2 & Risk:Reward) */}
        <div className="mt-[16px] border-t border-white/[0.06] pt-[12px]">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-sky-300">
              {tradingIdea.setupLabel}
            </span>
            <span className="font-num text-slate-400">
              R:R{" "}
              <strong className="text-emerald-400">
                1 : {tradingIdea.rrTp1}
              </strong>{" "}
              (TP1) •{" "}
              <strong className="text-teal-300">
                1 : {tradingIdea.rrTp2}
              </strong>{" "}
              (TP2)
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div>
              <div className="text-label">Area Entry</div>
              <div className="font-num mt-0.5 text-xs font-bold text-white">
                {formatPlainPrice(tradingIdea.entryLow, currency)}–
                {formatPlainPrice(tradingIdea.entryHigh, currency)}
              </div>
            </div>
            <div>
              <div className="text-label text-rose-300">
                SL ({tradingIdea.stopLossPct}%)
              </div>
              <div className="font-num mt-0.5 text-xs font-bold text-rose-400">
                {formatPlainPrice(tradingIdea.stopLoss, currency)}
              </div>
            </div>
            <div>
              <div className="text-label text-emerald-300">
                TP1 (+{tradingIdea.tp1Pct}%)
              </div>
              <div className="font-num mt-0.5 text-xs font-bold text-emerald-400">
                {formatPlainPrice(tradingIdea.tp1, currency)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-label text-teal-300">
                TP2 (+{tradingIdea.tp2Pct}%)
              </div>
              <div className="font-num mt-0.5 text-xs font-bold text-teal-300">
                {formatPlainPrice(tradingIdea.tp2, currency)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
