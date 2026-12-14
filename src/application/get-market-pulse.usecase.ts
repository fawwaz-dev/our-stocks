import type { IBrokerDataPort } from "@/core/ports/broker-data.port";
import type { IFundamentalDataPort } from "@/core/ports/fundamental-data.port";
import type { IMarketDataPort } from "@/core/ports/market-data.port";
import type {
  IMarketNewsPort,
  MarketNewsItem,
} from "@/core/ports/market-news.port";
import {
  HORIZON_PRESETS,
  type CurrencyCode,
  type InvestmentHorizon,
  type MarketRegion,
} from "@/core/types/market";
import type {
  MarketPhaseType,
  RrgConclusion,
  RrgEntityLine,
} from "@/core/types/technical";
import type { TradingIdeaPlan } from "@/core/types/trading-idea";
import { analyzeBrokerFlow } from "@/core/engines/broker-flow";
import { detectDivergences } from "@/core/engines/divergence";
import { analyzeElliottWave } from "@/core/engines/elliott-wave";
import { analyzeFairValueGaps } from "@/core/engines/fvg";
import { analyzeFundamentals } from "@/core/engines/fundamental";
import { analyzeHarmonicPatterns } from "@/core/engines/harmonic";
import { computeAllIndicators } from "@/core/engines/indicators";
import { analyzeMarketPhase } from "@/core/engines/market-phase";
import {
  buildSectorCompositeCandles,
  computeRrgEntityLine,
  summarizeRrgConclusion,
} from "@/core/engines/rrg";
import { backtestHistoricalSignals } from "@/core/engines/signal-backtest";
import { generateTradingIdea } from "@/core/engines/trading-idea";
import { analyzeVpvr } from "@/core/engines/vpvr";
import { IDX_SECTORS } from "@/infrastructure/market/idx-directory";
import { US_SECTORS } from "@/infrastructure/market/us-directory";

export interface MarketPulseDTO {
  readonly region: MarketRegion;
  readonly currency: CurrencyCode;
  readonly horizon: InvestmentHorizon;
  readonly benchmark: {
    readonly symbol: string;
    readonly name: string;
    readonly close: number;
    readonly change: number;
    readonly changePercent: number;
    readonly phase: MarketPhaseType;
    readonly stageLabel: string;
    readonly support: number;
    readonly resistance: number;
    readonly rsi14: number | null;
  };
  readonly breadth: {
    readonly totalTracked: number;
    readonly bullishPhaseCount: number;
    readonly bearishPhaseCount: number;
    readonly netAccumulationCount: number;
    readonly leadingImprovingCount: number;
  };
  readonly executiveConclusion: {
    readonly regimeLabel: string;
    readonly tone: "BULLISH" | "CAUTIOUS" | "NEUTRAL";
    readonly headline: string;
    readonly strategyGuide: string;
  };
  readonly sectorConclusion: RrgConclusion;
  readonly topSectors: readonly RrgEntityLine[];
  readonly topTradingIdeas: readonly TradingIdeaPlan[];
  readonly spotlightStocks: readonly {
    readonly ticker: string;
    readonly name: string;
    readonly currency: CurrencyCode;
    readonly sector: string;
    readonly isSyariah: boolean;
    readonly close: number;
    readonly changePercent: number;
    readonly phase: MarketPhaseType;
    readonly rrgQuadrant: string;
    readonly bandarScore: number;
    readonly topBuyer: string;
  }[];
  readonly newsFeedSource: "LIVE_RSS" | "CURATED_FALLBACK";
  readonly news: readonly MarketNewsItem[];
}

export class GetMarketPulseUseCase {
  constructor(
    private readonly marketPort: IMarketDataPort,
    private readonly brokerPort: IBrokerDataPort,
    private readonly newsPort: IMarketNewsPort,
    private readonly fundamentalPort?: IFundamentalDataPort
  ) {}

  async execute(
    horizon: InvestmentHorizon = "MEDIUM_SWING",
    region: MarketRegion = "IDX"
  ): Promise<MarketPulseDTO> {
    const preset = HORIZON_PRESETS[horizon];
    const stocks = await this.marketPort.listSupportedStocks(region);
    const benchSym = this.marketPort.getBenchmarkSymbol(region);
    const benchName =
      region === "US" ? "S&P 500 Index (^GSPC)" : "IHSG (IDX Composite)";
    const currency: CurrencyCode = region === "US" ? "USD" : "IDR";

    const rrgLookback =
      horizon === "SHORT_SWING" ? 12 : horizon === "LONG_TERM" ? 32 : 20;
    const rrgStep =
      horizon === "SHORT_SWING" ? 2 : horizon === "LONG_TERM" ? 5 : 3;

    const [benchDataset, newsResult, ...stockDatasets] = await Promise.all([
      this.marketPort.getHistoricalCandles(benchSym, preset.defaultRange, region),
      this.newsPort.getLatestMarketNews(region),
      ...stocks.map((s) =>
        this.marketPort.getHistoricalCandles(
          s.ticker,
          preset.defaultRange,
          region
        )
      ),
    ]);

    const bCandles = benchDataset.candles;
    const bInd = computeAllIndicators(bCandles);
    const bPhase = analyzeMarketPhase(
      bCandles,
      bInd,
      preset.phaseLookbackBars
    );
    const bLast = bCandles[bCandles.length - 1];
    const bPrev = bCandles.length > 1 ? bCandles[bCandles.length - 2] : bLast;
    const rawChange = bLast.close - bPrev.close;
    const bChange =
      currency === "USD"
        ? Number(rawChange.toFixed(2))
        : Math.round(rawChange);
    const bChangePct =
      bPrev.close > 0
        ? Number(((rawChange / bPrev.close) * 100).toFixed(2))
        : 0;

    let bullishPhaseCount = 0;
    let bearishPhaseCount = 0;
    let netAccumulationCount = 0;
    let leadingImprovingCount = 0;

    const bySectorName = new Map<string, (typeof stockDatasets)[number]["candles"][]>();
    const spotlights: MarketPulseDTO["spotlightStocks"][number][] = [];
    const ideaCandidates: TradingIdeaPlan[] = [];
    const brokers = this.brokerPort.listBrokers(region);

    await Promise.all(
      stocks.map(async (prof, idx) => {
        const candles = stockDatasets[idx].candles;
        const list = bySectorName.get(prof.sector) ?? [];
        list.push(candles);
        bySectorName.set(prof.sector, list);

        const ind = computeAllIndicators(candles);
        const phase = analyzeMarketPhase(candles, ind, preset.phaseLookbackBars);
        if (phase.phase === "MARKUP" || phase.phase === "ACCUMULATION") {
          bullishPhaseCount++;
        } else {
          bearishPhaseCount++;
        }

        const rrg = computeRrgEntityLine({
          id: prof.ticker,
          name: prof.name,
          group: prof.sector,
          assetCandles: candles,
          benchmarkCandles: bCandles,
          lookbackWindow: rrgLookback,
          tailPoints: 5,
          tailStepBars: rrgStep,
        });

        if (
          rrg?.currentQuadrant === "LEADING" ||
          rrg?.currentQuadrant === "IMPROVING"
        ) {
          leadingImprovingCount++;
        }

        const brokerRaw = await this.brokerPort.getDailyBrokerActivities(
          prof.ticker,
          candles,
          region
        );
        const flow = analyzeBrokerFlow(
          candles,
          brokerRaw.activities,
          brokers,
          preset.defaultBrokerPeriod,
          prof.lotSize
        );
        if (flow.bandarScore >= 12) {
          netAccumulationCount++;
        }

        const last = candles[candles.length - 1];
        const prev = candles.length > 1 ? candles[candles.length - 2] : last;
        const chgPct =
          prev.close > 0
            ? Number((((last.close - prev.close) / prev.close) * 100).toFixed(2))
            : 0;

        const wave = analyzeElliottWave(
          candles,
          ind.atr14Aligned,
          preset.waveSensitivityMultiplier
        );
        const divs = detectDivergences(
          candles,
          ind.rsi14Aligned,
          ind.macdLineAligned,
          ind.macdHistAligned,
          ind.atr14Aligned,
          ind.sma50Aligned
        );
        const fvg = analyzeFairValueGaps(candles, ind.atr14Aligned);
        const harmonic = analyzeHarmonicPatterns(
          candles,
          ind.atr14Aligned,
          preset.waveSensitivityMultiplier
        );
        const vpvr = analyzeVpvr(candles, 24, prof.lotSize);
        const fundamentals = this.fundamentalPort
          ? analyzeFundamentals(
              prof,
              last.close,
              await this.fundamentalPort.getFundamentalSnapshot(prof, last.close)
            )
          : undefined;
        const signalAttribution = backtestHistoricalSignals({
          ticker: prof.ticker,
          candles,
          aligned: ind,
          horizon,
          brokerActivities: brokerRaw.activities,
          brokers,
          lotSize: prof.lotSize,
        });

        ideaCandidates.push(
          generateTradingIdea({
            profile: prof,
            horizon,
            currentPrice: last.close,
            indicators: ind.snapshot,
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
          })
        );

        spotlights.push({
          ticker: prof.ticker,
          name: prof.name,
          currency: prof.currency,
          sector: prof.sector,
          isSyariah: prof.isSyariah,
          close: last.close,
          changePercent: chgPct,
          phase: phase.phase,
          rrgQuadrant: rrg?.currentQuadrant ?? "NEUTRAL",
          bandarScore: flow.bandarScore,
          topBuyer: flow.topBuyers[0]?.broker.code ?? "-",
        });
      })
    );

    const sectorDefs = region === "US" ? US_SECTORS : IDX_SECTORS;
    const sectorLines: RrgEntityLine[] = [];
    for (const sec of sectorDefs) {
      const constituentCandles = bySectorName.get(sec.name) ?? [];
      if (constituentCandles.length === 0) continue;
      const comp = buildSectorCompositeCandles(constituentCandles);
      const line = computeRrgEntityLine({
        id: sec.code,
        name: sec.name,
        group: region === "US" ? "GICS Sector" : "IDX Sector",
        assetCandles: comp,
        benchmarkCandles: bCandles,
        lookbackWindow: rrgLookback,
        tailPoints: 6,
        tailStepBars: rrgStep,
      });
      if (line) sectorLines.push(line);
    }
    sectorLines.sort((a, b) => b.rrgStrengthScore - a.rrgStrengthScore);
    const sectorConclusion = summarizeRrgConclusion(sectorLines, "Sektor");

    spotlights.sort((a, b) => b.bandarScore - a.bandarScore);

    const actionableIdeas = ideaCandidates
      .filter((i) => i.status === "ACTIONABLE_BUY")
      .sort((a, b) => b.convictionScore - a.convictionScore || b.rrTp1 - a.rrTp1);
    const topTradingIdeas = (
      actionableIdeas.length >= 3
        ? actionableIdeas
        : [...ideaCandidates].sort((a, b) => b.convictionScore - a.convictionScore)
    ).slice(0, 3);

    const breadthPct = Math.round(
      (bullishPhaseCount / Math.max(1, stocks.length)) * 100
    );
    const accumPct = Math.round(
      (netAccumulationCount / Math.max(1, stocks.length)) * 100
    );
    const benchLabelShort = region === "US" ? "S&P 500" : "IHSG";

    let regimeLabel: string;
    let tone: "BULLISH" | "CAUTIOUS" | "NEUTRAL";
    let headline: string;
    let strategyGuide: string;

    if (
      (bPhase.phase === "MARKUP" || bPhase.phase === "ACCUMULATION") &&
      breadthPct >= 55
    ) {
      tone = "BULLISH";
      regimeLabel = "Konstruktif / Risk-On Terukur";
      headline = `${benchLabelShort} berada pada fase ${bPhase.phase} dengan ${breadthPct}% emiten utama berada di struktur Akumulasi/Markup dan ${accumPct}% mencatat dominasi aliran beli institusi.`;
      strategyGuide = `${sectorConclusion.headline} Prioritaskan emiten berkonfluensi tinggi di sektor pemimpin dengan disiplin batas proteksi di bawah support struktur (${bPhase.supportLevel.toLocaleString("en-US")} pada ${benchLabelShort}).`;
    } else if (bPhase.phase === "MARKDOWN" || breadthPct <= 35) {
      tone = "CAUTIOUS";
      regimeLabel = "Defensif / Selektif Ketat";
      headline = `Tekanan distribusi masih mendominasi pasar (${breadthPct}% emiten di fase konstruktif), dengan ${benchLabelShort} menguji area support ${bPhase.supportLevel.toLocaleString("en-US")}.`;
      strategyGuide = `Hindari mengejar kenaikan impulsif; perketat manajemen risiko dan batasi fokus hanya pada saham di kuadran Improving/Leading yang didukung akumulasi institusi.`;
    } else {
      tone = "NEUTRAL";
      regimeLabel = "Rotasi Sektoral (Selective Market)";
      headline = `${benchLabelShort} berkonsolidasi di rentang ${bPhase.supportLevel.toLocaleString("en-US")} – ${bPhase.resistanceLevel.toLocaleString("en-US")} (${breadthPct}% emiten konstruktif), sehingga imbal hasil ditentukan oleh ketepatan rotasi sektor.`;
      strategyGuide = `${sectorConclusion.actionableTakeaway}`;
    }

    return {
      region,
      currency,
      horizon,
      benchmark: {
        symbol: benchSym,
        name: benchName,
        close: bLast.close,
        change: bChange,
        changePercent: bChangePct,
        phase: bPhase.phase,
        stageLabel: bPhase.stageLabel.replace("Weinstein ", ""),
        support: bPhase.supportLevel,
        resistance: bPhase.resistanceLevel,
        rsi14: bInd.rsi14Aligned[bCandles.length - 1]
          ? Number((bInd.rsi14Aligned[bCandles.length - 1] as number).toFixed(1))
          : null,
      },
      breadth: {
        totalTracked: stocks.length,
        bullishPhaseCount,
        bearishPhaseCount,
        netAccumulationCount,
        leadingImprovingCount,
      },
      executiveConclusion: {
        regimeLabel,
        tone,
        headline,
        strategyGuide,
      },
      sectorConclusion,
      topSectors: sectorLines.slice(0, 6),
      topTradingIdeas,
      spotlightStocks: spotlights.slice(0, 6),
      newsFeedSource: newsResult.feedSource,
      news: newsResult.items,
    };
  }
}
