/**
 * Pure Domain Types: Institutional Quantitative Trading Ideas & Execution Plan (Entry, SL, TP1, TP2, R:R)
 * Mengacu pada standar manajemen risiko Van Tharp (R-Multiples), Wilder ATR Volatility Stops,
 * dan presisi Fraksi Harga BEI (IDX) / Cent Precision (US).
 * Zero external dependencies.
 */

import type {
  CurrencyCode,
  InvestmentHorizon,
  MarketRegion,
} from "./market";

export type TradeSetupType =
  | "PULLBACK_ACCUMULATION"
  | "MOMENTUM_BREAKOUT"
  | "REVERSAL_CONFLUENCE"
  | "WAIT_FOR_TRIGGER";

export type TradeActionStatus = "ACTIONABLE_BUY" | "WATCHLIST_WAIT";

export interface TradingIdeaPlan {
  readonly ticker: string;
  readonly name: string;
  readonly region: MarketRegion;
  readonly currency: CurrencyCode;
  readonly sector: string;
  readonly isSyariah: boolean;
  readonly lotSize: number;
  readonly horizon: InvestmentHorizon;

  readonly status: TradeActionStatus;
  readonly setupType: TradeSetupType;
  readonly setupLabel: string;
  /** Skor kelayakan ide trading (0 - 100) */
  readonly convictionScore: number;

  // Harga & Zona Eksekusi Terkuantisasi Fraksi Bursa
  readonly currentPrice: number;
  readonly entryLow: number;
  readonly entryHigh: number;
  readonly entryMid: number;

  // Proteksi Risiko (Stop Loss berbasis Struktur + Buffer ATR)
  readonly stopLoss: number;
  /** Persentase jarak Stop Loss dari titik tengah Entry (selalu negatif, mis. -4.2%) */
  readonly stopLossPct: number;
  readonly invalidationReason: string;

  // Target Ambil Untung Bertahap (TP1 Konservatif & TP2 Ekstensi)
  readonly tp1: number;
  readonly tp1Pct: number;
  readonly tp1Reason: string;
  readonly tp2: number;
  readonly tp2Pct: number;
  readonly tp2Reason: string;

  // Metrik Risk : Reward & Sizing Portofolio (Aturan Risiko 1% Ekuitas)
  readonly rrTp1: number;
  readonly rrTp2: number;
  /** Rekomendasi alokasi maksimum dari total modal jika membatasi risiko kerugian 1% portofolio */
  readonly suggestedAllocationPct: number;

  // Bukti Pendukung Lintas Pilar
  readonly historicalWinRatePct: number | null;
  readonly historicalSignalLabel: string | null;
  readonly bandarScore: number;
  readonly topAccumulatorCode: string;
  readonly marginOfSafetyPct: number | null;
  readonly piotroskiScore: number | null;
  readonly catalysts: readonly string[];
  readonly thesis: string;
}
