import type { StockHistoricalSignalAttribution } from "@/core/types/backtest";
import type { BrokerFlowAnalysis } from "@/core/types/broker";
import type { FundamentalAnalysis } from "@/core/types/fundamental";
import type {
  CurrencyCode,
  InvestmentHorizon,
  MarketRegion,
  StockProfile,
} from "@/core/types/market";
import type {
  DivergenceSignal,
  ElliottWaveAnalysis,
  FvgAnalysis,
  HarmonicAnalysis,
  IndicatorSnapshot,
  MarketPhaseAnalysis,
  RrgEntityLine,
  VpvrAnalysis,
} from "@/core/types/technical";
import type {
  TradeActionStatus,
  TradeSetupType,
  TradingIdeaPlan,
} from "@/core/types/trading-idea";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Kuantisasi harga sesuai aturan fraksi resmi Bursa Efek Indonesia (BEI) atau sen USD ($0.01)
 * agar level Entry, Stop Loss, TP1, dan TP2 100% valid dimasukkan langsung ke mesin order bursa.
 */
export function quantizeOrderBookPrice(
  rawPrice: number,
  region: MarketRegion,
  currency: CurrencyCode,
  direction: "NEAREST" | "FLOOR" | "CEIL" = "NEAREST"
): number {
  if (region === "US" || currency === "USD") {
    const safeUs = Math.max(0.05, rawPrice);
    if (direction === "FLOOR") return Math.floor(safeUs * 100) / 100;
    if (direction === "CEIL") return Math.ceil(safeUs * 100) / 100;
    return Number(safeUs.toFixed(2));
  }

  const safeIdr = Math.max(50, rawPrice);
  const tick =
    safeIdr < 200
      ? 1
      : safeIdr < 500
        ? 2
        : safeIdr < 2000
          ? 5
          : safeIdr < 5000
            ? 10
            : 25;

  if (direction === "FLOOR") return Math.max(50, Math.floor(safeIdr / tick) * tick);
  if (direction === "CEIL") return Math.max(50, Math.ceil(safeIdr / tick) * tick);
  return Math.max(50, Math.round(safeIdr / tick) * tick);
}

export interface GenerateTradingIdeaInput {
  readonly profile: StockProfile;
  readonly horizon: InvestmentHorizon;
  readonly currentPrice: number;
  readonly indicators: IndicatorSnapshot;
  readonly marketPhase: MarketPhaseAnalysis;
  readonly elliottWave: ElliottWaveAnalysis;
  readonly divergences: readonly DivergenceSignal[];
  readonly fvg: FvgAnalysis;
  readonly harmonic: HarmonicAnalysis;
  readonly vpvr?: VpvrAnalysis;
  readonly rrg?: RrgEntityLine | null;
  readonly brokerFlow: BrokerFlowAnalysis;
  readonly fundamentals?: FundamentalAnalysis;
  readonly signalAttribution?: StockHistoricalSignalAttribution;
}

/**
 * Mesin Kuantitatif Penyusun Rencana Eksekusi Trading (Entry Zone, Stop Loss, TP1, TP2, Risk:Reward):
 * Menggabungkan Struktur Harga, Buffer Volatilitas Wilder ATR(14), Likuiditas FVG/VPVR,
 * Harga Modal Institusi (WAC), Valuasi Intrinsik, serta Bukti Win-Rate Historis.
 * Pure Function — Zero External Dependencies.
 */
export function generateTradingIdea(
  input: GenerateTradingIdeaInput
): TradingIdeaPlan {
  const {
    profile,
    horizon,
    currentPrice,
    indicators,
    marketPhase,
    elliottWave,
    divergences,
    fvg,
    harmonic,
    vpvr,
    rrg,
    brokerFlow,
    fundamentals,
    signalAttribution,
  } = input;

  const { region, currency, lotSize } = profile;
  const qPrice = (
    p: number,
    dir: "NEAREST" | "FLOOR" | "CEIL" = "NEAREST"
  ): number => quantizeOrderBookPrice(p, region, currency, dir);

  const latestAtr =
    indicators.atr14.length > 0
      ? indicators.atr14[indicators.atr14.length - 1].value
      : currentPrice * 0.024;
  const atr = Math.max(currentPrice * 0.01, latestAtr);

  const latestEma21 =
    indicators.ema21.length > 0
      ? indicators.ema21[indicators.ema21.length - 1].value
      : currentPrice;
  const latestRsi =
    indicators.rsi14.length > 0
      ? indicators.rsi14[indicators.rsi14.length - 1].value
      : 50;

  const latestStoch =
    indicators.stochRsi.length > 0
      ? indicators.stochRsi[indicators.stochRsi.length - 1]
      : null;
  const prevStoch =
    indicators.stochRsi.length > 1
      ? indicators.stochRsi[indicators.stochRsi.length - 2]
      : latestStoch;

  // Parameter Kuantitatif Chande & Kroll (1994):
  // - Bullish Cycle Cross: %K > %D memantul keluar dari area jenuh jual (<= 30)
  // - Bearish Cycle Exhaustion: %K < %D memutar turun dari jenuh beli ekstrem (>= 82)
  const isStochBullTurn =
    latestStoch !== null &&
    latestStoch.k > latestStoch.d &&
    Math.min(latestStoch.k, prevStoch?.k ?? latestStoch.k) <= 30;
  const isStochOverboughtRoll =
    latestStoch !== null &&
    latestStoch.k < latestStoch.d &&
    Math.max(latestStoch.k, prevStoch?.k ?? latestStoch.k) >= 82;

  const bullDiv =
    divergences.find(
      (d) => d.type === "REGULAR_BULLISH" || d.type === "HIDDEN_BULLISH"
    ) ?? null;
  const bearDiv =
    divergences.find((d) => d.type === "REGULAR_BEARISH") ?? null;
  const bullHarmonic =
    harmonic.primaryPattern?.direction === "BULLISH"
      ? harmonic.primaryPattern
      : null;
  const nearBullFvg =
    fvg.nearestBullish &&
    fvg.nearestBullish.top <= currentPrice * 1.02 &&
    Math.abs(fvg.nearestBullish.distancePercent) <= 5.5
      ? fvg.nearestBullish
      : null;

  const topBuyerCurve = brokerFlow.inventoryCurves[0] ?? null;
  const instWac =
    topBuyerCurve &&
    topBuyerCurve.currentHoldingLot > 0 &&
    topBuyerCurve.estimatedAvgPrice > currentPrice * 0.88 &&
    topBuyerCurve.estimatedAvgPrice <= currentPrice * 1.03
      ? topBuyerCurve.estimatedAvgPrice
      : null;

  // =========================================================================
  // 1. KLASIFIKASI TIPE SETUP & ZONA ENTRY
  // =========================================================================
  const isConstructivePhase =
    marketPhase.phase === "MARKUP" || marketPhase.phase === "ACCUMULATION";
  const isBearishPhase =
    marketPhase.phase === "MARKDOWN" ||
    (marketPhase.phase === "DISTRIBUTION" && brokerFlow.bandarScore < 0);

  let setupType: TradeSetupType;
  let setupLabel: string;
  let rawEntryLow: number;
  let rawEntryHigh: number;

  if (bullHarmonic || (bullDiv && latestRsi <= 46)) {
    setupType = "REVERSAL_CONFLUENCE";
    setupLabel = bullHarmonic
      ? `Harmonic ${bullHarmonic.name} Reversal`
      : "Bullish Divergence Reversal";
    const anchorLow = bullHarmonic
      ? Math.max(currentPrice * 0.965, bullHarmonic.przLow)
      : currentPrice - atr * 0.45;
    rawEntryLow = Math.min(currentPrice, anchorLow);
    rawEntryHigh = currentPrice * 1.004;
  } else if (
    isConstructivePhase &&
    (nearBullFvg !== null ||
      Math.abs(currentPrice - latestEma21) / currentPrice <= 0.025 ||
      instWac !== null)
  ) {
    setupType = "PULLBACK_ACCUMULATION";
    setupLabel = "Buy on Pullback (Demand / Institutional Zone)";
    const demandAnchor = nearBullFvg
      ? nearBullFvg.midpoint
      : instWac !== null
        ? Math.min(currentPrice, instWac)
        : Math.min(currentPrice, latestEma21);
    rawEntryLow = Math.max(currentPrice - atr * 0.85, demandAnchor);
    rawEntryHigh = currentPrice * 1.003;
  } else if (
    marketPhase.phase === "MARKUP" &&
    (rrg?.currentQuadrant === "LEADING" ||
      rrg?.currentQuadrant === "IMPROVING" ||
      brokerFlow.bandarScore >= 12)
  ) {
    setupType = "MOMENTUM_BREAKOUT";
    setupLabel = "Momentum & Institutional Breakout";
    rawEntryLow = currentPrice - atr * 0.35;
    rawEntryHigh = currentPrice + atr * 0.18;
  } else {
    setupType = "WAIT_FOR_TRIGGER";
    setupLabel = "Wait & See (Tunggu Konfirmasi Support)";
    const waitAnchor = Math.min(
      currentPrice * 0.97,
      Math.max(marketPhase.supportLevel, currentPrice - atr * 1.2)
    );
    rawEntryLow = waitAnchor;
    rawEntryHigh = Math.max(waitAnchor * 1.01, currentPrice * 0.99);
  }

  const entryLow = qPrice(Math.min(rawEntryLow, rawEntryHigh), "FLOOR");
  const entryHigh = qPrice(Math.max(rawEntryLow, rawEntryHigh), "CEIL");
  const entryMid = qPrice((entryLow + entryHigh) / 2, "NEAREST");

  // =========================================================================
  // 2. KALKULASI STOP LOSS (STRUKTURAL + BUFFER VOLATILITAS ATR WILDER)
  // =========================================================================
  const minAtrMult =
    horizon === "SHORT_SWING" ? 1.25 : horizon === "LONG_TERM" ? 1.9 : 1.5;
  const maxAtrMult =
    horizon === "SHORT_SWING" ? 2.6 : horizon === "LONG_TERM" ? 4.4 : 3.3;

  const structuralCandidates: Array<{ price: number; reason: string }> = [];

  if (bullHarmonic && bullHarmonic.stopLoss < entryLow) {
    structuralCandidates.push({
      price: bullHarmonic.stopLoss,
      reason: `Batas invalidasi pola Bullish ${bullHarmonic.name}`,
    });
  }
  if (nearBullFvg && nearBullFvg.bottom < entryLow) {
    structuralCandidates.push({
      price: nearBullFvg.bottom - atr * 0.35,
      reason: "Penutupan di bawah dasar Demand FVG + buffer ATR",
    });
  }
  if (
    elliottWave.invalidationLevel !== null &&
    elliottWave.invalidationLevel < entryLow &&
    elliottWave.invalidationLevel > entryMid - atr * maxAtrMult
  ) {
    structuralCandidates.push({
      price: elliottWave.invalidationLevel - atr * 0.25,
      reason: `Batas invalidasi struktur ${elliottWave.currentWave}`,
    });
  }
  if (
    vpvr &&
    vpvr.valPrice < entryLow &&
    vpvr.valPrice > entryMid - atr * maxAtrMult
  ) {
    structuralCandidates.push({
      price: vpvr.valPrice - atr * 0.35,
      reason: "Breakdown di bawah Value Area Low (VPVR 70%) + buffer ATR",
    });
  }
  if (marketPhase.supportLevel < entryLow) {
    structuralCandidates.push({
      price: marketPhase.supportLevel - atr * 0.4,
      reason: "Breakdown di bawah Support Struktur Fase Pasar + buffer 0.4x ATR",
    });
  }

  // Pilih stop struktural yang berada dalam rentang wajar [minAtrMult .. maxAtrMult] dari entryMid
  const minStopFloor = entryMid - atr * maxAtrMult;
  const maxStopCeiling = entryMid - atr * minAtrMult;

  const validStructural = structuralCandidates
    .filter((c) => c.price >= minStopFloor && c.price <= maxStopCeiling)
    .sort((a, b) => b.price - a.price)[0];

  const rawStop = validStructural
    ? validStructural.price
    : clamp(
        structuralCandidates[0]?.price ?? entryMid - atr * ((minAtrMult + maxAtrMult) * 0.48),
        minStopFloor,
        maxStopCeiling
      );

  let stopLoss = qPrice(rawStop, "FLOOR");
  if (stopLoss >= entryLow) {
    stopLoss = qPrice(entryLow * 0.975, "FLOOR");
  }

  const riskPerShare = Math.max(currency === "USD" ? 0.05 : 2, entryMid - stopLoss);
  const invalidationReason =
    validStructural?.reason ??
    `Volatility Stop ${((riskPerShare / atr) || 1.8).toFixed(1)}x Wilder ATR(14) di bawah zona beli`;

  // =========================================================================
  // 3. KALKULASI BERTAHAP TAKE PROFIT 1 (TP1) & TAKE PROFIT 2 (TP2)
  // =========================================================================
  const minTp1 = entryMid + riskPerShare * 1.55;

  const tp1Candidates: Array<{ price: number; reason: string }> = [];
  if (bullHarmonic && bullHarmonic.tp1 >= minTp1) {
    tp1Candidates.push({
      price: bullHarmonic.tp1,
      reason: `Target Fibonacci 0.382 AD pola ${bullHarmonic.name}`,
    });
  }
  if (
    fvg.nearestBearish &&
    fvg.nearestBearish.bottom >= minTp1 &&
    fvg.nearestBearish.bottom <= entryMid + riskPerShare * 3.4
  ) {
    tp1Candidates.push({
      price: fvg.nearestBearish.bottom,
      reason: "Batas bawah celah likuiditas Supply FVG terdekat",
    });
  }
  if (
    vpvr &&
    vpvr.vahPrice >= minTp1 &&
    vpvr.vahPrice <= entryMid + riskPerShare * 3.2
  ) {
    tp1Candidates.push({
      price: vpvr.vahPrice,
      reason: "Batas atas Value Area High (VPVR 70% Resistance)",
    });
  }
  if (
    marketPhase.resistanceLevel >= minTp1 &&
    marketPhase.resistanceLevel <= entryMid + riskPerShare * 3.5
  ) {
    tp1Candidates.push({
      price: marketPhase.resistanceLevel,
      reason: "Uji Resistance Struktur Ayunan Utama",
    });
  }

  tp1Candidates.sort((a, b) => a.price - b.price);
  const chosenTp1 = tp1Candidates[0];
  const defaultR1 =
    horizon === "SHORT_SWING" ? 1.8 : horizon === "LONG_TERM" ? 2.3 : 2.0;

  const tp1 = qPrice(
    chosenTp1 ? chosenTp1.price : entryMid + riskPerShare * defaultR1,
    "CEIL"
  );
  const tp1Reason =
    chosenTp1?.reason ?? `Target Proyeksi ${defaultR1.toFixed(1)}R (Amankan 50% Posisi)`;

  // TP2: Ekstensi Gelombang Elliott / Harmonic TP2 / Fair Value Fundamental
  const minTp2 = Math.max(tp1 * 1.025, entryMid + riskPerShare * 2.6);
  const tp2Candidates: Array<{ price: number; reason: string }> = [];

  for (const ewT of elliottWave.fibonacciTargets) {
    if (ewT.price >= minTp2 && ewT.price <= entryMid * 1.45) {
      tp2Candidates.push({
        price: ewT.price,
        reason: ewT.label,
      });
    }
  }
  if (bullHarmonic && bullHarmonic.tp2 >= minTp2) {
    tp2Candidates.push({
      price: bullHarmonic.tp2,
      reason: `Target Fibonacci 0.618 AD pola ${bullHarmonic.name}`,
    });
  }
  if (
    fundamentals &&
    fundamentals.fairValue >= minTp2 &&
    fundamentals.fairValue <= entryMid * 1.5
  ) {
    tp2Candidates.push({
      price: fundamentals.fairValue,
      reason: "Konvergensi Nilai Wajar Intrinsik Fundamental",
    });
  }

  tp2Candidates.sort((a, b) => a.price - b.price);
  const chosenTp2 = tp2Candidates[0];
  const defaultR2 =
    horizon === "SHORT_SWING" ? 2.9 : horizon === "LONG_TERM" ? 4.0 : 3.3;

  const tp2 = qPrice(
    chosenTp2 ? chosenTp2.price : Math.max(minTp2, entryMid + riskPerShare * defaultR2),
    "CEIL"
  );
  const tp2Reason =
    chosenTp2?.reason ?? `Target Trend Runner ${defaultR2.toFixed(1)}R (Trailing Stop)`;

  // =========================================================================
  // 4. METRIK RISK:REWARD, SIZING 1% RISIKO, & SKOR KELAYAKAN IDE
  // =========================================================================
  const stopLossPct = Number(
    (((stopLoss - entryMid) / entryMid) * 100).toFixed(2)
  );
  const tp1Pct = Number((((tp1 - entryMid) / entryMid) * 100).toFixed(2));
  const tp2Pct = Number((((tp2 - entryMid) / entryMid) * 100).toFixed(2));

  const rrTp1 = Number(((tp1 - entryMid) / riskPerShare).toFixed(2));
  const rrTp2 = Number(((tp2 - entryMid) / riskPerShare).toFixed(2));

  // Aturan Van Tharp 1% Equity Risk: jika risiko SL = 4%, maka porsi maksimal modal = 1% / 4% = 25% portofolio
  const absSlDec = Math.max(0.015, Math.abs(stopLossPct) / 100);
  const suggestedAllocationPct = Number(
    clamp((0.01 / absSlDec) * 100, 4, 25).toFixed(1)
  );

  // Skoring Kelayakan Setup (0 - 100)
  let score = 50;
  if (marketPhase.phase === "MARKUP") score += 13;
  else if (marketPhase.phase === "ACCUMULATION") score += 9;
  else if (marketPhase.phase === "DISTRIBUTION") score -= 12;
  else score -= 18;

  score += clamp(Math.round(brokerFlow.bandarScore * 0.24), -16, 16);

  if (rrg?.currentQuadrant === "LEADING") score += 7;
  else if (rrg?.currentQuadrant === "IMPROVING") score += 6;
  else if (rrg?.currentQuadrant === "LAGGING") score -= 6;

  if (bullDiv) score += 8;
  if (bearDiv) score -= 9;
  if (bullHarmonic) score += 7;
  if (nearBullFvg) score += 5;
  if (isStochBullTurn) score += 6;
  if (isStochOverboughtRoll) score -= 7;
  if (latestRsi >= 74) score -= 8; // Jangan kejar pucuk jenuh beli!

  if (fundamentals) {
    if (
      fundamentals.marginOfSafetyPct >= 10 &&
      fundamentals.piotroski.totalScore >= 6
    ) {
      score += 8;
    } else if (fundamentals.piotroski.totalScore <= 3) {
      score -= 8;
    }
  }

  const activeProven = signalAttribution?.activeProvenSignals[0] ?? null;
  const bestHist =
    activeProven ?? signalAttribution?.bestProvenSignal ?? null;

  if (activeProven && activeProven.winRatePct >= 60) {
    score += 8;
  }

  if (rrTp1 >= 1.8) score += 4;

  const convictionScore = Math.round(clamp(score, 12, 96));

  // Gate Kelayakan: Hanya ACTIONABLE_BUY bila bukan fase turun/distribusi berat, tidak terlalu jenuh beli, dan R:R >= 1.5
  const status: TradeActionStatus =
    !isBearishPhase &&
    setupType !== "WAIT_FOR_TRIGGER" &&
    convictionScore >= 62 &&
    rrTp1 >= 1.5 &&
    latestRsi < 75
      ? "ACTIONABLE_BUY"
      : "WATCHLIST_WAIT";

  const catalysts: string[] = [];
  if (brokerFlow.bandarScore >= 12) {
    const topB = brokerFlow.topBuyers[0]?.broker.code ?? "Inst";
    catalysts.push(`Akumulasi ${topB} (+${brokerFlow.bandarScore})`);
  }
  if (rrg?.currentQuadrant === "LEADING" || rrg?.currentQuadrant === "IMPROVING") {
    catalysts.push(`RRG ${rrg.currentQuadrant}`);
  }
  if (bullDiv) catalysts.push("Bullish Divergence");
  if (bullHarmonic) catalysts.push(`Bullish ${bullHarmonic.name}`);
  if (nearBullFvg) catalysts.push("Demand FVG");
  if (isStochBullTurn && latestStoch) {
    catalysts.push(`StochRSI Cross (${Math.round(latestStoch.k)}/${Math.round(latestStoch.d)})`);
  }
  if (fundamentals && fundamentals.marginOfSafetyPct >= 10) {
    catalysts.push(`Diskon MoS +${fundamentals.marginOfSafetyPct}%`);
  }
  if (fundamentals && fundamentals.piotroski.totalScore >= 7) {
    catalysts.push(`Piotroski ${fundamentals.piotroski.totalScore}/9`);
  }
  if (activeProven) {
    catalysts.push(`Trigger Historis WR ${activeProven.winRatePct}%`);
  }

  const topBuyerCode = brokerFlow.topBuyers[0]?.broker.code ?? "-";
  const thesis =
    status === "ACTIONABLE_BUY"
      ? `${setupLabel} pada fase ${marketPhase.phase.toLowerCase()} dengan rasio Risk:Reward 1 : ${rrTp1} menuju TP1 (${tp1Reason.toLowerCase()}) dan 1 : ${rrTp2} menuju TP2. Disiplin batasi risiko apabila harga ditutup di bawah SL (${invalidationReason.toLowerCase()}).`
      : `Struktur saat ini belum memberikan asimetri Risk:Reward optimal untuk entri agresif. Pantau reaksi harga di area tunggu sebelum melakukan akumulasi, dan gunakan SL sebagai batas proteksi posisi berjalan.`;

  return {
    ticker: profile.ticker,
    name: profile.name,
    region,
    currency,
    sector: profile.sector,
    isSyariah: profile.isSyariah,
    lotSize,
    horizon,
    status,
    setupType,
    setupLabel,
    convictionScore,
    currentPrice,
    entryLow,
    entryHigh,
    entryMid,
    stopLoss,
    stopLossPct,
    invalidationReason,
    tp1,
    tp1Pct,
    tp1Reason,
    tp2,
    tp2Pct,
    tp2Reason,
    rrTp1,
    rrTp2,
    suggestedAllocationPct,
    historicalWinRatePct: bestHist ? bestHist.winRatePct : null,
    historicalSignalLabel: bestHist ? bestHist.label : null,
    bandarScore: brokerFlow.bandarScore,
    topAccumulatorCode: topBuyerCode,
    marginOfSafetyPct: fundamentals ? fundamentals.marginOfSafetyPct : null,
    piotroskiScore: fundamentals ? fundamentals.piotroski.totalScore : null,
    catalysts: catalysts.slice(0, 4),
    thesis,
  };
}
