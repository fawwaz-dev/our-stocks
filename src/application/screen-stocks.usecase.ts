import type { IBrokerDataPort } from "@/core/ports/broker-data.port";
import type { IMarketDataPort } from "@/core/ports/market-data.port";
import type { BandarStatus } from "@/core/types/broker";
import {
  HORIZON_PRESETS,
  type CurrencyCode,
  type InvestmentHorizon,
  type MarketRegion,
} from "@/core/types/market";
import type {
  DivergenceType,
  FrequencyFootprint,
  MarketPhaseType,
  RrgQuadrant,
} from "@/core/types/technical";
import { analyzeBrokerFlow } from "@/core/engines/broker-flow";
import { detectDivergences } from "@/core/engines/divergence";
import { analyzeElliottWave } from "@/core/engines/elliott-wave";
import { analyzeFrequency } from "@/core/engines/frequency";
import { analyzeFairValueGaps } from "@/core/engines/fvg";
import { analyzeHarmonicPatterns } from "@/core/engines/harmonic";
import { computeAllIndicators } from "@/core/engines/indicators";
import { analyzeMarketPhase } from "@/core/engines/market-phase";
import { computeRrgEntityLine } from "@/core/engines/rrg";
import { IDX_MAJOR_INDICES } from "@/infrastructure/market/idx-directory";
import { US_MAJOR_INDICES } from "@/infrastructure/market/us-directory";

export interface ScreenerRowDTO {
  readonly ticker: string;
  readonly name: string;
  readonly region: MarketRegion;
  readonly currency: CurrencyCode;
  readonly sector: string;
  readonly isSyariah: boolean;
  readonly indices: readonly string[];
  readonly close: number;
  readonly changePercent: number;
  readonly rsi14: number | null;
  readonly phase: MarketPhaseType;
  readonly rrgQuadrant: RrgQuadrant | null;
  readonly currentWave: string;
  readonly latestDivergence: DivergenceType | null;
  readonly freshBullishFvgCount: number;
  readonly harmonicPattern: string | null;
  readonly harmonicDirection: "BULLISH" | "BEARISH" | null;
  readonly frequencyFootprint: FrequencyFootprint;
  readonly spikeRatio: number;
  readonly avgLotPerTx: number;
  readonly bandarStatus: BandarStatus;
  readonly bandarScore: number;
  readonly topAccumulatorCode: string;
}

export class ScreenStocksUseCase {
  constructor(
    private readonly marketPort: IMarketDataPort,
    private readonly brokerPort: IBrokerDataPort
  ) {}

  async execute(
    horizonKey: InvestmentHorizon = "MEDIUM_SWING",
    region: MarketRegion = "IDX"
  ): Promise<{
    readonly region: MarketRegion;
    readonly availableIndices: readonly { code: string; label: string }[];
    readonly stocks: readonly ScreenerRowDTO[];
  }> {
    const preset = HORIZON_PRESETS[horizonKey];
    const stocks = await this.marketPort.listSupportedStocks(region);
    const benchSym = this.marketPort.getBenchmarkSymbol(region);
    const benchDataset = await this.marketPort.getHistoricalCandles(
      benchSym,
      preset.defaultRange,
      region
    );

    const rrgLookback =
      horizonKey === "SHORT_SWING" ? 12 : horizonKey === "LONG_TERM" ? 32 : 20;
    const rrgStep =
      horizonKey === "SHORT_SWING" ? 2 : horizonKey === "LONG_TERM" ? 5 : 3;

    const rows = await Promise.all(
      stocks.map(async (stock): Promise<ScreenerRowDTO> => {
        const dataset = await this.marketPort.getHistoricalCandles(
          stock.ticker,
          preset.defaultRange,
          region
        );
        const { candles } = dataset;
        const aligned = computeAllIndicators(candles);
        const phase = analyzeMarketPhase(candles, aligned, preset.phaseLookbackBars);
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
        const freq = analyzeFrequency(
          candles,
          preset.frequencyMaPeriod,
          stock.lotSize
        );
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

        const brokerData = await this.brokerPort.getDailyBrokerActivities(
          stock.ticker,
          candles,
          region
        );
        const flow = analyzeBrokerFlow(
          candles,
          brokerData.activities,
          this.brokerPort.listBrokers(region),
          preset.defaultBrokerPeriod,
          stock.lotSize
        );

        const last = candles[candles.length - 1];
        const prev = candles.length > 1 ? candles[candles.length - 2] : last;
        const changePercent =
          prev.close > 0
            ? Number((((last.close - prev.close) / prev.close) * 100).toFixed(2))
            : 0;

        const recentThresholdDate =
          candles[Math.max(0, candles.length - 25)]?.time ?? "";
        const freshDiv = divs.find((d) => d.endTime >= recentThresholdDate) ?? null;

        const hp = harmonic.primaryPattern;
        const harmonicPattern = hp
          ? `${hp.direction === "BULLISH" ? "Bull" : "Bear"} ${hp.name}${
              hp.status === "FORMING_PRZ" ? " (PRZ)" : ""
            }`
          : null;

        return {
          ticker: stock.ticker,
          name: stock.name,
          region: stock.region,
          currency: stock.currency,
          sector: stock.sector,
          isSyariah: stock.isSyariah,
          indices: stock.indices,
          close: last.close,
          changePercent,
          rsi14: aligned.rsi14Aligned[candles.length - 1]
            ? Number((aligned.rsi14Aligned[candles.length - 1] as number).toFixed(1))
            : null,
          phase: phase.phase,
          rrgQuadrant: rrg?.currentQuadrant ?? null,
          currentWave: wave.currentWave,
          latestDivergence: freshDiv?.type ?? null,
          freshBullishFvgCount: fvg.freshBullishCount,
          harmonicPattern,
          harmonicDirection: hp?.direction ?? null,
          frequencyFootprint: freq.footprint,
          spikeRatio: freq.latestSpikeRatio,
          avgLotPerTx: freq.latestAvgLotPerTx,
          bandarStatus: flow.status,
          bandarScore: flow.bandarScore,
          topAccumulatorCode: flow.topBuyers[0]?.broker.code ?? "-",
        };
      })
    );

    return {
      region,
      availableIndices: region === "US" ? US_MAJOR_INDICES : IDX_MAJOR_INDICES,
      stocks: rows.sort((a, b) => b.bandarScore - a.bandarScore),
    };
  }
}
