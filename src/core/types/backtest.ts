/**
 * Pure Domain Types: Empirical Per-Stock Signal Attribution & Event-Study Backtest
 * Mengacu pada metodologi Event Study (Campbell, Lo & MacKinlay, 1997) dan
 * De-Clustered Non-Overlapping Signal Evaluation (López de Prado, 2018).
 * Zero external dependencies.
 */

export type SignalFactorId =
  | "INSTITUTIONAL_ACCUM_FLOW"
  | "VOLUME_BREAKOUT_MA20"
  | "MA_TREND_PULLBACK"
  | "RSI_OVERSOLD_TURN"
  | "STOCH_RSI_BULL_CROSS"
  | "MACD_BULLISH_CROSS"
  | "BULLISH_FVG_RETEST"
  | "FREQUENCY_SMART_SPIKE"
  | "VOLATILITY_SQUEEZE_BREAKOUT";

export type SignalBehaviorArchetype =
  | "TREND_MOMENTUM_RUNNER"
  | "DIP_MEAN_REVERSION"
  | "ORDER_FLOW_DRIVEN"
  | "BALANCED_HYBRID";

export interface HistoricalSignalSample {
  readonly triggerTime: string;
  readonly entryPrice: number;
  readonly exitTime: string;
  readonly exitPrice: number;
  readonly forwardReturnPct: number;
  readonly maxUpsideMfePct: number;
  readonly maxDrawdownMaePct: number;
}

export interface SignalBacktestStat {
  readonly id: SignalFactorId;
  readonly label: string;
  readonly category: "ORDER_FLOW" | "TREND_BREAKOUT" | "MEAN_REVERSION" | "MOMENTUM";
  readonly ruleSummary: string;
  /** Jumlah sinyal non-overlapping historis yang telah menyelesaikan penuh periode evaluasi H-bar */
  readonly sampleCount: number;
  readonly winCount: number;
  /** Persentase kejadian harga ditutup naik setelah H-bar (%) */
  readonly winRatePct: number;
  /** Selisih Win Rate dibanding membeli acak pada saham yang sama (%) */
  readonly winRateLiftPct: number;
  /** Rata-rata imbal hasil setelah H-bar (%) */
  readonly avgReturnPct: number;
  /** Excess Return / Alpha terhadap rata-rata return acak saham ini (%) */
  readonly alphaVsBaselinePct: number;
  /** Rata-rata potensi kenaikan puncak intrabar selama H-bar (Maximum Favorable Excursion, %) */
  readonly avgMfePct: number;
  /** Rata-rata risiko penurunan terdalam selama H-bar (Maximum Adverse Excursion, %) */
  readonly avgMaePct: number;
  /** Rasio total persentase profit dibagi total persentase rugi */
  readonly profitFactor: number;
  /** Skor Keunggulan Statistik Terkoreksi Sampel (Empirical Bayes Edge Score, 0 - 100) */
  readonly edgeScore: number;
  readonly reliability: "PROVEN" | "MODERATE" | "LIMITED_SAMPLE";
  /** Apakah indikator ini sedang menyala/aktif pada 1-3 bar terakhir saat ini? */
  readonly isActiveNow: boolean;
  readonly lastTriggeredTime: string | null;
  readonly recentSamples: readonly HistoricalSignalSample[];
}

export interface StockHistoricalSignalAttribution {
  /** Jumlah bar ke depan yang diuji untuk setiap trigger (disesuaikan dengan Horizon proyeksi) */
  readonly forwardHoldingBars: number;
  readonly evaluatedBarsCount: number;
  /** Tolok ukur dasar: berapa peluang menang & rata-rata return bila membeli acak di hari apa saja pada saham ini */
  readonly baselineWinRatePct: number;
  readonly baselineAvgReturnPct: number;
  /** Karakter kepribadian historis pergerakan saham ini */
  readonly dominantArchetype: SignalBehaviorArchetype;
  readonly archetypeLabel: string;
  /** Peringkat seluruh indikator dari yang paling terbukti secara historis pada saham ini */
  readonly rankedSignals: readonly SignalBacktestStat[];
  /** Indikator #1 paling terbukti (minimal sampel memadai) */
  readonly bestProvenSignal: SignalBacktestStat | null;
  /** Daftar indikator yang sudah terbukti kuat (Win Rate & Edge tinggi) DAN sedang aktif menyala sekarang */
  readonly activeProvenSignals: readonly SignalBacktestStat[];
  readonly executiveSummary: string;
}
