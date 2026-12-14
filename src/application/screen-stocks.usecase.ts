import type { IBrokerDataPort } from "@/core/ports/broker-data.port";
import type { IFundamentalDataPort } from "@/core/ports/fundamental-data.port";
import type { IMarketDataPort } from "@/core/ports/market-data.port";
import type { BandarStatus } from "@/core/types/broker";
import type {
  QuantEquityStyle,
  ValuationRegime,
} from "@/core/types/fundamental";
import {
  HORIZON_PRESETS,
  type Candle,
  type CurrencyCode,
  type HorizonPreset,
  type InvestmentHorizon,
  type LiquidityTier,
  type MarketRegion,
  type StockProfile,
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
import { analyzeFundamentals } from "@/core/engines/fundamental";
import { analyzeHarmonicPatterns } from "@/core/engines/harmonic";
import { computeAllIndicators } from "@/core/engines/indicators";
import { analyzeMarketPhase } from "@/core/engines/market-phase";
import { computeRrgEntityLine } from "@/core/engines/rrg";
import {
  IDX_MAJOR_INDICES,
  IDX_SECTORS,
} from "@/infrastructure/market/idx-directory";
import {
  US_MAJOR_INDICES,
  US_SECTORS,
} from "@/infrastructure/market/us-directory";
import type {
  ScreenerSnapshotRecord,
  ScreenerSnapshotStore,
} from "@/infrastructure/screener/screener-snapshot.store";

export interface ScreenerRowDTO {
  readonly ticker: string;
  readonly name: string;
  readonly region: MarketRegion;
  readonly currency: CurrencyCode;
  readonly sector: string;
  readonly isSyariah: boolean;
  readonly liquidityTier: LiquidityTier;
  readonly indices: readonly string[];
  readonly dataSource: "YAHOO_FINANCE" | "SYNTHETIC_FALLBACK";
  readonly close: number;
  readonly changePercent: number;
  readonly rsi14: number | null;
  readonly stochRsiK: number | null;
  readonly stochRsiD: number | null;
  readonly stochRsiBullCross: boolean;
  readonly volumeVsMaRatio: number;

  // Teknikal & Rotasi
  readonly phase: MarketPhaseType;
  readonly rrgQuadrant: RrgQuadrant | null;
  readonly currentWave: string;
  readonly latestDivergence: DivergenceType | null;
  readonly freshBullishFvgCount: number;
  readonly harmonicPattern: string | null;
  readonly harmonicDirection: "BULLISH" | "BEARISH" | null;

  // Mikrostruktur & Aliran Institusi / Broker
  readonly frequencyFootprint: FrequencyFootprint;
  readonly spikeRatio: number;
  readonly avgLotPerTx: number;
  readonly bandarStatus: BandarStatus;
  readonly bandarScore: number;
  readonly topAccumulatorCode: string;

  // Fundamental, Valuasi & Kualitas Neraca (Quant Multi-Factor)
  readonly peTtm: number;
  readonly pbv: number;
  readonly fairValue: number;
  readonly marginOfSafetyPct: number;
  readonly roePct: number;
  readonly roicPct: number;
  readonly dividendYieldPct: number;
  readonly piotroskiScore: number;
  readonly quantFundamentalScore: number;
  readonly valuationRegime: ValuationRegime;
  readonly equityStyle: QuantEquityStyle;
  readonly equityStyleLabel: string;
  /** Skor Komposit Total (Technical + Institutional Flow + Fundamental Quant, 0 - 100) */
  readonly totalConfluenceScore: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ScreenStocksUseCase {
  private readonly batchOffsets = new Map<string, number>();

  constructor(
    private readonly marketPort: IMarketDataPort,
    private readonly brokerPort: IBrokerDataPort,
    private readonly fundamentalPort: IFundamentalDataPort,
    private readonly snapshotStore: ScreenerSnapshotStore
  ) {}

  private async computeSingleScreenerRow(params: {
    readonly stock: StockProfile;
    readonly region: MarketRegion;
    readonly preset: HorizonPreset;
    readonly benchCandles: readonly Candle[];
    readonly rrgLookback: number;
    readonly rrgStep: number;
    readonly preferCacheOrFast: boolean;
  }): Promise<ScreenerRowDTO> {
    const {
      stock,
      region,
      preset,
      benchCandles,
      rrgLookback,
      rrgStep,
      preferCacheOrFast,
    } = params;

    const dataset = await this.marketPort.getHistoricalCandles(
      stock.ticker,
      preset.defaultRange,
      region,
      "1D",
      { preferCacheOrFast }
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
      benchmarkCandles: benchCandles,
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

    const rawFund = await this.fundamentalPort.getFundamentalSnapshot(
      stock,
      last.close
    );
    const fund = analyzeFundamentals(stock, last.close, rawFund);

    const volMaArr = aligned.snapshot.volumeSma20;
    const latestVolMa =
      volMaArr.length > 0 ? volMaArr[volMaArr.length - 1].value : last.volume;
    const volumeVsMaRatio =
      latestVolMa > 0 ? Number((last.volume / latestVolMa).toFixed(2)) : 1.0;

    const recentThresholdDate =
      candles[Math.max(0, candles.length - 25)]?.time ?? "";
    const freshDiv = divs.find((d) => d.endTime >= recentThresholdDate) ?? null;

    const hp = harmonic.primaryPattern;
    const harmonicPattern = hp
      ? `${hp.direction === "BULLISH" ? "Bull" : "Bear"} ${hp.name}${
          hp.status === "FORMING_PRZ" ? " (PRZ)" : ""
        }`
      : null;

    const stochArr = aligned.snapshot.stochRsi;
    const latestStoch =
      stochArr.length > 0 ? stochArr[stochArr.length - 1] : null;
    const prevStoch =
      stochArr.length > 1 ? stochArr[stochArr.length - 2] : latestStoch;
    const stochRsiBullCross =
      latestStoch !== null &&
      latestStoch.k > latestStoch.d &&
      Math.min(latestStoch.k, prevStoch?.k ?? latestStoch.k) <= 32;

    // Skor Konfluensi Total Multi-Faktor (Teknikal 35% + Bandar Flow 35% + Fundamental Quant 30%)
    const techScore =
      (phase.phase === "MARKUP"
        ? 82
        : phase.phase === "ACCUMULATION"
          ? 70
          : phase.phase === "DISTRIBUTION"
            ? 38
            : 25) +
      (rrg?.currentQuadrant === "LEADING"
        ? 10
        : rrg?.currentQuadrant === "IMPROVING"
          ? 6
          : -4) +
      (stochRsiBullCross ? 6 : 0);
    const flowNorm = Math.max(10, Math.min(96, 50 + flow.bandarScore * 0.55));
    const totalConfluenceScore = Math.round(
      Math.max(
        10,
        Math.min(
          98,
          techScore * 0.35 + flowNorm * 0.35 + fund.factors.compositeScore * 0.3
        )
      )
    );

    return {
      ticker: stock.ticker,
      name: stock.name,
      region: stock.region,
      currency: stock.currency,
      sector: stock.sector,
      isSyariah: stock.isSyariah,
      liquidityTier: stock.liquidityTier ?? "TIER_2_MIDCAP",
      indices: stock.indices,
      dataSource: dataset.source,
      close: last.close,
      changePercent,
      rsi14: aligned.rsi14Aligned[candles.length - 1]
        ? Number((aligned.rsi14Aligned[candles.length - 1] as number).toFixed(1))
        : null,
      stochRsiK: latestStoch ? Number(latestStoch.k.toFixed(1)) : null,
      stochRsiD: latestStoch ? Number(latestStoch.d.toFixed(1)) : null,
      stochRsiBullCross,
      volumeVsMaRatio,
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
      peTtm: fund.peTtm,
      pbv: fund.pbv,
      fairValue: fund.fairValue,
      marginOfSafetyPct: fund.marginOfSafetyPct,
      roePct: fund.roePct,
      roicPct: fund.roicPct,
      dividendYieldPct: fund.dividendYieldPct,
      piotroskiScore: fund.piotroski.totalScore,
      quantFundamentalScore: fund.factors.compositeScore,
      valuationRegime: fund.valuationRegime,
      equityStyle: fund.style,
      equityStyleLabel: fund.styleLabel,
      totalConfluenceScore,
    };
  }

  async execute(
    horizonKey: InvestmentHorizon = "MEDIUM_SWING",
    region: MarketRegion = "IDX",
    options?: { readonly syncLiveBatch?: boolean }
  ): Promise<ScreenerSnapshotRecord> {
    const preset = HORIZON_PRESETS[horizonKey];
    const universe = await this.marketPort.listScreenerStocks(region);
    const availableIndices =
      region === "US" ? US_MAJOR_INDICES : IDX_MAJOR_INDICES;
    const availableSectors = region === "US" ? US_SECTORS : IDX_SECTORS;

    // 1. Cek Snapshot Valid (< 15 menit)
    const existing = await this.snapshotStore.getValidSnapshot(
      region,
      horizonKey
    );

    if (existing && !options?.syncLiveBatch) {
      return existing;
    }

    const benchSym = this.marketPort.getBenchmarkSymbol(region);
    const benchDataset = await this.marketPort.getHistoricalCandles(
      benchSym,
      preset.defaultRange,
      region,
      "1D",
      { preferCacheOrFast: !options?.syncLiveBatch }
    );

    const rrgLookback =
      horizonKey === "SHORT_SWING" ? 12 : horizonKey === "LONG_TERM" ? 32 : 20;
    const rrgStep =
      horizonKey === "SHORT_SWING" ? 2 : horizonKey === "LONG_TERM" ? 5 : 3;

    // 2. Bila belum ada snapshot sama sekali, bangun full snapshot 116+ IDX / 90+ US secara instan (< 350ms)
    let baseRows: ScreenerRowDTO[];
    if (!existing) {
      baseRows = await Promise.all(
        universe.map((stock) =>
          this.computeSingleScreenerRow({
            stock,
            region,
            preset,
            benchCandles: benchDataset.candles,
            rrgLookback,
            rrgStep,
            preferCacheOrFast: true,
          })
        )
      );
      baseRows.sort((a, b) => b.totalConfluenceScore - a.totalConfluenceScore);
    } else {
      baseRows = [...existing.stocks];
    }

    // 3. Jika diminta sinkronisasi batch live progresif (Rate-Limit Safe: 12 saham per batch, maks 4 paralel)
    if (options?.syncLiveBatch) {
      const stateKey = `${region}:${horizonKey}`;
      const startOffset = this.batchOffsets.get(stateKey) ?? 0;
      const batchSize = 12;
      const batchProfiles: StockProfile[] = [];

      for (let k = 0; k < Math.min(batchSize, universe.length); k++) {
        batchProfiles.push(universe[(startOffset + k) % universe.length]);
      }
      this.batchOffsets.set(
        stateKey,
        (startOffset + batchProfiles.length) % universe.length
      );

      const updatedMap = new Map<string, ScreenerRowDTO>();
      const concurrency = 4;

      for (let i = 0; i < batchProfiles.length; i += concurrency) {
        const chunk = batchProfiles.slice(i, i + concurrency);
        const refreshed = await Promise.all(
          chunk.map((stock) =>
            this.computeSingleScreenerRow({
              stock,
              region,
              preset,
              benchCandles: benchDataset.candles,
              rrgLookback,
              rrgStep,
              preferCacheOrFast: false, // Tarik langsung dari Yahoo Finance & simpan ke cache!
            })
          )
        );
        for (const r of refreshed) {
          updatedMap.set(r.ticker, r);
        }
        if (i + concurrency < batchProfiles.length) {
          await sleep(110); // Jeda aman anti HTTP-429 rate-limit
        }
      }

      baseRows = baseRows.map((row) => updatedMap.get(row.ticker) ?? row);
      baseRows.sort((a, b) => b.totalConfluenceScore - a.totalConfluenceScore);
    }

    const liveSyncedCount = baseRows.filter(
      (r) => r.dataSource === "YAHOO_FINANCE"
    ).length;

    const record: ScreenerSnapshotRecord = {
      region,
      horizon: horizonKey,
      generatedAt: new Date().toISOString(),
      liveSyncedCount,
      totalCount: baseRows.length,
      isBatchSyncing: false,
      availableIndices,
      availableSectors,
      stocks: baseRows,
    };

    await this.snapshotStore.saveSnapshot(record);
    return record;
  }
}
