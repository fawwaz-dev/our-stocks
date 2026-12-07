/**
 * Pure Domain Types: Global Multi-Market (IDX Indonesia & US Wall Street)
 * Zero external dependencies — High Cohesion, Low Coupling.
 */

import type { BrokerPeriod } from "./broker";

export type MarketRegion = "IDX" | "US";
export type CurrencyCode = "IDR" | "USD";
export type ListingBoard =
  | "UTAMA"
  | "EKONOMI_BARU"
  | "PENGEMBANGAN"
  | "NASDAQ"
  | "NYSE";

export type LiquidityTier = "TIER_1_INSTITUTIONAL" | "TIER_2_MIDCAP";

export interface StockProfile {
  readonly ticker: string;
  readonly name: string;
  readonly region: MarketRegion;
  readonly currency: CurrencyCode;
  readonly sector: string;
  readonly sectorCode: string;
  /** Status kepatuhan Syariah (DES OJK / ISSI di Indonesia, atau S&P 500 Shariah / DJIM di AS) */
  readonly isSyariah: boolean;
  readonly board: ListingBoard;
  readonly indices: readonly string[];
  /** Ukuran 1 satuan volume standar (BEI: 1 Lot = 100 lembar; US: 1 Share = 1 lembar) */
  readonly lotSize: number;
  /** Klasifikasi likuiditas untuk Liquidity Gate pada Screener */
  readonly liquidityTier?: LiquidityTier;
}

export interface Candle {
  readonly time: string;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  /** Volume dalam lembar saham */
  readonly volume: number;
  /** Frekuensi match / trade prints harian */
  readonly frequency?: number;
}

export type TimeRange = "3M" | "6M" | "1Y" | "2Y";
export type CandleInterval = "1H" | "4H" | "1D" | "1W";
export type InvestmentHorizon = "SHORT_SWING" | "MEDIUM_SWING" | "LONG_TERM";

export interface CandleIntervalMeta {
  readonly code: CandleInterval;
  readonly shortLabel: string;
  readonly fullLabel: string;
}

export const CANDLE_INTERVAL_META: Readonly<
  Record<CandleInterval, CandleIntervalMeta>
> = {
  "1H": {
    code: "1H",
    shortLabel: "1H",
    fullLabel: "Candle 1 Jam (Hourly)",
  },
  "4H": {
    code: "4H",
    shortLabel: "4H",
    fullLabel: "Candle 4 Jam (4-Hour)",
  },
  "1D": {
    code: "1D",
    shortLabel: "1D",
    fullLabel: "Candle Harian (Daily)",
  },
  "1W": {
    code: "1W",
    shortLabel: "1W",
    fullLabel: "Candle Mingguan (Weekly)",
  },
};

export interface HorizonPreset {
  readonly id: InvestmentHorizon;
  readonly title: string;
  readonly targetHoldingLabel: string;
  readonly description: string;
  readonly defaultRange: TimeRange;
  readonly defaultBrokerPeriod: BrokerPeriod;
  readonly waveSensitivityMultiplier: number;
  readonly phaseLookbackBars: number;
  readonly frequencyMaPeriod: number;
}

export const HORIZON_PRESETS: Readonly<Record<InvestmentHorizon, HorizonPreset>> = {
  SHORT_SWING: {
    id: "SHORT_SWING",
    title: "Tactical Swing",
    targetHoldingLabel: "Proyeksi 1 – 3 Minggu",
    description: "Fokus momentum pendek, lonjakan aktivitas order harian, FVG dekat, dan aliran dana 1 minggu.",
    defaultRange: "3M",
    defaultBrokerPeriod: "1W",
    waveSensitivityMultiplier: 0.72,
    phaseLookbackBars: 15,
    frequencyMaPeriod: 10,
  },
  MEDIUM_SWING: {
    id: "MEDIUM_SWING",
    title: "Medium Swing",
    targetHoldingLabel: "Proyeksi 1 – 3 Bulan",
    description: "Siklus Elliott Wave menengah, Harmonic XABCD, VPVR, dan akumulasi institusi 1 bulan.",
    defaultRange: "1Y",
    defaultBrokerPeriod: "1M",
    waveSensitivityMultiplier: 1.0,
    phaseLookbackBars: 30,
    frequencyMaPeriod: 20,
  },
  LONG_TERM: {
    id: "LONG_TERM",
    title: "Position / Long-Term",
    targetHoldingLabel: "Proyeksi 6 – 12+ Bulan",
    description: "Struktur gelombang mayor, tren MA jangka panjang, dan akumulasi posisi institusi 3–6 bulan.",
    defaultRange: "2Y",
    defaultBrokerPeriod: "3M",
    waveSensitivityMultiplier: 1.45,
    phaseLookbackBars: 65,
    frequencyMaPeriod: 30,
  },
};

export interface MarketDataset {
  readonly profile: StockProfile;
  readonly candles: readonly Candle[];
  readonly source: "YAHOO_FINANCE" | "SYNTHETIC_FALLBACK";
  readonly frequencySource: "EXTERNAL_IDX" | "CALIBRATED_MODEL";
  readonly lastUpdated: string;
}

/**
 * Membulatkan harga secara presisi mengikuti konvensi mata uang:
 * - IDR (IDX): bilangan bulat (0 desimal)
 * - USD (US): 2 desimal sen ($0.01)
 */
export function roundMarketPrice(value: number, currency: CurrencyCode = "IDR"): number {
  if (currency === "USD") {
    return Number(value.toFixed(2));
  }
  return Math.round(value);
}

/**
 * Deteksi otomatis presisi desimal dari skala harga apabila mata uang tidak diteruskan ke pure engine.
 */
export function smartRoundPrice(value: number, referencePrice?: number): number {
  const ref = referencePrice ?? Math.abs(value);
  const hasDecimals = Math.abs(ref - Math.round(ref)) > 1e-4;
  if (hasDecimals || ref < 800) {
    // Jika harga desimal (USD) atau di bawah 800 dengan pecahan, jaga 2 desimal bila input memiliki desimal
    if (hasDecimals) return Number(value.toFixed(2));
  }
  return Math.round(value);
}
