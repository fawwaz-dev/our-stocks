"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, ExternalLink, Newspaper } from "lucide-react";
import type { MarketPulseDTO } from "@/application/get-market-pulse.usecase";
import {
  CardSectionHeader,
  DataCell,
  ToneBadge,
  type SemanticTone,
} from "@/components/ui/primitives";
import { HORIZON_PRESETS } from "@/core/types/market";
import { formatPlainPrice, formatPrice } from "@/lib/format";

interface MarketHomeViewProps {
  readonly pulse: MarketPulseDTO | null;
  readonly loading: boolean;
}

function regimeTone(tone: "BULLISH" | "CAUTIOUS" | "NEUTRAL"): SemanticTone {
  switch (tone) {
    case "BULLISH":
      return "bull";
    case "CAUTIOUS":
      return "bear";
    case "NEUTRAL":
      return "warn";
  }
}

function quadrantTone(q: string): SemanticTone {
  if (q === "LEADING") return "bull";
  if (q === "IMPROVING") return "accent";
  if (q === "WEAKENING") return "warn";
  if (q === "LAGGING") return "bear";
  return "neutral";
}

export function MarketHomeView({ pulse, loading }: MarketHomeViewProps) {
  if (loading || !pulse) {
    return (
      <div className="ui-card p-16 text-center text-xs text-slate-500">
        Menghimpun kondisi indeks acuan, sebaran rotasi sektor, dan berita pasar terkini...
      </div>
    );
  }

  const {
    region,
    currency,
    benchmark,
    breadth,
    executiveConclusion,
    sectorConclusion,
    topSectors,
    spotlightStocks,
    news,
  } = pulse;
  const benchUp = benchmark.change >= 0;
  const preset = HORIZON_PRESETS[pulse.horizon];
  const isUs = region === "US";

  return (
    <div className="space-y-[21px]">
      {/* ROW 1 — GOLDEN RATIO: 61.8% Kesimpulan Eksekutif Pasar : 38.2% Benchmark & Breadth */}
      <section className="grid-golden items-stretch">
        <div className="ui-card-focal flex flex-col justify-between p-[21px] sm:p-[26px]">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ToneBadge tone={isUs ? "accent" : "bull"}>
                  {isUs ? "US Market • NYSE & NASDAQ" : "Indonesia • Bursa Efek Indonesia"}
                </ToneBadge>
                <span className="text-label">{preset.targetHoldingLabel}</span>
              </div>
              <ToneBadge tone={regimeTone(executiveConclusion.tone)}>
                {executiveConclusion.regimeLabel}
              </ToneBadge>
            </div>

            <h1 className="mt-3 text-xl font-bold leading-snug tracking-tight text-white sm:text-[22px]">
              {executiveConclusion.headline}
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {executiveConclusion.strategyGuide}
            </p>
          </div>

          <div className="mt-[21px] flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-[14px]">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500">Fokus Sektor:</span>
              {sectorConclusion.leadingItems.map((s) => (
                <ToneBadge key={s} tone="bull">
                  {s}
                </ToneBadge>
              ))}
              {sectorConclusion.sweetSpotItems.map((s) => (
                <ToneBadge key={s} tone="accent">
                  {s} (Improving)
                </ToneBadge>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <Link
                href="/rotation"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 font-semibold text-white transition hover:bg-white/[0.1]"
              >
                Rotasi Sektor RRG <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/screener"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                Buka Screener
              </Link>
            </div>
          </div>
        </div>

        {/* KANAN (38.2%): Benchmark Indeks Utama (IHSG atau S&P 500) & Breadth */}
        <div className="ui-card flex flex-col justify-between p-[21px]">
          <div>
            <CardSectionHeader
              label={isUs ? "US Equity Benchmark" : "IDX Equity Benchmark"}
              title={benchmark.name}
              right={<ToneBadge tone="neutral">{benchmark.phase}</ToneBadge>}
            />

            <div className="mt-3 flex flex-wrap items-baseline gap-3">
              <span className="text-hero-num text-white">
                {formatPlainPrice(benchmark.close, currency)}
              </span>
              <ToneBadge tone={benchUp ? "bull" : "bear"} mono>
                {benchUp ? "+" : ""}
                {formatPlainPrice(benchmark.change, currency)} ({benchUp ? "+" : ""}
                {benchmark.changePercent}%)
              </ToneBadge>
            </div>
          </div>

          <div className="mt-[16px] grid grid-cols-2 gap-2">
            <DataCell
              label={`Support – Res (${benchmark.symbol})`}
              value={`${formatPlainPrice(benchmark.support, currency)} – ${formatPlainPrice(
                benchmark.resistance,
                currency
              )}`}
              subtext={
                benchmark.rsi14 !== null ? `RSI(14) ${benchmark.rsi14}` : undefined
              }
            />
            <DataCell
              label="Fase Konstruktif"
              value={`${breadth.bullishPhaseCount} / ${breadth.totalTracked} Saham`}
              subtext="Markup & Accumulation"
              tone={
                breadth.bullishPhaseCount >= breadth.bearishPhaseCount
                  ? "bull"
                  : "bear"
              }
            />
            <DataCell
              label="Akumulasi Institusi"
              value={`${breadth.netAccumulationCount} Saham`}
              subtext="Indeks HHI >= +12"
              tone="bull"
            />
            <DataCell
              label={`Outperform ${benchmark.symbol}`}
              value={`${breadth.leadingImprovingCount} Saham`}
              subtext="Kuadran Leading & Improving"
            />
          </div>
        </div>
      </section>

      {/* ROW 1.5 — TOP 3 HIGH-CONVICTION TRADING IDEAS (ENTRY, SL, TP1, TP2 & R:R) */}
      {pulse.topTradingIdeas && pulse.topTradingIdeas.length > 0 && (
        <section className="ui-card p-[21px]">
          <CardSectionHeader
            label="Actionable Quant Setups"
            title="Top 3 Trading Ideas Berpotensi Tinggi (Lengkap Area Entry, SL & TP)"
            right={
              <Link
                href="/ideas"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:underline"
              >
                <span>Semua Trading Ideas & Kalkulator Lot</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />

          <div className="mt-3.5 grid grid-cols-1 gap-3 lg:grid-cols-3">
            {pulse.topTradingIdeas.map((idea) => (
              <Link
                key={idea.ticker}
                href={`/stocks/${idea.ticker}?region=${idea.region}`}
                className="ui-inset group flex flex-col justify-between p-3.5 transition hover:border-emerald-500/35"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-num text-sm font-extrabold text-white group-hover:text-emerald-400">
                        {idea.ticker}
                      </span>
                      {idea.isSyariah && (
                        <span className="rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold text-emerald-400">
                          {isUs ? "HALAL" : "SYARIAH"}
                        </span>
                      )}
                      <span className="truncate text-[11px] text-slate-400">
                        {idea.sector}
                      </span>
                    </div>
                    <ToneBadge tone="bull" mono>
                      1 : {idea.rrTp1} R:R
                    </ToneBadge>
                  </div>

                  <div className="mt-1 text-[11px] font-semibold text-sky-300">
                    {idea.setupLabel}
                  </div>

                  <div className="font-num mt-2.5 grid grid-cols-3 gap-1.5 text-[11px]">
                    <div className="rounded bg-white/[0.03] px-2 py-1.5">
                      <div className="text-[9.5px] uppercase text-slate-500">
                        Entry
                      </div>
                      <div className="font-bold text-white">
                        {formatPlainPrice(idea.entryMid, idea.currency)}
                      </div>
                    </div>
                    <div className="rounded bg-rose-500/10 px-2 py-1.5">
                      <div className="text-[9.5px] uppercase text-rose-300">
                        SL ({idea.stopLossPct}%)
                      </div>
                      <div className="font-bold text-rose-400">
                        {formatPlainPrice(idea.stopLoss, idea.currency)}
                      </div>
                    </div>
                    <div className="rounded bg-emerald-500/10 px-2 py-1.5">
                      <div className="text-[9.5px] uppercase text-emerald-300">
                        TP1 (+{idea.tp1Pct}%)
                      </div>
                      <div className="font-bold text-emerald-400">
                        {formatPlainPrice(idea.tp1, idea.currency)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="font-num mt-2.5 flex items-center justify-between border-t border-white/[0.05] pt-2 text-[10.5px] text-slate-400">
                  <span>
                    TP2{" "}
                    <strong className="text-teal-300">
                      {formatPrice(idea.tp2, idea.currency)}
                    </strong>{" "}
                    (+{idea.tp2Pct}%)
                  </span>
                  <span className="font-semibold text-emerald-400">
                    Score {idea.convictionScore}/100 →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ROW 2 — GOLDEN RATIO: 61.8% Berita & Katalis Pasar : 38.2% Sorotan Sektor & Emiten */}
      <section className="grid-golden items-start">
        <div className="ui-card p-[21px]">
          <CardSectionHeader
            label={isUs ? "Wall Street News & Catalysts" : "IDX Market News & Catalysts"}
            title={
              isUs
                ? "Berita & Katalis Penggerak Wall Street"
                : "Berita & Katalis Penggerak Bursa Indonesia"
            }
            right={
              <ToneBadge tone="neutral">
                {pulse.newsFeedSource === "LIVE_RSS" ? "Live Feed" : "Market Desk"}
              </ToneBadge>
            }
          />

          <div className="mt-[16px] divide-y divide-white/[0.05]">
            {news.map((item) => {
              const sentTone: SemanticTone =
                item.sentiment === "BULLISH"
                  ? "bull"
                  : item.sentiment === "BEARISH"
                    ? "bear"
                    : "neutral";

              return (
                <article key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 text-slate-400">
                      <Newspaper className="h-3.5 w-3.5 text-slate-500" />
                      <span className="font-semibold text-slate-300">
                        {item.source}
                      </span>
                      <span>•</span>
                      <span>
                        {new Date(item.publishedAt).toLocaleDateString("id-ID", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {item.relatedTickers.map((t) => (
                        <Link
                          key={t}
                          href={`/stocks/${t}?region=${region}`}
                          className="font-num rounded bg-white/[0.06] px-1.5 py-0.5 text-[10.5px] font-bold text-emerald-400 transition hover:bg-emerald-500/20"
                        >
                          {t}
                        </Link>
                      ))}
                      <ToneBadge tone={sentTone}>{item.sentiment}</ToneBadge>
                    </div>
                  </div>

                  <h3 className="mt-1.5 text-[14.5px] font-semibold leading-snug text-slate-100">
                    {item.url ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-baseline gap-1.5 transition hover:text-emerald-400"
                      >
                        <span>{item.title}</span>
                        <ExternalLink className="inline h-3 w-3 shrink-0 text-slate-500" />
                      </a>
                    ) : (
                      item.title
                    )}
                  </h3>

                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {item.summary}
                  </p>
                </article>
              );
            })}
          </div>
        </div>

        <aside className="flex flex-col gap-[21px]">
          <div className="ui-card p-[21px]">
            <CardSectionHeader
              label="Sector Leadership"
              title={isUs ? "Peringkat Sektor GICS AS" : "Peringkat Sektor BEI"}
              right={
                <Link
                  href="/rotation"
                  className="text-xs font-semibold text-emerald-400 hover:underline"
                >
                  Detail RRG →
                </Link>
              }
            />

            <div className="mt-[13px] divide-y divide-white/[0.04] text-xs">
              {topSectors.map((sec) => (
                <div
                  key={sec.id}
                  className="flex items-center justify-between py-2 first:pt-0 last:pb-0"
                >
                  <div>
                    <div className="font-semibold text-slate-100">{sec.name}</div>
                    <div className="font-num text-[10.5px] text-slate-500">
                      RS-Ratio {sec.rsRatio.toFixed(1)} • Mom {sec.rsMomentum.toFixed(1)}
                    </div>
                  </div>
                  <ToneBadge tone={quadrantTone(sec.currentQuadrant)}>
                    {sec.currentQuadrant}
                  </ToneBadge>
                </div>
              ))}
            </div>
          </div>

          <div className="ui-card p-[21px]">
            <CardSectionHeader
              label="Top Institutional Flow"
              title="Saham Akumulasi Terkuat"
              right={
                <Link
                  href="/screener"
                  className="text-xs font-semibold text-emerald-400 hover:underline"
                >
                  Semua →
                </Link>
              }
            />

            <div className="mt-[13px] divide-y divide-white/[0.04] text-xs">
              {spotlightStocks.map((st) => (
                <Link
                  key={st.ticker}
                  href={`/stocks/${st.ticker}?region=${region}`}
                  className="group flex items-center justify-between py-2.5 transition first:pt-0 last:pb-0 hover:opacity-90"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-num font-bold text-white group-hover:text-emerald-400">
                        {st.ticker}
                      </span>
                      {st.isSyariah && (
                        <span className="rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold text-emerald-400">
                          S
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500">{st.sector}</span>
                    </div>
                    <div className="font-num mt-0.5 text-[11px] text-slate-400">
                      Flow {st.bandarScore > 0 ? `+${st.bandarScore}` : st.bandarScore}{" "}
                      (Top {st.topBuyer}) • {st.rrgQuadrant}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-right">
                    <div>
                      <div className="font-num font-bold text-slate-100">
                        {formatPrice(st.close, st.currency)}
                      </div>
                      <div
                        className={`font-num text-[11px] font-semibold ${
                          st.changePercent >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {st.changePercent > 0 ? "+" : ""}
                        {st.changePercent}%
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-emerald-400" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}
