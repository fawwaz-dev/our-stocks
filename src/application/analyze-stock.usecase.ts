import type { IBrokerDataPort } from "@/core/ports/broker-data.port";
import type { IFundamentalDataPort } from "@/core/ports/fundamental-data.port";
import type { IMarketDataPort } from "@/core/ports/market-data.port";
import type { StockHistoricalSignalAttribution } from "@/core/types/backtest";
import type { BrokerFlowAnalysis, BrokerPeriod } from "@/core/types/broker";
import type { FundamentalAnalysis } from "@/core/types/fundamental";
import {
  HORIZON_PRESETS,
  type Candle,
  type CandleInterval,
  type HorizonPreset,
  type InvestmentHorizon,
  type MarketRegion,
  type StockProfile,
  type TimeRange,
} from "@/core/types/market";
import type {
  ConfluenceVerdict,
  DivergenceSignal,
  ElliottWaveAnalysis,
  FrequencyAnalysis,
  FvgAnalysis,
  HarmonicAnalysis,
  IndicatorSnapshot,
  MarketPhaseAnalysis,
  RrgEntityLine,
  VpvrAnalysis,
} from "@/core/types/technical";
import type { TradingIdeaPlan } from "@/core/types/trading-idea";
import { analyzeBrokerFlow } from "@/core/engines/broker-flow";
import { computeConfluenceVerdict } from "@/core/engines/confluence";
import { detectDivergences } from "@/core/engines/divergence";
import { analyzeElliottWave } from "@/core/engines/elliott-wave";
import { analyzeFrequency } from "@/core/engines/frequency";
import { analyzeFairValueGaps } from "@/core/engines/fvg";
import { analyzeFundamentals } from "@/core/engines/fundamental";
import { analyzeHarmonicPatterns } from "@/core/engines/harmonic";
import { computeAllIndicators } from "@/core/engines/indicators";
import { analyzeMarketPhase } from "@/core/engines/market-phase";
import { computeRrgEntityLine } from "@/core/engines/rrg";
import { backtestHistoricalSignals } from "@/core/engines/signal-backtest";
import { generateTradingIdea } from "@/core/engines/trading-idea";
import { analyzeVpvr } from "@/core/engines/vpvr";

export interface StockCompleteAnalysisDTO {
  readonly profile: StockProfile;
  readonly benchmarkSymbol: string;
  readonly horizon: HorizonPreset;
  readonly range: TimeRange;
  readonly interval: CandleInterval;
  readonly isCustomOverride: boolean;
  readonly dataSource: "YAHOO_FINANCE" | "SYNTHETIC_FALLBACK";
  readonly frequencySource: "EXTERNAL_IDX" | "CALIBRATED_MODEL";
  readonly brokerSource: "EXTERNAL_API" | "SIMULATED_EOD";
  readonly lastUpdated: string;
  readonly quote: {
    readonly close: number;
    readonly change: number;
    readonly changePercent: number;
    readonly high: number;
    readonly low: number;
    readonly volumeLot: number;
    readonly frequency: number;
    readonly avgLotPerTx: number;
  };
  readonly confluence: ConfluenceVerdict;
  readonly candles: readonly Candle[];
  readonly dailyCandles: readonly Candle[];
  readonly indicators: IndicatorSnapshot;
  readonly marketPhase: MarketPhaseAnalysis;
  readonly elliottWave: ElliottWaveAnalysis;
  readonly divergences: readonly DivergenceSignal[];
  readonly fvg: FvgAnalysis;
  readonly harmonic: HarmonicAnalysis;
  readonly frequency: FrequencyAnalysis;
  readonly vpvr: VpvrAnalysis;
  readonly fundamentals: FundamentalAnalysis;
  readonly signalAttribution: StockHistoricalSignalAttribution;
  readonly tradingIdea: TradingIdeaPlan;
  readonly stockRrg: RrgEntityLine | null;
  readonly brokerFlow: BrokerFlowAnalysis;
}

export class AnalyzeStockUseCase {
  constructor(
    private readonly marketPort: IMarketDataPort,
    private readonly brokerPort: IBrokerDataPort,
    private readonly fundamentalPort: IFundamentalDataPort
  ) {}

  async execute(params: {
    ticker: string;
    region?: MarketRegion;
    horizon?: InvestmentHorizon;
    range?: TimeRange;
    interval?: CandleInterval;
    brokerPeriod?: BrokerPeriod;
  }): Promise<StockCompleteAnalysisDTO> {
    const horizonKey: InvestmentHorizon = params.horizon ?? "MEDIUM_SWING";
    const preset = HORIZON_PRESETS[horizonKey];

    const range: TimeRange = params.range ?? preset.defaultRange;
    const interval: CandleInterval = params.interval ?? "1D";
    const brokerPeriod: BrokerPeriod =
      params.brokerPeriod ?? preset.defaultBrokerPeriod;
    const isCustomOverride =
      range !== preset.defaultRange ||
      interval !== "1D" ||
      brokerPeriod !== preset.defaultBrokerPeriod;

    const dataset = await this.marketPort.getHistoricalCandles(
      params.ticker,
      range,
      params.region,
      interval
    );
    const { candles, profile } = dataset;

    const dailyDataset =
      interval === "1D"
        ? dataset
        : await this.marketPort.getHistoricalCandles(
            params.ticker,
            range,
            params.region,
            "1D"
          );

    const benchSymbol = this.marketPort.getBenchmarkSymbol(profile.region);
    const benchDataset = await this.marketPort.getHistoricalCandles(
      benchSymbol,
      range,
      profile.region,
      "1D"
    );

    const alignedIndicators = computeAllIndicators(candles);
    const marketPhase = analyzeMarketPhase(
      candles,
      alignedIndicators,
      preset.phaseLookbackBars
    );
    const elliottWave = analyzeElliottWave(
      candles,
      alignedIndicators.atr14Aligned,
      preset.waveSensitivityMultiplier
    );
    const divergences = detectDivergences(
      candles,
      alignedIndicators.rsi14Aligned,
      alignedIndicators.macdLineAligned,
      alignedIndicators.macdHistAligned,
      alignedIndicators.atr14Aligned,
      alignedIndicators.sma50Aligned
    );
    const fvg = analyzeFairValueGaps(candles, alignedIndicators.atr14Aligned);
    const harmonic = analyzeHarmonicPatterns(
      candles,
      alignedIndicators.atr14Aligned,
      preset.waveSensitivityMultiplier
    );
    const frequency = analyzeFrequency(
      candles,
      preset.frequencyMaPeriod,
      profile.lotSize
    );
    const vpvr = analyzeVpvr(candles, 24, profile.lotSize);

    const rrgLookback =
      horizonKey === "SHORT_SWING" ? 12 : horizonKey === "LONG_TERM" ? 32 : 20;
    const rrgStep =
      horizonKey === "SHORT_SWING" ? 2 : horizonKey === "LONG_TERM" ? 5 : 3;

    const stockRrg = computeRrgEntityLine({
      id: profile.ticker,
      name: profile.name,
      group: profile.sector,
      isSyariah: profile.isSyariah,
      indices: profile.indices,
      assetCandles: dailyDataset.candles,
      benchmarkCandles: benchDataset.candles,
      lookbackWindow: rrgLookback,
      tailPoints: 6,
      tailStepBars: rrgStep,
    });

    const brokerRaw = await this.brokerPort.getDailyBrokerActivities(
      profile.ticker,
      dailyDataset.candles,
      profile.region
    );
    const brokerFlow = analyzeBrokerFlow(
      dailyDataset.candles,
      brokerRaw.activities,
      this.brokerPort.listBrokers(profile.region),
      brokerPeriod,
      profile.lotSize
    );

    const last = candles[candles.length - 1];
    const prev = candles.length > 1 ? candles[candles.length - 2] : last;
    const rawChange = last.close - prev.close;
    const change =
      profile.currency === "USD"
        ? Number(rawChange.toFixed(2))
        : Math.round(rawChange);
    const changePercent =
      prev.close > 0 ? Number(((rawChange / prev.close) * 100).toFixed(2)) : 0;

    const rawFundamentals = await this.fundamentalPort.getFundamentalSnapshot(
      profile,
      last.close
    );
    const fundamentals = analyzeFundamentals(
      profile,
      last.close,
      rawFundamentals
    );

    const signalAttribution = backtestHistoricalSignals({
      ticker: profile.ticker,
      candles,
      aligned: alignedIndicators,
      horizon: horizonKey,
      brokerActivities: brokerRaw.activities,
      brokers: this.brokerPort.listBrokers(profile.region),
      lotSize: profile.lotSize,
    });

    const tradingIdea = generateTradingIdea({
      profile,
      horizon: horizonKey,
      currentPrice: last.close,
      indicators: alignedIndicators.snapshot,
      marketPhase,
      elliottWave,
      divergences,
      fvg,
      harmonic,
      vpvr,
      rrg: stockRrg,
      brokerFlow,
      fundamentals,
      signalAttribution,
    });

    const confluence = computeConfluenceVerdict({
      close: last.close,
      marketPhase,
      elliottWave,
      divergences,
      stochRsi: alignedIndicators.snapshot.stochRsi,
      fvg,
      harmonic,
      frequency,
      fundamentals,
      signalAttribution,
      brokerFlow,
    });

    return {
      profile,
      benchmarkSymbol: benchSymbol,
      horizon: preset,
      range,
      interval,
      isCustomOverride,
      dataSource: dataset.source,
      frequencySource: dataset.frequencySource,
      brokerSource: brokerRaw.source,
      lastUpdated: dataset.lastUpdated,
      quote: {
        close: last.close,
        change,
        changePercent,
        high: last.high,
        low: last.low,
        volumeLot: Math.round(last.volume / Math.max(1, profile.lotSize)),
        frequency: frequency.latestFrequency,
        avgLotPerTx: frequency.latestAvgLotPerTx,
      },
      confluence,
      candles,
      dailyCandles: dailyDataset.candles,
      indicators: alignedIndicators.snapshot,
      marketPhase,
      elliottWave,
      divergences,
      fvg,
      harmonic,
      frequency,
      vpvr,
      fundamentals,
      signalAttribution,
      tradingIdea,
      stockRrg,
      brokerFlow,
    };
  }
}
