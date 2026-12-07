import type {
  AltmanZone,
  FundamentalAnalysis,
  FundamentalFactorScores,
  PiotroskiBreakdown,
  QuantEquityStyle,
  RawFundamentalSnapshot,
  ValuationRegime,
} from "@/core/types/fundamental";
import { roundMarketPrice, type StockProfile } from "@/core/types/market";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Menghitung 9-Kriteria Piotroski F-Score (Joseph D. Piotroski, 2000, Journal of Accounting Research):
 * - Profitabilitas (0 - 4): ROA > 0, CFO > 0, Delta ROA > 0, Accrual Cash Backing (CFO > Net Income)
 * - Leverage, Likuiditas & Sumber Dana (0 - 3): Delta Leverage <= 0, Delta Current Ratio > 0, Tanpa Dilusi Saham
 * - Efisiensi Operasional (0 - 2): Delta Gross Margin > 0, Delta Asset Turnover > 0
 */
export function computePiotroskiFScore(
  raw: RawFundamentalSnapshot
): PiotroskiBreakdown {
  const c1RoaPos = raw.roaPct > 0;
  const c2CfoPos =
    (raw.epsTtm > 0 && raw.ocfToNetIncome > 0) || raw.fcfYieldPct > 0;
  const c3DeltaRoa = raw.deltaRoaPositive;
  const c4AccrualQuality = raw.epsTtm > 0 && raw.ocfToNetIncome >= 1.0;

  const c5DeltaLev = raw.deltaLeverageDown;
  const c6DeltaLiq = raw.deltaLiquidityUp;
  const c7NoDilution = raw.noShareDilution;

  const c8DeltaGm = raw.deltaGrossMarginUp;
  const c9DeltaAt = raw.deltaAssetTurnoverUp;

  const profitabilityScore =
    (c1RoaPos ? 1 : 0) +
    (c2CfoPos ? 1 : 0) +
    (c3DeltaRoa ? 1 : 0) +
    (c4AccrualQuality ? 1 : 0);

  const leverageLiquidityScore =
    (c5DeltaLev ? 1 : 0) + (c6DeltaLiq ? 1 : 0) + (c7NoDilution ? 1 : 0);

  const efficiencyScore = (c8DeltaGm ? 1 : 0) + (c9DeltaAt ? 1 : 0);

  const totalScore =
    profitabilityScore + leverageLiquidityScore + efficiencyScore;

  const label: PiotroskiBreakdown["label"] =
    totalScore >= 7 ? "STRONG" : totalScore >= 4 ? "STABLE" : "WEAK";

  return {
    totalScore,
    profitabilityScore,
    leverageLiquidityScore,
    efficiencyScore,
    label,
    details: [
      { criterion: "ROA Positif (Laba Bersih > 0)", passed: c1RoaPos },
      { criterion: "Arus Kas Operasi (OCF) Positif", passed: c2CfoPos },
      { criterion: "Peningkatan ROA Tahunan (ΔROA > 0)", passed: c3DeltaRoa },
      {
        criterion: "Kualitas Akrual (OCF ≥ Laba Bersih)",
        passed: c4AccrualQuality,
      },
      {
        criterion: "Penurunan Rasio Utang Jangka Panjang",
        passed: c5DeltaLev,
      },
      { criterion: "Penguatan Likuiditas Lancar", passed: c6DeltaLiq },
      { criterion: "Bebas Dilusi Penerbitan Saham Baru", passed: c7NoDilution },
      { criterion: "Ekspansi Gross Margin (ΔGM > 0)", passed: c8DeltaGm },
      {
        criterion: "Peningkatan Perputaran Aset (ΔATO > 0)",
        passed: c9DeltaAt,
      },
    ],
  };
}

/**
 * Estimasi Altman Z''-Score (Adaptasi Lintas Sektor & Pasar Berkembang — Edward Altman, 1995/2000):
 * Z'' = 6.56*X1 (Modal Kerja/Aset) + 3.26*X2 (Saldo Laba/Aset) + 6.72*X3 (EBIT/Aset) + 1.05*X4 (Ekuitas/Liabilitas)
 * Zona: SAFE (>= 2.60), GREY (1.10 - 2.59), DISTRESS (< 1.10)
 */
export function computeAltmanZDoublePrime(
  raw: RawFundamentalSnapshot,
  isBank: boolean
): { readonly zScore: number; readonly zone: AltmanZone } {
  if (isBank) {
    // Untuk perbankan, kesehatan solvabilitas diproksikan dari kualitas ROE, kecukupan ekuitas & likuiditas
    const bankHealth =
      1.85 +
      clamp(raw.roePct / 12, -0.8, 1.8) +
      clamp(raw.roaPct / 2.2, -0.5, 1.2);
    const zScore = Number(bankHealth.toFixed(2));
    const zone: AltmanZone =
      zScore >= 2.6 ? "SAFE" : zScore >= 1.2 ? "GREY" : "DISTRESS";
    return { zScore, zone };
  }

  // Proksi rasio neraca terkalibrasi ke komponen X1..X4 Altman Z''
  const x1WorkingCap = clamp((raw.currentRatio - 1.0) / 3.2, -0.25, 0.38);
  const x2RetainedEarnings = clamp(
    (raw.roePct * (1 - raw.payoutRatioPct / 100)) / 42,
    -0.3,
    0.45
  );
  const x3EbitToAssets = clamp((raw.roicPct * 0.72) / 100, -0.2, 0.35);
  const x4BookEquityToDebt = clamp(
    1 / Math.max(0.22, raw.debtToEquity),
    0.15,
    4.2
  );

  const zRaw =
    6.56 * x1WorkingCap +
    3.26 * x2RetainedEarnings +
    6.72 * x3EbitToAssets +
    1.05 * x4BookEquityToDebt;

  const zScore = Number(clamp(zRaw, -1.5, 9.8).toFixed(2));
  const zone: AltmanZone =
    zScore >= 2.6 ? "SAFE" : zScore >= 1.1 ? "GREY" : "DISTRESS";

  return { zScore, zone };
}

/**
 * Mesin Utama Valuasi Intrinsik & Skor Multi-Faktor Kuantitatif (CFA / Damodaran / AQR QMJ):
 * Pure Function — Zero External Dependencies.
 */
export function analyzeFundamentals(
  profile: StockProfile,
  currentPrice: number,
  raw: RawFundamentalSnapshot
): FundamentalAnalysis {
  const safePrice = Math.max(0.01, currentPrice);
  const isUs = profile.region === "US";
  const isBank =
    profile.sector === "Financials" &&
    !/VISA|MASTERCARD|^V$|^MA$|SPGI/i.test(profile.ticker);

  // Parameter Makroekonomi Diskonto (Damodaran ERP Framework)
  // IDX (IDR): Rf SBN 10Y ~6.75% + ERP ~4.75% => Cost of Equity = 11.5%, Terminal g = 5.5%
  // US  (USD): Rf UST 10Y ~4.25% + ERP ~4.50% => Cost of Equity = 8.75%, Terminal g = 3.5%
  const costOfEquity = isUs ? 0.0875 : 0.115;
  const bondYieldPct = isUs ? 4.4 : 6.75;
  const terminalGrowth = isUs ? 0.035 : 0.055;

  const peTtm =
    raw.epsTtm > 0 ? Number((safePrice / raw.epsTtm).toFixed(2)) : 0;
  const peForward =
    raw.epsForward > 0 ? Number((safePrice / raw.epsForward).toFixed(2)) : 0;
  const pbv =
    raw.bvps > 0 ? Number((safePrice / raw.bvps).toFixed(2)) : 1.0;

  const effectiveGrowthForPeg = Math.max(
    3.5,
    (raw.epsGrowthYoYPct + raw.revenueGrowthYoYPct) / 2
  );
  const pegRatio =
    peTtm > 0
      ? Number((peTtm / effectiveGrowthForPeg).toFixed(2))
      : 0;

  const earningsYieldPct =
    raw.epsTtm > 0 ? Number(((raw.epsTtm / safePrice) * 100).toFixed(2)) : 0;

  // Justified PBV (Damodaran Residual Income / Gordon Growth ROE Model): (ROE - g) / (Ke - g)
  const roeDec = raw.roePct / 100;
  const retention = clamp(1 - raw.payoutRatioPct / 100, 0.15, 0.85);
  const sustG = clamp(roeDec * retention, 0.015, terminalGrowth);
  const rawJustifiedPbv =
    roeDec > sustG
      ? (roeDec - sustG) / Math.max(0.025, costOfEquity - sustG)
      : 0.7;
  const justifiedPbv = Number(clamp(rawJustifiedPbv, 0.55, 7.5).toFixed(2));

  // =========================================================================
  // KALKULASI NILAI INTRINSIK (FAIR VALUE) & MARGIN OF SAFETY
  // =========================================================================
  let rawFairValue: number;
  let valuationMethod: FundamentalAnalysis["valuationMethod"];

  if (isBank && raw.bvps > 0) {
    valuationMethod = "GORDON_ROE_PBV_BANK";
    const gordonBankValue = raw.bvps * justifiedPbv;
    const fwdPeAnchor =
      raw.epsForward > 0
        ? raw.epsForward * raw.sectorMedianPe * clamp(raw.roePct / 15, 0.75, 1.35)
        : gordonBankValue;
    rawFairValue = gordonBankValue * 0.68 + fwdPeAnchor * 0.32;
  } else {
    valuationMethod = "BLENDED_DCF_GRAHAM_MULTIPLES";
    const baseEps =
      raw.epsTtm > 0 && raw.epsForward > 0
        ? raw.epsTtm * 0.45 + raw.epsForward * 0.55
        : Math.max(raw.epsTtm, raw.epsForward);

    if (baseEps > 0) {
      // 1. Model 2-Stage Discounted Owner Earnings (5 Tahun Pertumbuhan + Terminal Value)
      const stage1G = clamp(
        (raw.epsGrowthYoYPct * 0.65 + raw.revenueGrowthYoYPct * 0.35) / 100,
        -0.04,
        0.22
      );
      let pvStage1 = 0;
      let projectedEps = baseEps;
      for (let t = 1; t <= 5; t++) {
        projectedEps *= 1 + stage1G;
        pvStage1 += projectedEps / Math.pow(1 + costOfEquity, t);
      }
      const terminalVal =
        (projectedEps * (1 + terminalGrowth)) /
        Math.max(0.03, costOfEquity - terminalGrowth);
      const pvTerminal = terminalVal / Math.pow(1 + costOfEquity, 5);
      const dcfIntrinsic = pvStage1 + pvTerminal;

      // 2. Model Benjamin Graham Terkoreksi Suku Bunga (Konservatif 1.5g)
      const gClampedPct = clamp(stage1G * 100, 0, 20);
      const grahamIntrinsic =
        baseEps * (8.5 + 1.5 * gClampedPct) * (4.4 / bondYieldPct);

      // 3. Model Justified Sector Multiple Berbobot ROIC (Quality Premium)
      const qualityMult = clamp(raw.roicPct / 13.5, 0.72, 1.45);
      const sectorFairVal = baseEps * raw.sectorMedianPe * qualityMult;

      rawFairValue =
        dcfIntrinsic * 0.45 + grahamIntrinsic * 0.25 + sectorFairVal * 0.3;
    } else {
      // Emiten teknologi / turnaround pra-laba: jangkar nilai buku & pertumbuhan pendapatan
      const revPrem = clamp(1 + raw.revenueGrowthYoYPct / 40, 0.65, 1.6);
      rawFairValue = Math.max(
        safePrice * 0.65,
        raw.bvps * Math.max(0.85, raw.sectorMedianPbv * 0.65) * revPrem
      );
    }
  }

  const fairValue = roundMarketPrice(
    Math.max(safePrice * 0.35, rawFairValue),
    profile.currency
  );

  // Rumus Standar Benjamin Graham: MoS = (Fair Value - Market Price) / Fair Value
  const marginOfSafetyPct = Number(
    clamp(((fairValue - safePrice) / Math.max(0.01, fairValue)) * 100, -140, 80).toFixed(1)
  );

  const peVsSectorPct =
    peTtm > 0 && raw.sectorMedianPe > 0
      ? Number(
          (((peTtm - raw.sectorMedianPe) / raw.sectorMedianPe) * 100).toFixed(1)
        )
      : 0;

  // =========================================================================
  // SKOR AKADEMIK PIOTROSKI F-SCORE & ALTMAN Z''-SCORE
  // =========================================================================
  const piotroski = computePiotroskiFScore(raw);
  const altman = computeAltmanZDoublePrime(raw, isBank);

  // =========================================================================
  // SKOR MULTI-FAKTOR KUANTITATIF (AQR QMJ + FAMA-FRENCH 5-FACTOR)
  // =========================================================================
  // 1. Value Factor (0 - 100)
  let valueScore = 50 + marginOfSafetyPct * 0.85;
  if (peTtm > 0 && peTtm < raw.sectorMedianPe * 0.85) valueScore += 8;
  if (peTtm > raw.sectorMedianPe * 1.45) valueScore -= 8;
  if (raw.fcfYieldPct >= (isUs ? 4.5 : 7.0)) valueScore += 7;
  if (raw.epsTtm <= 0) valueScore -= 18;
  valueScore = Math.round(clamp(valueScore, 8, 98));

  // 2. Quality Factor / QMJ (0 - 100)
  let qualityScore =
    22 +
    clamp(raw.roePct * 1.65, -10, 34) +
    clamp(raw.roicPct * 1.35, -8, 26) +
    (piotroski.totalScore / 9) * 20;
  if (raw.ocfToNetIncome >= 1.05 && raw.epsTtm > 0) qualityScore += 5;
  if (raw.netMarginPct >= 18) qualityScore += 4;
  qualityScore = Math.round(clamp(qualityScore, 10, 98));

  // 3. Growth Factor (0 - 100)
  let growthScore =
    42 +
    clamp(raw.epsGrowthYoYPct * 1.4, -22, 32) +
    clamp(raw.revenueGrowthYoYPct * 1.3, -15, 24);
  if (pegRatio > 0 && pegRatio <= 1.25) growthScore += 6;
  growthScore = Math.round(clamp(growthScore, 10, 97));

  // 4. Solvency & Dividend Factor (0 - 100)
  const divTarget = isUs ? 2.8 : 5.0;
  let incomeSafetyScore =
    45 +
    clamp((raw.dividendYieldPct / divTarget) * 18, 0, 24) +
    (altman.zone === "SAFE" ? 18 : altman.zone === "GREY" ? 6 : -16);
  if (!isBank && raw.netDebtToEbitda <= 0) incomeSafetyScore += 10; // Net Cash!
  if (!isBank && raw.debtToEquity > 1.5) incomeSafetyScore -= 12;
  incomeSafetyScore = Math.round(clamp(incomeSafetyScore, 10, 98));

  const compositeScore = Math.round(
    valueScore * 0.30 +
      qualityScore * 0.35 +
      growthScore * 0.20 +
      incomeSafetyScore * 0.15
  );

  const factors: FundamentalFactorScores = {
    valueScore,
    qualityScore,
    growthScore,
    incomeSafetyScore,
    compositeScore,
  };

  // =========================================================================
  // KLASIFIKASI REZIM VALUASI & GAYA EKUITAS KUANTITATIF
  // =========================================================================
  let valuationRegime: ValuationRegime;
  let valuationLabel: string;

  if (marginOfSafetyPct >= 22 && raw.epsTtm > 0) {
    valuationRegime = "DEEP_UNDERVALUED";
    valuationLabel = "Deep Undervalued";
  } else if (marginOfSafetyPct >= 8 && raw.epsTtm > 0) {
    valuationRegime = "UNDERVALUED";
    valuationLabel = "Undervalued (Diskon)";
  } else if (marginOfSafetyPct >= -12) {
    valuationRegime = "FAIR_VALUE";
    valuationLabel = "Fair Value (Wajar)";
  } else if (qualityScore >= 76 && growthScore >= 65 && marginOfSafetyPct >= -32) {
    valuationRegime = "PREMIUM_GROWTH";
    valuationLabel = "Quality Premium";
  } else {
    valuationRegime = "OVERVALUED";
    valuationLabel = "Overvalued (Mahal)";
  }

  let style: QuantEquityStyle;
  let styleLabel: string;

  if (piotroski.totalScore <= 3 || (raw.epsTtm <= 0 && growthScore < 55)) {
    style = "VALUE_TRAP_RISK";
    styleLabel = "Speculative / Weak Balance Sheet";
  } else if (valueScore >= 68 && qualityScore >= 65 && raw.fcfYieldPct >= (isUs ? 4 : 6)) {
    style = "DEEP_VALUE_CASHCOW";
    styleLabel = "Deep Value Cash-Cow";
  } else if (qualityScore >= 78 && raw.roePct >= 16) {
    style = "QUALITY_COMPOUNDER";
    styleLabel = "Quality Compounder";
  } else if (growthScore >= 68 && pegRatio > 0 && pegRatio <= 1.65) {
    style = "GARP_GROWTH";
    styleLabel = "GARP (Growth at Reasonable Price)";
  } else if (raw.dividendYieldPct >= (isUs ? 3.0 : 5.0) && piotroski.totalScore >= 6) {
    style = "DIVIDEND_DEFENSIVE";
    styleLabel = "High-Yield Defensive";
  } else {
    style = "TURNAROUND_SPECULATIVE";
    styleLabel = "Cyclical / Turnaround";
  }

  const mosText =
    marginOfSafetyPct >= 0
      ? `diskon Margin of Safety +${marginOfSafetyPct}% di bawah nilai wajar`
      : `premi ${Math.abs(marginOfSafetyPct)}% di atas estimasi nilai wajar`;

  const summary = `Profil ${styleLabel} (Quant Score ${compositeScore}/100, Piotroski ${piotroski.totalScore}/9): diperdagangkan pada P/E ${
    peTtm > 0 ? `${peTtm}x` : "N/A"
  } & PBV ${pbv}x (${mosText}), didukung ROE ${raw.roePct}% dan ROIC ${raw.roicPct}%.`;

  return {
    source: raw.source,
    valuationMethod,
    style,
    styleLabel,
    valuationRegime,
    valuationLabel,
    fairValue,
    marginOfSafetyPct,
    peTtm,
    peForward,
    pbv,
    justifiedPbv,
    pegRatio,
    evToEbitda: raw.evToEbitda,
    fcfYieldPct: raw.fcfYieldPct,
    earningsYieldPct,
    dividendYieldPct: raw.dividendYieldPct,
    payoutRatioPct: raw.payoutRatioPct,
    sectorMedianPe: raw.sectorMedianPe,
    sectorMedianPbv: raw.sectorMedianPbv,
    peVsSectorPct,
    epsTtm: raw.epsTtm,
    bvps: raw.bvps,
    roePct: raw.roePct,
    roaPct: raw.roaPct,
    roicPct: raw.roicPct,
    grossMarginPct: raw.grossMarginPct,
    operatingMarginPct: raw.operatingMarginPct,
    netMarginPct: raw.netMarginPct,
    revenueGrowthYoYPct: raw.revenueGrowthYoYPct,
    epsGrowthYoYPct: raw.epsGrowthYoYPct,
    debtToEquity: raw.debtToEquity,
    netDebtToEbitda: raw.netDebtToEbitda,
    currentRatio: raw.currentRatio,
    interestCoverage: raw.interestCoverage,
    ocfToNetIncome: raw.ocfToNetIncome,
    piotroski,
    altmanZScore: altman.zScore,
    altmanZone: altman.zone,
    factors,
    summary,
  };
}
