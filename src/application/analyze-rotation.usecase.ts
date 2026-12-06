import type { IMarketDataPort } from "@/core/ports/market-data.port";
import {
  HORIZON_PRESETS,
  type InvestmentHorizon,
  type MarketRegion,
} from "@/core/types/market";
import type { RrgEntityLine } from "@/core/types/technical";
import {
  buildSectorCompositeCandles,
  computeRrgEntityLine,
} from "@/core/engines/rrg";
import {
  IDX_MAJOR_INDICES,
  IDX_SECTORS,
} from "@/infrastructure/market/idx-directory";
import {
  US_MAJOR_INDICES,
  US_SECTORS,
} from "@/infrastructure/market/us-directory";

export interface RotationOverviewDTO {
  readonly region: MarketRegion;
  readonly benchmark: string;
  readonly benchmarkLabel: string;
  readonly horizon: InvestmentHorizon;
  readonly sectors: readonly RrgEntityLine[];
  readonly stocks: readonly RrgEntityLine[];
  readonly availableSectors: readonly { code: string; name: string }[];
  readonly availableIndices: readonly { code: string; label: string }[];
}

export class AnalyzeRotationUseCase {
  constructor(private readonly marketPort: IMarketDataPort) {}

  async execute(params: {
    region?: MarketRegion;
    horizon?: InvestmentHorizon;
    focusTicker?: string;
  }): Promise<RotationOverviewDTO> {
    const region: MarketRegion = params.region ?? "IDX";
    const horizon: InvestmentHorizon = params.horizon ?? "MEDIUM_SWING";
    const preset = HORIZON_PRESETS[horizon];

    const rrgLookback =
      horizon === "SHORT_SWING" ? 12 : horizon === "LONG_TERM" ? 32 : 20;
    const rrgStep =
      horizon === "SHORT_SWING" ? 2 : horizon === "LONG_TERM" ? 5 : 3;

    const benchSymbol = this.marketPort.getBenchmarkSymbol(region);
    const benchmarkLabel =
      region === "US" ? "S&P 500 (^GSPC)" : "IHSG (^JKSE)";

    const supported = await this.marketPort.listSupportedStocks(region);
    const cleanFocus = params.focusTicker
      ?.trim()
      .toUpperCase()
      .replace(/\.JK$/i, "");

    const hasFocus = cleanFocus
      ? supported.some((s) => s.ticker === cleanFocus)
      : true;
    const extraProfile =
      cleanFocus && !hasFocus && cleanFocus !== benchSymbol
        ? await this.marketPort.getStockProfile(cleanFocus, region)
        : null;

    const allProfiles =
      extraProfile && extraProfile.region === region
        ? [...supported, extraProfile]
        : [...supported];

    const [benchDataset, ...stockDatasets] = await Promise.all([
      this.marketPort.getHistoricalCandles(benchSymbol, preset.defaultRange, region),
      ...allProfiles.map((s) =>
        this.marketPort.getHistoricalCandles(
          s.ticker,
          preset.defaultRange,
          region
        )
      ),
    ]);

    const stockLines: RrgEntityLine[] = [];
    const bySectorName = new Map<string, (typeof stockDatasets)[number]["candles"][]>();

    for (let i = 0; i < allProfiles.length; i++) {
      const prof = allProfiles[i];
      const ds = stockDatasets[i];

      const list = bySectorName.get(prof.sector) ?? [];
      list.push(ds.candles);
      bySectorName.set(prof.sector, list);

      const line = computeRrgEntityLine({
        id: prof.ticker,
        name: prof.name,
        group: prof.sector,
        isSyariah: prof.isSyariah,
        indices: prof.indices,
        assetCandles: ds.candles,
        benchmarkCandles: benchDataset.candles,
        lookbackWindow: rrgLookback,
        tailPoints: 6,
        tailStepBars: rrgStep,
      });

      if (line) {
        stockLines.push(line);
      }
    }

    const sectorDefs = region === "US" ? US_SECTORS : IDX_SECTORS;
    const indexDefs = region === "US" ? US_MAJOR_INDICES : IDX_MAJOR_INDICES;

    const sectorLines: RrgEntityLine[] = [];
    for (const sec of sectorDefs) {
      const constituentCandles = bySectorName.get(sec.name) ?? [];
      if (constituentCandles.length === 0) continue;

      const compCandles = buildSectorCompositeCandles(constituentCandles);
      const secLine = computeRrgEntityLine({
        id: sec.code,
        name: sec.name,
        group: region === "US" ? "GICS Sector" : "IDX Sector",
        assetCandles: compCandles,
        benchmarkCandles: benchDataset.candles,
        lookbackWindow: rrgLookback,
        tailPoints: 6,
        tailStepBars: rrgStep,
      });

      if (secLine) {
        sectorLines.push(secLine);
      }
    }

    sectorLines.sort((a, b) => b.rrgStrengthScore - a.rrgStrengthScore);
    stockLines.sort((a, b) => b.rrgStrengthScore - a.rrgStrengthScore);

    return {
      region,
      benchmark: benchSymbol,
      benchmarkLabel,
      horizon,
      sectors: sectorLines,
      stocks: stockLines,
      availableSectors: sectorDefs,
      availableIndices: indexDefs,
    };
  }
}
