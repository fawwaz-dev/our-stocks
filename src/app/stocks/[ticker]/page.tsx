"use client";

import { Suspense, use, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RotateCcw } from "lucide-react";
import type { StockCompleteAnalysisDTO } from "@/application/analyze-stock.usecase";
import { useAppContext } from "@/components/providers/AppContext";
import type { BrokerPeriod } from "@/core/types/broker";
import {
  HORIZON_PRESETS,
  type CandleInterval,
  type MarketRegion,
  type TimeRange,
} from "@/core/types/market";
import { HistoricalSignalEdgePanel } from "@/features/backtest-panel/HistoricalSignalEdgePanel";
import { BrokerFlowPanel } from "@/features/broker-panel/BrokerFlowPanel";
import { StockTechnicalChart } from "@/features/chart/StockTechnicalChart";
import { FundamentalAnalysisPanel } from "@/features/fundamental-panel/FundamentalAnalysisPanel";
import { StockHeroVerdict } from "@/features/hero/StockHeroVerdict";
import { TechnicalAnalysisPanel } from "@/features/technical-panel/TechnicalAnalysisPanel";

function StockDetailContent({ ticker }: { readonly ticker: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { region, horizon, recordViewedStock } = useAppContext();

  const queryRegion = searchParams.get("region")?.toUpperCase();
  const preferredRegion: MarketRegion =
    queryRegion === "US" || queryRegion === "IDX" ? queryRegion : region;

  const [rangeOverride, setRangeOverride] = useState<TimeRange | null>(null);
  const [intervalOverride, setIntervalOverride] =
    useState<CandleInterval>("1D");
  const [brokerPeriodOverride, setBrokerPeriodOverride] =
    useState<BrokerPeriod | null>(null);

  const [analysis, setAnalysis] = useState<StockCompleteAnalysisDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRangeOverride(null);
    setBrokerPeriodOverride(null);
  }, [horizon]);

  const effectiveRange = rangeOverride ?? HORIZON_PRESETS[horizon].defaultRange;
  const effectiveBrokerPeriod =
    brokerPeriodOverride ?? HORIZON_PRESETS[horizon].defaultBrokerPeriod;
  const isCustomOverride =
    rangeOverride !== null ||
    intervalOverride !== "1D" ||
    brokerPeriodOverride !== null;

  const fetchAnalysis = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/stocks/${encodeURIComponent(
          ticker
        )}?region=${preferredRegion}&horizon=${horizon}&range=${effectiveRange}&interval=${intervalOverride}&brokerPeriod=${effectiveBrokerPeriod}`
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error ?? "Gagal memuat analisa saham.");
      }
      const dto = json as StockCompleteAnalysisDTO;
      setAnalysis(dto);
      // Sinkronkan region & ticker ke Navbar secara otomatis berdasarkan profil aktual saham!
      recordViewedStock(
        dto.profile.region,
        dto.profile.ticker,
        dto.profile.sector
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  }, [
    ticker,
    preferredRegion,
    horizon,
    effectiveRange,
    intervalOverride,
    effectiveBrokerPeriod,
    recordViewedStock,
  ]);

  useEffect(() => {
    void fetchAnalysis();
  }, [fetchAnalysis]);

  if (errorMsg) {
    return (
      <div className="ui-card p-8 text-center text-sm text-rose-400">
        {errorMsg}
      </div>
    );
  }

  if (loading && !analysis) {
    return (
      <div className="ui-card p-16 text-center text-xs text-slate-500">
        Memuat analisis mendalam{" "}
        <span className="font-num font-bold text-slate-300">{ticker}</span>...
      </div>
    );
  }

  if (!analysis) return null;

  const { profile } = analysis;

  return (
    <div className="space-y-[21px]">
      {isCustomOverride && (
        <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
          <span>
            Filter lokal aktif (Candle {intervalOverride}, Rentang{" "}
            {effectiveRange}, Flow {effectiveBrokerPeriod}) berbeda dari bawaan
            Horizon {analysis.horizon.title}.
          </span>
          <button
            type="button"
            onClick={() => {
              setRangeOverride(null);
              setIntervalOverride("1D");
              setBrokerPeriodOverride(null);
            }}
            className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-200 hover:bg-amber-500/30"
          >
            <RotateCcw className="h-3 w-3" />
            Sinkronkan Kembali
          </button>
        </div>
      )}

      <StockHeroVerdict
        analysis={analysis}
        onOpenRrg={() => router.push("/rotation")}
      />

      <div className="grid-golden items-start">
        <StockTechnicalChart
          ticker={profile.ticker}
          region={profile.region}
          currency={profile.currency}
          lotSize={profile.lotSize}
          interval={analysis.interval}
          onChangeInterval={(iv) => setIntervalOverride(iv)}
          range={effectiveRange}
          onChangeRange={(r) =>
            setRangeOverride(
              r === HORIZON_PRESETS[horizon].defaultRange ? null : r
            )
          }
          candles={analysis.candles}
          indicators={analysis.indicators}
          elliottWave={analysis.elliottWave}
          divergences={analysis.divergences}
          fvg={analysis.fvg}
          harmonic={analysis.harmonic}
          frequency={analysis.frequency}
          vpvr={analysis.vpvr}
          marketPhase={analysis.marketPhase}
          tradingIdea={analysis.tradingIdea}
        />

        <TechnicalAnalysisPanel
          currentPrice={analysis.quote.close}
          region={profile.region}
          currency={profile.currency}
          lotSize={profile.lotSize}
          interval={analysis.interval}
          candles={analysis.candles}
          indicators={analysis.indicators}
          marketPhase={analysis.marketPhase}
          elliottWave={analysis.elliottWave}
          divergences={analysis.divergences}
          fvg={analysis.fvg}
          harmonic={analysis.harmonic}
          frequency={analysis.frequency}
          vpvr={analysis.vpvr}
        />
      </div>

      <HistoricalSignalEdgePanel
        ticker={profile.ticker}
        currency={profile.currency}
        interval={analysis.interval}
        attribution={analysis.signalAttribution}
      />

      <FundamentalAnalysisPanel
        ticker={profile.ticker}
        currentPrice={analysis.quote.close}
        currency={profile.currency}
        fundamentals={analysis.fundamentals}
      />

      <BrokerFlowPanel
        ticker={profile.ticker}
        region={profile.region}
        currency={profile.currency}
        candles={analysis.dailyCandles}
        brokerFlow={analysis.brokerFlow}
        onChangePeriod={(p) =>
          setBrokerPeriodOverride(
            p === HORIZON_PRESETS[horizon].defaultBrokerPeriod ? null : p
          )
        }
      />

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] pt-3 text-[11px] text-slate-600">
        <span>
          Pasar: {profile.region === "US" ? "United States (Wall Street)" : "Indonesia (BEI/IDX)"} • Horizon:{" "}
          {analysis.horizon.title} ({analysis.horizon.targetHoldingLabel})
        </span>
        <span className="font-num">
          OHLCV: {analysis.dataSource === "YAHOO_FINANCE" ? "Yahoo Finance" : "Calibrated Model"} • Flow:{" "}
          {analysis.brokerSource === "EXTERNAL_API" ? "External API" : "Institutional Model"}
        </span>
      </footer>
    </div>
  );
}

export default function StockDetailPage({
  params,
}: {
  readonly params: Promise<{ ticker: string }>;
}) {
  const resolved = use(params);
  const ticker = resolved.ticker.toUpperCase().replace(/\.JK$/i, "");

  return (
    <Suspense
      fallback={
        <div className="ui-card p-16 text-center text-xs text-slate-500">
          Memuat halaman emiten...
        </div>
      }
    >
      <StockDetailContent ticker={ticker} />
    </Suspense>
  );
}
