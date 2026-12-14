/**
 * Pure Domain Types: Technical Analysis (Indicators, Divergence, Elliott Wave, Market Phase)
 * Zero external dependencies.
 */

export interface TimeValuePoint {
  readonly time: string;
  readonly value: number;
}

export interface MacdPoint {
  readonly time: string;
  readonly macd: number;
  readonly signal: number;
  readonly histogram: number;
}

export interface StochRsiPoint {
  readonly time: string;
  /** Fast Smoothed StochRSI %K (SMA-3 dari Raw StochRSI-14, skala 0 - 100) */
  readonly k: number;
  /** Signal Line %D (SMA-3 dari %K, skala 0 - 100) */
  readonly d: number;
}

export interface IndicatorSnapshot {
  readonly sma20: readonly TimeValuePoint[];
  readonly sma50: readonly TimeValuePoint[];
  readonly sma150: readonly TimeValuePoint[];
  readonly sma200: readonly TimeValuePoint[];
  readonly ema21: readonly TimeValuePoint[];
  readonly volumeSma20: readonly TimeValuePoint[];
  readonly rsi14: readonly TimeValuePoint[];
  readonly rsiSma14: readonly TimeValuePoint[];
  readonly stochRsi: readonly StochRsiPoint[];
  readonly atr14: readonly TimeValuePoint[];
  readonly macd: readonly MacdPoint[];
}

export type PivotKind = "HIGH" | "LOW";

export interface SwingPivot {
  readonly index: number;
  readonly time: string;
  readonly price: number;
  readonly kind: PivotKind;
}

export type DivergenceType =
  | "REGULAR_BULLISH"
  | "HIDDEN_BULLISH"
  | "REGULAR_BEARISH"
  | "HIDDEN_BEARISH";

export interface DivergenceSignal {
  readonly id: string;
  readonly type: DivergenceType;
  readonly indicator: "RSI_14" | "MACD";
  readonly startTime: string;
  readonly endTime: string;
  readonly startPrice: number;
  readonly endPrice: number;
  readonly startIndicatorValue: number;
  readonly endIndicatorValue: number;
  /** Kekuatan sinyal 0 - 100 */
  readonly strength: number;
  readonly description: string;
}

export type WaveLabel =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "A"
  | "B"
  | "C";

export interface WavePoint {
  readonly label: WaveLabel;
  readonly index: number;
  readonly time: string;
  readonly price: number;
  /** Menandai apakah titik gelombang ini masih berjalan / belum terkonfirmasi pembalikan penuh */
  readonly isDeveloping?: boolean;
}

export interface WaveProjectionPoint {
  readonly label: string;
  readonly time: string;
  readonly price: number;
}

export interface ElliottWaveRuleCheck {
  readonly ruleName: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface ElliottWaveAnalysis {
  readonly trend:
    | "BULLISH_IMPULSE"
    | "BEARISH_IMPULSE"
    | "CORRECTION_ABC"
    | "FORMING";
  /** COMPLETED = struktur gelombang utama telah tuntas; DEVELOPING = gelombang terakhir masih aktif terbentuk / proyeksi */
  readonly completionStatus?: "COMPLETED" | "DEVELOPING";
  readonly degreeLabel?: string;
  readonly currentWave: string;
  readonly confidence: number;
  /** Titik gelombang yang tervalidasi ketat terhadap OHLC & aturan kardinal */
  readonly points: readonly WavePoint[];
  /** Segmen gelombang aktif / proyeksi berjalan yang digambar putus-putus (terpisah dari gelombang selesai) */
  readonly projectedPath?: readonly WaveProjectionPoint[];
  readonly fibonacciTargets: readonly {
    readonly label: string;
    readonly price: number;
  }[];
  readonly invalidationLevel: number | null;
  readonly ruleChecks: readonly ElliottWaveRuleCheck[];
  readonly summary: string;
}

export type MarketPhaseType =
  | "ACCUMULATION"
  | "MARKUP"
  | "DISTRIBUTION"
  | "MARKDOWN";

export interface MarketPhaseAnalysis {
  readonly phase: MarketPhaseType;
  readonly stageLabel: string;
  readonly confidence: number;
  readonly supportLevel: number;
  readonly resistanceLevel: number;
  readonly volatilityRatio: number;
  readonly maAlignment: "BULLISH" | "BEARISH" | "MIXED";
  readonly reasons: readonly string[];
}

export type ConfluenceBias =
  | "STRONG_BULLISH"
  | "BULLISH_BIAS"
  | "NEUTRAL_WAIT"
  | "BEARISH_CAUTION";

export type FvgDirection = "BULLISH" | "BEARISH";
export type FvgMitigationStatus = "FRESH" | "PARTIAL" | "MITIGATED";

export interface FvgZone {
  readonly id: string;
  readonly direction: FvgDirection;
  /** Tanggal candle tengah (displacement candle) saat FVG terbentuk */
  readonly time: string;
  readonly endTime: string;
  readonly top: number;
  readonly bottom: number;
  /** Consequent Encroachment (50% titik tengah FVG) */
  readonly midpoint: number;
  readonly gapPercent: number;
  readonly status: FvgMitigationStatus;
  readonly mitigatedPercent: number;
  /** Jarak persentase harga saat ini ke zona FVG */
  readonly distancePercent: number;
}

export interface FvgAnalysis {
  readonly activeZones: readonly FvgZone[];
  readonly nearestBullish: FvgZone | null;
  readonly nearestBearish: FvgZone | null;
  readonly freshBullishCount: number;
  readonly freshBearishCount: number;
  readonly summary: string;
}

export type HarmonicPatternName =
  | "GARTLEY"
  | "BAT"
  | "BUTTERFLY"
  | "CRAB"
  | "SHARK";

export interface HarmonicPoint {
  readonly leg: "X" | "A" | "B" | "C" | "D";
  readonly index: number;
  readonly time: string;
  readonly price: number;
}

export interface HarmonicPatternMatch {
  readonly name: HarmonicPatternName;
  readonly direction: "BULLISH" | "BEARISH";
  readonly status: "COMPLETED" | "FORMING_PRZ";
  /** Akurasi rasio Fibonacci 0 - 100 */
  readonly accuracy: number;
  readonly points: readonly HarmonicPoint[];
  readonly ratios: {
    readonly abXa: number;
    readonly bcAb: number;
    readonly adXa: number;
  };
  readonly przLow: number;
  readonly przHigh: number;
  readonly tp1: number;
  readonly tp2: number;
  readonly stopLoss: number;
  readonly summary: string;
}

export interface HarmonicAnalysis {
  readonly primaryPattern: HarmonicPatternMatch | null;
  readonly alternativePatterns: readonly HarmonicPatternMatch[];
}

export type FrequencyFootprint =
  | "BANDAR_SPLIT_SPIKE"
  | "INSTITUTIONAL_BLOCK"
  | "RETAIL_CHURN"
  | "NORMAL_FLOW";

export interface FrequencyPoint {
  readonly time: string;
  readonly frequency: number;
  readonly avgLotPerTx: number;
  readonly spikeRatio: number;
  /** Indeks Frequency Analyzer (0 - 100) untuk mendeteksi anomali split-order */
  readonly analyzerScore: number;
}

export interface FrequencyAnalysis {
  readonly latestFrequency: number;
  readonly avgFrequency: number;
  readonly latestSpikeRatio: number;
  readonly latestAvgLotPerTx: number;
  readonly baselineAvgLotPerTx: number;
  readonly latestAnalyzerScore: number;
  readonly footprint: FrequencyFootprint;
  readonly spikeCountRecent: number;
  readonly series: readonly FrequencyPoint[];
  readonly summary: string;
}

export type VpvrNodeKind = "POC" | "HVN" | "LVN" | "NORMAL";
export type VpvrPositionStatus =
  | "ABOVE_VA"
  | "INSIDE_VA_UPPER"
  | "INSIDE_VA_LOWER"
  | "BELOW_VA";

export interface VpvrBin {
  readonly priceLow: number;
  readonly priceHigh: number;
  readonly priceCenter: number;
  readonly totalLot: number;
  readonly buyLot: number;
  readonly sellLot: number;
  /** Rasio terhadap bin POC (0.0 - 1.0) untuk panjang bar horizontal */
  readonly normalizedWidth: number;
  readonly inValueArea: boolean;
  readonly kind: VpvrNodeKind;
}

export interface VpvrAnalysis {
  /** Point of Control — Harga dengan transaksi kumulatif terbesar */
  readonly pocPrice: number;
  /** Value Area High — Batas atas 70% distribusi volume (1-Sigma Steidlmayer) */
  readonly vahPrice: number;
  /** Value Area Low — Batas bawah 70% distribusi volume */
  readonly valPrice: number;
  readonly valueAreaVolumePercent: number;
  readonly positionStatus: VpvrPositionStatus;
  readonly nearestHvnSupport: number | null;
  readonly nearestLvnVacuum: number | null;
  readonly bins: readonly VpvrBin[];
}

export type RrgQuadrant = "LEADING" | "WEAKENING" | "LAGGING" | "IMPROVING";

export interface RrgTrailPoint {
  readonly time: string;
  /** Sumbu X berpusat di 100.0 */
  readonly rsRatio: number;
  /** Sumbu Y berpusat di 100.0 */
  readonly rsMomentum: number;
}

export interface RrgEntityLine {
  readonly id: string;
  readonly name: string;
  readonly group: string;
  readonly isSyariah?: boolean;
  readonly indices?: readonly string[];
  readonly currentQuadrant: RrgQuadrant;
  readonly rsRatio: number;
  readonly rsMomentum: number;
  readonly returnChangePct: number;
  /** Kekuatan relatif komposit untuk pemeringkatan sektor/emiten */
  readonly rrgStrengthScore: number;
  /** Titik ekor cacing berurutan dari terlama ke terbaru (kepala di indeks terakhir) */
  readonly trail: readonly RrgTrailPoint[];
}

export interface RrgConclusion {
  readonly headline: string;
  readonly rotationRegime: string;
  readonly sweetSpotItems: readonly string[];
  readonly leadingItems: readonly string[];
  readonly profitTakingItems: readonly string[];
  readonly avoidLaggingItems: readonly string[];
  readonly actionableTakeaway: string;
}

export interface ConfluenceVerdict {
  readonly bias: ConfluenceBias;
  readonly label: string;
  /** Skor konfluensi gabungan 0 - 100 */
  readonly convictionScore: number;
  readonly headline: string;
  readonly primaryTarget: number | null;
  readonly supportZone: number;
  readonly invalidationStop: number;
  readonly pillars: readonly {
    readonly name: string;
    readonly value: string;
    readonly tone: "POSITIVE" | "NEUTRAL" | "NEGATIVE";
  }[];
}

