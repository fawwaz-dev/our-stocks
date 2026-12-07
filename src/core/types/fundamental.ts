/**
 * Pure Domain Types: Quantitative Fundamental, Valuation & Financial Quality Analysis
 * Mengacu pada standar CFA Institute, Piotroski (2000), Altman (1968/2000),
 * Damodaran Intrinsic Valuation, dan AQR Quality-Minus-Junk (Asness et al., 2019).
 * Zero external dependencies.
 */

export type ValuationRegime =
  | "DEEP_UNDERVALUED"
  | "UNDERVALUED"
  | "FAIR_VALUE"
  | "PREMIUM_GROWTH"
  | "OVERVALUED";

export type QuantEquityStyle =
  | "QUALITY_COMPOUNDER"
  | "DEEP_VALUE_CASHCOW"
  | "GARP_GROWTH"
  | "DIVIDEND_DEFENSIVE"
  | "TURNAROUND_SPECULATIVE"
  | "VALUE_TRAP_RISK";

export type AltmanZone = "SAFE" | "GREY" | "DISTRESS";

/**
 * Data laporan keuangan mentah per saham (TTM / Annualized terbaru)
 * yang disuplai oleh Fundamental Port Adapter.
 */
export interface RawFundamentalSnapshot {
  readonly ticker: string;
  readonly source: "YAHOO_FUNDAMENTAL" | "CALIBRATED_FINANCIALS";
  /** Laba bersih per saham (TTM) dalam mata uang saham (IDR / USD) */
  readonly epsTtm: number;
  /** Proyeksi EPS 12 bulan ke depan */
  readonly epsForward: number;
  /** Nilai buku ekuitas per saham (Book Value Per Share) */
  readonly bvps: number;
  /** Return on Equity (%) */
  readonly roePct: number;
  /** Return on Assets (%) */
  readonly roaPct: number;
  /** Return on Invested Capital (%) */
  readonly roicPct: number;
  /** Margin Kotor (%) */
  readonly grossMarginPct: number;
  /** Margin Usaha / Operating Margin (%) */
  readonly operatingMarginPct: number;
  /** Margin Laba Bersih / Net Profit Margin (%) */
  readonly netMarginPct: number;
  /** Pertumbuhan Pendapatan Tahunan YoY (%) */
  readonly revenueGrowthYoYPct: number;
  /** Pertumbuhan EPS Tahunan YoY (%) */
  readonly epsGrowthYoYPct: number;
  /** Debt-to-Equity Ratio (x, mis. 0.45 = 45% DER; pada Bank memakai rasio liabilitas pendanaan non-DPK terkalibrasi) */
  readonly debtToEquity: number;
  /** Net Debt / EBITDA (x; negatif berarti Net Cash!) */
  readonly netDebtToEbitda: number;
  /** Current Ratio (x) */
  readonly currentRatio: number;
  /** Interest Coverage Ratio (EBIT / Beban Bunga, x) */
  readonly interestCoverage: number;
  /** Imbal Hasil Dividen Tahunan (%) */
  readonly dividendYieldPct: number;
  /** Rasio Pembayaran Dividen (%) */
  readonly payoutRatioPct: number;
  /** Rasio EV / EBITDA perusahaan */
  readonly evToEbitda: number;
  /** Imbal Hasil Arus Kas Bebas (Free Cash Flow Yield, %) */
  readonly fcfYieldPct: number;
  /** Rasio Konversi Kas Operasi terhadap Laba Bersih (OCF / Net Income; > 1.0 berarti laba berkualitas kas) */
  readonly ocfToNetIncome: number;

  // Pembanding Median Sektoral (untuk Z-Score Valuasi Relatif Sektor)
  readonly sectorMedianPe: number;
  readonly sectorMedianPbv: number;
  readonly sectorMedianEvEbitda: number;

  // Indikator Perubahan Tahunan (Delta YoY) untuk 9 kriteria Piotroski F-Score
  readonly deltaRoaPositive: boolean;
  readonly deltaLeverageDown: boolean;
  readonly deltaLiquidityUp: boolean;
  readonly noShareDilution: boolean;
  readonly deltaGrossMarginUp: boolean;
  readonly deltaAssetTurnoverUp: boolean;
}

export interface PiotroskiBreakdown {
  readonly totalScore: number; // 0 - 9
  readonly profitabilityScore: number; // 0 - 4
  readonly leverageLiquidityScore: number; // 0 - 3
  readonly efficiencyScore: number; // 0 - 2
  readonly label: "STRONG" | "STABLE" | "WEAK";
  readonly details: readonly {
    readonly criterion: string;
    readonly passed: boolean;
  }[];
}

export interface FundamentalFactorScores {
  /** Skor Valuasi Murah / Margin of Safety (0 - 100) */
  readonly valueScore: number;
  /** Skor Kualitas Profitabilitas & Neraca / QMJ (0 - 100) */
  readonly qualityScore: number;
  /** Skor Pertumbuhan Pendapatan & Laba (0 - 100) */
  readonly growthScore: number;
  /** Skor Kesehatan Neraca & Dividen (0 - 100) */
  readonly incomeSafetyScore: number;
  /** Skor Komposit Kuantitatif Fundamental (0 - 100) */
  readonly compositeScore: number;
}

export interface FundamentalAnalysis {
  readonly source: "YAHOO_FUNDAMENTAL" | "CALIBRATED_FINANCIALS";
  readonly valuationMethod:
    | "GORDON_ROE_PBV_BANK"
    | "BLENDED_DCF_GRAHAM_MULTIPLES";
  readonly style: QuantEquityStyle;
  readonly styleLabel: string;
  readonly valuationRegime: ValuationRegime;
  readonly valuationLabel: string;

  // Valuasi Intrinsik & Relatif
  readonly fairValue: number;
  /** Margin of Safety (%) = ((FairValue - Price) / FairValue) * 100 */
  readonly marginOfSafetyPct: number;
  readonly peTtm: number;
  readonly peForward: number;
  readonly pbv: number;
  readonly justifiedPbv: number;
  readonly pegRatio: number;
  readonly evToEbitda: number;
  readonly fcfYieldPct: number;
  readonly earningsYieldPct: number;
  readonly dividendYieldPct: number;
  readonly payoutRatioPct: number;

  // Diskon/Premi terhadap Median Sektor (%)
  readonly sectorMedianPe: number;
  readonly sectorMedianPbv: number;
  readonly peVsSectorPct: number;

  // Profitabilitas, Pertumbuhan & Solvabilitas
  readonly epsTtm: number;
  readonly bvps: number;
  readonly roePct: number;
  readonly roaPct: number;
  readonly roicPct: number;
  readonly grossMarginPct: number;
  readonly operatingMarginPct: number;
  readonly netMarginPct: number;
  readonly revenueGrowthYoYPct: number;
  readonly epsGrowthYoYPct: number;
  readonly debtToEquity: number;
  readonly netDebtToEbitda: number;
  readonly currentRatio: number;
  readonly interestCoverage: number;
  readonly ocfToNetIncome: number;

  // Skor Akademik Institusional
  readonly piotroski: PiotroskiBreakdown;
  readonly altmanZScore: number;
  readonly altmanZone: AltmanZone;
  readonly factors: FundamentalFactorScores;
  readonly summary: string;
}
