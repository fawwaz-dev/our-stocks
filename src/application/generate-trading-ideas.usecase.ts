import type { IBrokerDataPort } from "@/core/ports/broker-data.port";
import type { IFundamentalDataPort } from "@/core/ports/fundamental-data.port";
import type { IMarketDataPort } from "@/core/ports/market-data.port";
import {
  HORIZON_PRESETS,
  type CurrencyCode,
  type InvestmentHorizon,
  type MarketRegion,
} from "@/core/types/market";
import type { TradingIdeaPlan } from "@/core/types/trading-idea";
import { analyzeBrokerFlow } from "@/core/engines/broker-flow";
import { detectDivergences } from "@/core/engines/divergence";
import { analyzeElliottWave } from "@/core/engines/elliott-wave";
import { analyzeFairValueGaps } from "@/core/engines/fvg";
import { analyzeFundamentals } from "@/core/engines/fundamental";
import { analyzeHarmonicPatterns } from "@/core/engines/harmonic";
import { computeAllIndicators } from "@/core/engines/indicators";
import { analyzeMarketPhase } from "@/core/engines/market-phase";
import { computeRrgEntityLine } from "@/core/engines/rrg";
import { backtestHistoricalSignals } from "@/core/engines/signal-backtest";
import { generateTradingIdea } from "@/core/engines/trading-idea";
import { analyzeVpvr } from "@/core/engines/vpvr";

export interface TradingIdeasCollectionDTO {
  readonly region: MarketRegion;
  readonly currency: CurrencyCode;
  readonly horizon: InvestmentHorizon;
  readonly generatedAt: string;
  readonly totalScanned: number;
  readonly actionableCount: number;
  readonly ideas: readonly TradingIdeaPlan[];
}

interface IdeasCacheEntry {
  readonly expiresAt: number;
  readonly payload: TradingIdeasCollectionDTO;
}

export class GenerateTradingIdeasUseCase {
  private readonly cache = new Map<string, IdeasCacheEntry>();
  private readonly ttlMs = 5 * 60 * 1000;

  constructor(
    private readonly marketPort: IMarketDataPort,
    private readonly brokerPort: IBrokerDataPort,
    private readonly fundamentalPort: IFundamentalDataPort
  ) {}

  async execute(
    horizonKey: InvestmentHorizon = "MEDIUM_SWING",
    region: MarketRegion = "IDX"
  ): Promise<TradingIdeasCollectionDTO> {
    const cacheKey = `${region}:${horizonKey}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.payload;
    }

    const preset = HORIZON_PRESETS[horizonKey];
    const currency: CurrencyCode = region === "US" ? "USD" : "IDR";
    const universe = await this.marketPort.listScreenerStocks(region);
    const benchSym = this.marketPort.getBenchmarkSymbol(region);
    const benchDataset = await this.marketPort.getHistoricalCandles(
      benchSym,
      preset.defaultRange,
      region,
      "1D",
      { preferCacheOrFast: true }
    );

    const rrgLookback =
      horizonKey === "SHORT_SWING" ? 12 : horizonKey === "LONG_TERM" ? 32 : 20;
    const rrgStep =
      horizonKey === "SHORT_SWING" ? 2 : horizonKey === "LONG_TERM" ? 5 : 3;
    const brokers = this.brokerPort.listBrokers(region);

    const allPlans = await Promise.all(
      universe.map(async (stock): Promise<TradingIdeaPlan> => {
        const ds = await this.marketPort.getHistoricalCandles(
          stock.ticker,
          preset.defaultRange,
          region,
          "1D",
          { preferCacheOrFast: true }
        );
        const { candles } = ds;
        const aligned = computeAllIndicators(candles);
        const phase = analyzeMarketPhase(
          candles,
          aligned,
          preset.phaseLookbackBars
        );
        const wave = analyzeElliottWave(
          candles,
          aligned.atr14Aligned,
          preset.waveSensitivityMultiplier
        );
        const divs = detectDivergences(
          candles,
          aligned.rsi14Aligned,
          aligned.macdLineAligned,
          aligned.macdHistAligned,
          aligned.atr14Aligned,
          aligned.sma50Aligned
        );
        const fvg = analyzeFairValueGaps(candles, aligned.atr14Aligned);
        const harmonic = analyzeHarmonicPatterns(
          candles,
          aligned.atr14Aligned,
          preset.waveSensitivityMultiplier
        );
        const vpvr = analyzeVpvr(candles, 24, stock.lotSize);
        const rrg = computeRrgEntityLine({
          id: stock.ticker,
          name: stock.name,
          group: stock.sector,
          assetCandles: candles,
          benchmarkCandles: benchDataset.candles,
          lookbackWindow: rrgLookback,
          tailPoints: 5,
          tailStepBars: rrgStep,
        });

        const brokerRaw = await this.brokerPort.getDailyBrokerActivities(
          stock.ticker,
          candles,
          region
        );
        const flow = analyzeBrokerFlow(
          candles,
          brokerRaw.activities,
          brokers,
          preset.defaultBrokerPeriod,
          stock.lotSize
        );

        const lastClose = candles[candles.length - 1].close;
        const rawFund = await this.fundamentalPort.getFundamentalSnapshot(
          stock,
          lastClose
        );
        const fundamentals = analyzeFundamentals(stock, lastClose, rawFund);

        const signalAttribution = backtestHistoricalSignals({
          ticker: stock.ticker,
          candles,
          aligned,
          horizon: horizonKey,
          brokerActivities: brokerRaw.activities,
          brokers,
          lotSize: stock.lotSize,
        });

        return generateTradingIdea({
          profile: stock,
          horizon: horizonKey,
          currentPrice: lastClose,
          indicators: aligned.snapshot,
          marketPhase: phase,
          elliottWave: wave,
          divergences: divs,
          fvg,
          harmonic,
          vpvr,
          rrg,
          brokerFlow: flow,
          fundamentals,
          signalAttribution,
        });
      })
    );

    const actionable = allPlans
      .filter((p) => p.status === "ACTIONABLE_BUY")
      .sort(
        (a, b) =>
          b.convictionScore - a.convictionScore || b.rrTp1 - a.rrTp1
      );

    // Apabila pasar sedang sangat korektif sehingga kandidat actionable sedikit, tampilkan minimal 8 kandidat terbaik
    const selectedIdeas =
      actionable.length >= 6
        ? actionable.slice(0, 24)
        : [...allPlans]
            .sort(
              (a, b) =>
                b.convictionScore - a.convictionScore || b.rrTp1 - a.rrTp1
            )
            .slice(0, 12);

    const payload: TradingIdeasCollectionDTO = {
      region,
      currency,
      horizon: horizonKey,
      generatedAt: new Date().toISOString(),
      totalScanned: universe.length,
      actionableCount: actionable.length,
      ideas: selectedIdeas,
    };

    this.cache.set(cacheKey, {
      expiresAt: Date.now() + this.ttlMs,
      payload,
    });

    return payload;
  }
}
