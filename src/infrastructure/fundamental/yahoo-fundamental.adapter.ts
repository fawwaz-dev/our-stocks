import type { IFundamentalDataPort } from "@/core/ports/fundamental-data.port";
import type { RawFundamentalSnapshot } from "@/core/types/fundamental";
import type { StockProfile } from "@/core/types/market";
import { IDX_BASE_PRICE_HINTS } from "../market/idx-directory";
import { US_BASE_PRICE_HINTS } from "../market/us-directory";

function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function prng(seed: number): () => number {
  let state = seed || 987654321;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SectorBenchmarkNorms {
  readonly medianPe: number;
  readonly medianPbv: number;
  readonly medianEvEbitda: number;
  readonly baseRoe: number;
  readonly baseRoic: number;
  readonly baseGrossMargin: number;
  readonly baseNetMargin: number;
  readonly baseGrowth: number;
  readonly baseDivYield: number;
  readonly baseDer: number;
}

const IDX_SECTOR_NORMS: Readonly<Record<string, SectorBenchmarkNorms>> = {
  IDXFIN: { medianPe: 12.8, medianPbv: 2.1, medianEvEbitda: 9.5, baseRoe: 16.5, baseRoic: 14.0, baseGrossMargin: 62, baseNetMargin: 32, baseGrowth: 9.5, baseDivYield: 5.2, baseDer: 0.85 },
  IDXENERGY: { medianPe: 7.2, medianPbv: 1.35, medianEvEbitda: 4.4, baseRoe: 21.0, baseRoic: 18.5, baseGrossMargin: 36, baseNetMargin: 17, baseGrowth: 5.0, baseDivYield: 8.5, baseDer: 0.42 },
  IDXBASIC: { medianPe: 14.5, medianPbv: 1.75, medianEvEbitda: 8.8, baseRoe: 12.5, baseRoic: 11.0, baseGrossMargin: 24, baseNetMargin: 10.5, baseGrowth: 11.0, baseDivYield: 2.8, baseDer: 0.65 },
  IDXINFRA: { medianPe: 13.8, medianPbv: 2.05, medianEvEbitda: 6.9, baseRoe: 15.2, baseRoic: 12.4, baseGrossMargin: 54, baseNetMargin: 16.5, baseGrowth: 8.5, baseDivYield: 4.6, baseDer: 0.95 },
  IDXNONCYC: { medianPe: 14.2, medianPbv: 2.45, medianEvEbitda: 9.2, baseRoe: 17.8, baseRoic: 15.2, baseGrossMargin: 34, baseNetMargin: 11.2, baseGrowth: 8.8, baseDivYield: 4.1, baseDer: 0.58 },
  IDXCYC: { medianPe: 12.4, medianPbv: 1.85, medianEvEbitda: 7.6, baseRoe: 15.4, baseRoic: 13.8, baseGrossMargin: 38, baseNetMargin: 9.5, baseGrowth: 10.5, baseDivYield: 3.6, baseDer: 0.52 },
  IDXHEALTH: { medianPe: 21.5, medianPbv: 3.4, medianEvEbitda: 13.5, baseRoe: 16.2, baseRoic: 15.0, baseGrossMargin: 44, baseNetMargin: 13.5, baseGrowth: 11.5, baseDivYield: 2.6, baseDer: 0.28 },
  IDXPROP: { medianPe: 10.2, medianPbv: 0.95, medianEvEbitda: 7.2, baseRoe: 10.4, baseRoic: 8.8, baseGrossMargin: 52, baseNetMargin: 21.0, baseGrowth: 9.2, baseDivYield: 2.2, baseDer: 0.48 },
  IDXINDUST: { medianPe: 8.6, medianPbv: 1.35, medianEvEbitda: 5.5, baseRoe: 16.8, baseRoic: 15.4, baseGrossMargin: 26, baseNetMargin: 12.8, baseGrowth: 7.5, baseDivYield: 6.8, baseDer: 0.45 },
  IDXTECH: { medianPe: 24.0, medianPbv: 2.6, medianEvEbitda: 15.5, baseRoe: 6.5, baseRoic: 6.0, baseGrossMargin: 42, baseNetMargin: 4.2, baseGrowth: 18.5, baseDivYield: 0.5, baseDer: 0.25 },
};

const US_SECTOR_NORMS: Readonly<Record<string, SectorBenchmarkNorms>> = {
  XLK: { medianPe: 29.5, medianPbv: 8.4, medianEvEbitda: 21.5, baseRoe: 28.0, baseRoic: 22.5, baseGrossMargin: 64, baseNetMargin: 24, baseGrowth: 16.5, baseDivYield: 0.8, baseDer: 0.45 },
  XLC: { medianPe: 22.4, medianPbv: 4.6, medianEvEbitda: 14.2, baseRoe: 22.0, baseRoic: 18.0, baseGrossMargin: 58, baseNetMargin: 21, baseGrowth: 14.0, baseDivYield: 1.1, baseDer: 0.55 },
  XLY: { medianPe: 24.8, medianPbv: 6.2, medianEvEbitda: 15.8, baseRoe: 24.5, baseRoic: 17.5, baseGrossMargin: 38, baseNetMargin: 11.5, baseGrowth: 12.5, baseDivYield: 1.2, baseDer: 0.78 },
  XLF: { medianPe: 15.2, medianPbv: 2.1, medianEvEbitda: 11.0, baseRoe: 15.8, baseRoic: 13.2, baseGrossMargin: 60, baseNetMargin: 26, baseGrowth: 9.2, baseDivYield: 2.3, baseDer: 0.92 },
  XLV: { medianPe: 21.8, medianPbv: 4.8, medianEvEbitda: 14.8, baseRoe: 21.5, baseRoic: 16.8, baseGrossMargin: 68, baseNetMargin: 18.5, baseGrowth: 10.8, baseDivYield: 1.9, baseDer: 0.62 },
  XLI: { medianPe: 21.2, medianPbv: 4.5, medianEvEbitda: 13.6, baseRoe: 20.4, baseRoic: 15.6, baseGrossMargin: 34, baseNetMargin: 12.4, baseGrowth: 10.2, baseDivYield: 1.6, baseDer: 0.68 },
  XLE: { medianPe: 12.4, medianPbv: 1.95, medianEvEbitda: 6.4, baseRoe: 17.2, baseRoic: 14.5, baseGrossMargin: 35, baseNetMargin: 13.2, baseGrowth: 5.5, baseDivYield: 3.6, baseDer: 0.34 },
  XLP: { medianPe: 22.6, medianPbv: 5.8, medianEvEbitda: 15.2, baseRoe: 26.0, baseRoic: 17.8, baseGrossMargin: 36, baseNetMargin: 10.8, baseGrowth: 6.8, baseDivYield: 2.6, baseDer: 0.72 },
  XLB: { medianPe: 19.5, medianPbv: 3.1, medianEvEbitda: 11.4, baseRoe: 15.5, baseRoic: 12.8, baseGrossMargin: 34, baseNetMargin: 13.0, baseGrowth: 7.5, baseDivYield: 2.0, baseDer: 0.52 },
  XLRE: { medianPe: 28.0, medianPbv: 2.6, medianEvEbitda: 17.5, baseRoe: 10.8, baseRoic: 8.2, baseGrossMargin: 66, baseNetMargin: 24.0, baseGrowth: 7.2, baseDivYield: 3.8, baseDer: 0.88 },
};

interface AnchorOverride {
  readonly peAnchor: number;
  readonly pbvAnchor: number;
  readonly roePct: number;
  readonly roicPct: number;
  readonly netMarginPct: number;
  readonly revGrowthPct: number;
  readonly epsGrowthPct: number;
  readonly divYieldPct: number;
  readonly der: number;
  readonly evEbitda: number;
  readonly fcfYieldPct: number;
}

/**
 * Profil fundamental terkalibrasi laporan keuangan riil untuk saham-saham flagship utama IDX & Wall Street.
 */
const FLAGSHIP_ANCHORS: Readonly<Record<string, AnchorOverride>> = {
  // IDX Flagships
  BBCA: { peAnchor: 21.8, pbvAnchor: 4.55, roePct: 21.4, roicPct: 19.2, netMarginPct: 49.5, revGrowthPct: 9.8, epsGrowthPct: 11.2, divYieldPct: 2.9, der: 0.45, evEbitda: 14.5, fcfYieldPct: 4.6 },
  BBRI: { peAnchor: 10.8, pbvAnchor: 2.05, roePct: 19.1, roicPct: 16.5, netMarginPct: 31.8, revGrowthPct: 8.4, epsGrowthPct: 6.8, divYieldPct: 7.1, der: 0.65, evEbitda: 8.4, fcfYieldPct: 8.2 },
  BMRI: { peAnchor: 10.2, pbvAnchor: 2.12, roePct: 21.2, roicPct: 18.0, netMarginPct: 37.5, revGrowthPct: 10.5, epsGrowthPct: 9.6, divYieldPct: 5.8, der: 0.62, evEbitda: 8.1, fcfYieldPct: 7.9 },
  BBNI: { peAnchor: 8.4, pbvAnchor: 1.15, roePct: 14.2, roicPct: 12.5, netMarginPct: 29.4, revGrowthPct: 6.8, epsGrowthPct: 7.4, divYieldPct: 5.9, der: 0.68, evEbitda: 7.2, fcfYieldPct: 8.5 },
  BRIS: { peAnchor: 18.6, pbvAnchor: 2.85, roePct: 16.8, roicPct: 14.8, netMarginPct: 27.2, revGrowthPct: 16.4, epsGrowthPct: 21.5, divYieldPct: 1.1, der: 0.48, evEbitda: 12.2, fcfYieldPct: 4.8 },
  ADRO: { peAnchor: 4.8, pbvAnchor: 0.78, roePct: 18.4, roicPct: 17.6, netMarginPct: 23.5, revGrowthPct: -4.2, epsGrowthPct: -6.5, divYieldPct: 11.8, der: 0.22, evEbitda: 2.9, fcfYieldPct: 16.5 },
  PTBA: { peAnchor: 6.1, pbvAnchor: 1.48, roePct: 23.6, roicPct: 21.2, netMarginPct: 15.8, revGrowthPct: 4.5, epsGrowthPct: 3.2, divYieldPct: 12.4, der: 0.18, evEbitda: 3.8, fcfYieldPct: 14.2 },
  ITMG: { peAnchor: 5.4, pbvAnchor: 1.12, roePct: 22.0, roicPct: 20.5, netMarginPct: 19.6, revGrowthPct: -2.5, epsGrowthPct: -4.0, divYieldPct: 13.5, der: 0.12, evEbitda: 3.1, fcfYieldPct: 15.8 },
  PGAS: { peAnchor: 7.6, pbvAnchor: 0.88, roePct: 12.2, roicPct: 10.6, netMarginPct: 9.8, revGrowthPct: 5.4, epsGrowthPct: 11.2, divYieldPct: 8.9, der: 0.54, evEbitda: 4.5, fcfYieldPct: 11.4 },
  TLKM: { peAnchor: 11.4, pbvAnchor: 2.02, roePct: 18.2, roicPct: 14.9, netMarginPct: 16.4, revGrowthPct: 4.2, epsGrowthPct: 5.1, divYieldPct: 6.4, der: 0.48, evEbitda: 5.4, fcfYieldPct: 8.6 },
  ISAT: { peAnchor: 13.5, pbvAnchor: 2.35, roePct: 17.6, roicPct: 13.8, netMarginPct: 10.2, revGrowthPct: 12.6, epsGrowthPct: 19.4, divYieldPct: 3.2, der: 1.15, evEbitda: 5.8, fcfYieldPct: 7.4 },
  ICBP: { peAnchor: 14.2, pbvAnchor: 2.85, roePct: 20.8, roicPct: 17.2, netMarginPct: 13.4, revGrowthPct: 8.2, epsGrowthPct: 12.5, divYieldPct: 3.1, der: 0.68, evEbitda: 9.4, fcfYieldPct: 6.8 },
  INDF: { peAnchor: 6.8, pbvAnchor: 0.98, roePct: 15.2, roicPct: 12.8, netMarginPct: 8.9, revGrowthPct: 6.1, epsGrowthPct: 9.4, divYieldPct: 4.8, der: 0.72, evEbitda: 5.6, fcfYieldPct: 10.5 },
  ASII: { peAnchor: 6.4, pbvAnchor: 0.98, roePct: 16.1, roicPct: 14.2, netMarginPct: 10.6, revGrowthPct: 3.8, epsGrowthPct: 2.5, divYieldPct: 8.6, der: 0.42, evEbitda: 4.9, fcfYieldPct: 11.8 },
  UNTR: { peAnchor: 4.9, pbvAnchor: 1.12, roePct: 23.4, roicPct: 20.8, netMarginPct: 15.8, revGrowthPct: 4.6, epsGrowthPct: 3.5, divYieldPct: 9.2, der: 0.24, evEbitda: 3.4, fcfYieldPct: 14.6 },
  KLBF: { peAnchor: 20.8, pbvAnchor: 2.95, roePct: 14.4, roicPct: 13.6, netMarginPct: 10.2, revGrowthPct: 7.8, epsGrowthPct: 10.4, divYieldPct: 2.5, der: 0.14, evEbitda: 12.8, fcfYieldPct: 5.1 },
  AMMN: { peAnchor: 38.5, pbvAnchor: 7.4, roePct: 19.6, roicPct: 15.8, netMarginPct: 24.5, revGrowthPct: 32.0, epsGrowthPct: 41.0, divYieldPct: 0.0, der: 0.78, evEbitda: 21.5, fcfYieldPct: 2.2 },
  BREN: { peAnchor: 95.0, pbvAnchor: 24.0, roePct: 22.5, roicPct: 11.4, netMarginPct: 19.8, revGrowthPct: 11.2, epsGrowthPct: 14.5, divYieldPct: 0.3, der: 1.85, evEbitda: 42.0, fcfYieldPct: 1.1 },
  GOTO: { peAnchor: -18.0, pbvAnchor: 2.15, roePct: -8.4, roicPct: -6.2, netMarginPct: -14.5, revGrowthPct: 22.4, epsGrowthPct: 45.0, divYieldPct: 0.0, der: 0.12, evEbitda: 38.0, fcfYieldPct: -1.8 },

  // US Flagships
  NVDA: { peAnchor: 36.5, pbvAnchor: 34.0, roePct: 78.5, roicPct: 62.0, netMarginPct: 55.2, revGrowthPct: 68.0, epsGrowthPct: 74.0, divYieldPct: 0.03, der: 0.18, evEbitda: 31.0, fcfYieldPct: 2.6 },
  AAPL: { peAnchor: 32.4, pbvAnchor: 42.0, roePct: 138.0, roicPct: 48.5, netMarginPct: 26.4, revGrowthPct: 6.2, epsGrowthPct: 10.5, divYieldPct: 0.44, der: 1.45, evEbitda: 24.5, fcfYieldPct: 3.2 },
  MSFT: { peAnchor: 31.8, pbvAnchor: 11.2, roePct: 35.6, roicPct: 28.4, netMarginPct: 35.8, revGrowthPct: 15.2, epsGrowthPct: 16.8, divYieldPct: 0.75, der: 0.32, evEbitda: 22.8, fcfYieldPct: 2.8 },
  GOOGL: { peAnchor: 21.6, pbvAnchor: 6.8, roePct: 31.4, roicPct: 27.2, netMarginPct: 27.6, revGrowthPct: 14.1, epsGrowthPct: 22.4, divYieldPct: 0.45, der: 0.10, evEbitda: 14.8, fcfYieldPct: 3.9 },
  META: { peAnchor: 25.4, pbvAnchor: 8.9, roePct: 36.2, roicPct: 30.8, netMarginPct: 35.4, revGrowthPct: 19.5, epsGrowthPct: 28.0, divYieldPct: 0.34, der: 0.24, evEbitda: 16.5, fcfYieldPct: 3.6 },
  AMZN: { peAnchor: 35.2, pbvAnchor: 8.2, roePct: 22.6, roicPct: 16.8, netMarginPct: 8.4, revGrowthPct: 11.4, epsGrowthPct: 29.5, divYieldPct: 0.0, der: 0.48, evEbitda: 17.8, fcfYieldPct: 2.5 },
  TSLA: { peAnchor: 88.0, pbvAnchor: 14.5, roePct: 18.2, roicPct: 14.5, netMarginPct: 12.4, revGrowthPct: 9.8, epsGrowthPct: 14.2, divYieldPct: 0.0, der: 0.14, evEbitda: 52.0, fcfYieldPct: 0.9 },
  JPM: { peAnchor: 13.4, pbvAnchor: 2.05, roePct: 16.8, roicPct: 14.2, netMarginPct: 33.2, revGrowthPct: 8.5, epsGrowthPct: 9.8, divYieldPct: 2.1, der: 0.95, evEbitda: 10.2, fcfYieldPct: 6.8 },
  V: { peAnchor: 28.6, pbvAnchor: 15.2, roePct: 48.5, roicPct: 36.2, netMarginPct: 54.0, revGrowthPct: 10.2, epsGrowthPct: 13.4, divYieldPct: 0.76, der: 0.52, evEbitda: 21.4, fcfYieldPct: 3.5 },
  LLY: { peAnchor: 52.0, pbvAnchor: 44.0, roePct: 62.0, roicPct: 34.5, netMarginPct: 24.8, revGrowthPct: 32.5, epsGrowthPct: 48.0, divYieldPct: 0.68, der: 1.65, evEbitda: 38.0, fcfYieldPct: 1.6 },
  XOM: { peAnchor: 13.6, pbvAnchor: 1.98, roePct: 16.4, roicPct: 14.1, netMarginPct: 10.8, revGrowthPct: 3.4, epsGrowthPct: 4.8, divYieldPct: 3.3, der: 0.20, evEbitda: 6.8, fcfYieldPct: 6.9 },
};

export class CalibratedFundamentalAdapter implements IFundamentalDataPort {
  async getFundamentalSnapshot(
    profile: StockProfile,
    currentPrice: number
  ): Promise<RawFundamentalSnapshot> {
    const isUs = profile.region === "US";
    const norms = isUs
      ? US_SECTOR_NORMS[profile.sectorCode] ?? US_SECTOR_NORMS.XLK
      : IDX_SECTOR_NORMS[profile.sectorCode] ?? IDX_SECTOR_NORMS.IDXINDUST;

    const basePrice = isUs
      ? US_BASE_PRICE_HINTS[profile.ticker] ?? currentPrice
      : IDX_BASE_PRICE_HINTS[profile.ticker] ?? currentPrice;

    const rand = prng(hashStr(`FUND:${profile.region}:${profile.ticker}`));
    const anchor = FLAGSHIP_ANCHORS[profile.ticker];

    const peRef =
      anchor?.peAnchor ??
      Number((norms.medianPe * (0.72 + rand() * 0.62)).toFixed(2));
    const pbvRef =
      anchor?.pbvAnchor ??
      Number((norms.medianPbv * (0.68 + rand() * 0.68)).toFixed(2));

    const roePct =
      anchor?.roePct ??
      Number((norms.baseRoe * (0.68 + rand() * 0.66)).toFixed(1));
    const roicPct =
      anchor?.roicPct ??
      Number((norms.baseRoic * (0.7 + rand() * 0.62)).toFixed(1));
    const roaPct = Number(
      (roePct / (1.35 + (anchor?.der ?? norms.baseDer))).toFixed(1)
    );

    const grossMarginPct = Number(
      (norms.baseGrossMargin * (0.82 + rand() * 0.36)).toFixed(1)
    );
    const netMarginPct =
      anchor?.netMarginPct ??
      Number((norms.baseNetMargin * (0.72 + rand() * 0.58)).toFixed(1));
    const operatingMarginPct = Number(
      Math.max(netMarginPct * 1.18, Math.min(grossMarginPct * 0.85, netMarginPct * 1.32)).toFixed(1)
    );

    const revenueGrowthYoYPct =
      anchor?.revGrowthPct ??
      Number((norms.baseGrowth + (rand() - 0.42) * 14).toFixed(1));
    const epsGrowthYoYPct =
      anchor?.epsGrowthPct ??
      Number((revenueGrowthYoYPct * 1.15 + (rand() - 0.45) * 8).toFixed(1));

    const debtToEquity =
      anchor?.der ??
      Number(
        (
          (profile.isSyariah ? Math.min(0.75, norms.baseDer) : norms.baseDer) *
          (0.6 + rand() * 0.75)
        ).toFixed(2)
      );

    const dividendYieldPct =
      anchor?.divYieldPct ??
      Number(
        Math.max(
          0,
          (profile.indices.includes("IDXHIDIV20")
            ? norms.baseDivYield * 1.45
            : norms.baseDivYield) *
            (0.65 + rand() * 0.7)
        ).toFixed(2)
      );

    const evToEbitda =
      anchor?.evEbitda ??
      Number((norms.medianEvEbitda * (0.75 + rand() * 0.55)).toFixed(1));

    const fcfYieldPct =
      anchor?.fcfYieldPct ??
      Number(
        (
          (peRef > 0 ? (100 / peRef) * 0.82 : -1.5) *
          (0.8 + rand() * 0.4)
        ).toFixed(2)
      );

    // Jangkar EPS & BVPS terhadap harga referensi emiten sehingga rasio P/E & P/BV bergerak riil mengikuti fluktuasi currentPrice!
    const epsTtmRaw = peRef !== 0 ? basePrice / peRef : 0;
    const epsTtm = isUs
      ? Number(epsTtmRaw.toFixed(2))
      : Number(epsTtmRaw.toFixed(1));

    const growthFactor = 1 + Math.max(-0.25, Math.min(0.45, epsGrowthYoYPct / 100));
    const epsForward = isUs
      ? Number((epsTtm * growthFactor).toFixed(2))
      : Number((epsTtm * growthFactor).toFixed(1));

    const bvpsRaw = basePrice / Math.max(0.25, pbvRef);
    const bvps = isUs ? Number(bvpsRaw.toFixed(2)) : Math.round(bvpsRaw);

    const payoutRatioPct =
      epsTtm > 0 && dividendYieldPct > 0
        ? Math.min(
            92,
            Math.max(12, Math.round(((dividendYieldPct / 100) * basePrice / epsTtm) * 100))
          )
        : 0;

    const netDebtToEbitda = Number(
      (debtToEquity * 1.65 - (fcfYieldPct > 5 ? 0.9 : 0.35)).toFixed(2)
    );
    const currentRatio = Number((1.35 + (1 / Math.max(0.3, debtToEquity)) * 0.45).toFixed(2));
    const interestCoverage = Number(
      Math.max(1.2, (roicPct / Math.max(0.2, debtToEquity)) * 0.55).toFixed(1)
    );
    const ocfToNetIncome = Number((0.92 + rand() * 0.42).toFixed(2));

    const isStrongQuality = roePct >= 14 && epsGrowthYoYPct >= 4;

    return {
      ticker: profile.ticker,
      source: "CALIBRATED_FINANCIALS",
      epsTtm,
      epsForward,
      bvps,
      roePct,
      roaPct,
      roicPct,
      grossMarginPct,
      operatingMarginPct,
      netMarginPct,
      revenueGrowthYoYPct,
      epsGrowthYoYPct,
      debtToEquity,
      netDebtToEbitda,
      currentRatio,
      interestCoverage,
      dividendYieldPct,
      payoutRatioPct,
      evToEbitda,
      fcfYieldPct,
      ocfToNetIncome,
      sectorMedianPe: norms.medianPe,
      sectorMedianPbv: norms.medianPbv,
      sectorMedianEvEbitda: norms.medianEvEbitda,
      deltaRoaPositive: epsGrowthYoYPct > 0,
      deltaLeverageDown: debtToEquity <= norms.baseDer * 1.05,
      deltaLiquidityUp: currentRatio >= 1.25,
      noShareDilution: epsTtm > 0 || rand() > 0.35,
      deltaGrossMarginUp: isStrongQuality || rand() > 0.4,
      deltaAssetTurnoverUp: revenueGrowthYoYPct >= 5 || rand() > 0.45,
    };
  }
}
