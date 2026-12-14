import type {
  HistoricalSignalSample,
  SignalBacktestStat,
  SignalBehaviorArchetype,
  SignalFactorId,
  StockHistoricalSignalAttribution,
} from "@/core/types/backtest";
import type { BrokerMetadata, DailyBrokerActivity } from "@/core/types/broker";
import type { Candle, InvestmentHorizon } from "@/core/types/market";
import {
  computeEMAAligned,
  computeSMAAligned,
  type AlignedIndicators,
} from "../indicators";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

interface CausalBullFvg {
  readonly createdIdx: number;
  readonly bottom: number;
  readonly top: number;
  mitigated: boolean;
}

interface SignalDefinition {
  readonly id: SignalFactorId;
  readonly label: string;
  readonly category: SignalBacktestStat["category"];
  readonly ruleSummary: string;
  readonly testAtBar: (t: number) => boolean;
}

function resolveForwardBars(
  horizon: InvestmentHorizon,
  totalCandles: number
): number {
  const desired =
    horizon === "SHORT_SWING" ? 7 : horizon === "LONG_TERM" ? 24 : 14;
  // Pastikan tetap menyisakan ruang observasi historis minimal 35 bar
  return Math.max(4, Math.min(desired, Math.floor(totalCandles * 0.22)));
}

/**
 * Mesin Event-Study & Signal Attribution Per Saham (Zero Look-Ahead Bias):
 * Menguji 8 pemicu kuantitatif (Teknikal, Mikrostruktur & Aliran Institusi) secara kausal bar-demi-bar
 * pada data historis aktual saham terkait, membandingkannya terhadap tolok ukur acak (Unconditional Baseline),
 * dan menerapkan Empirical Bayes Shrinkage agar sampel kecil tidak menipu peringkat.
 */
export function backtestHistoricalSignals(params: {
  readonly ticker: string;
  readonly candles: readonly Candle[];
  readonly aligned: AlignedIndicators;
  readonly horizon?: InvestmentHorizon;
  readonly brokerActivities?: readonly DailyBrokerActivity[];
  readonly brokers?: readonly BrokerMetadata[];
  readonly lotSize?: number;
}): StockHistoricalSignalAttribution {
  const {
    ticker,
    candles,
    aligned,
    horizon = "MEDIUM_SWING",
    brokerActivities = [],
    brokers = [],
    lotSize = 100,
  } = params;

  const n = candles.length;
  const H = resolveForwardBars(horizon, n);
  const warmup = Math.min(22, Math.max(14, Math.floor(n * 0.18)));

  if (n < warmup + H + 8) {
    return {
      forwardHoldingBars: H,
      evaluatedBarsCount: 0,
      baselineWinRatePct: 50,
      baselineAvgReturnPct: 0,
      dominantArchetype: "BALANCED_HYBRID",
      archetypeLabel: "Data Historis Terbatas",
      rankedSignals: [],
      bestProvenSignal: null,
      activeProvenSignals: [],
      executiveSummary:
        "Rentang candle belum mencukupi untuk menjalankan uji statistik historis per indikator.",
    };
  }

  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);
  const ema21 = computeEMAAligned(closes, 21);
  const volSma20 = computeSMAAligned(volumes, 20);
  const {
    sma20Aligned,
    sma50Aligned,
    rsi14Aligned,
    stochRsiKAligned,
    stochRsiDAligned,
    atr14Aligned,
    macdHistAligned,
  } = aligned;

  // =========================================================================
  // 1. TOLOK UKUR ACAK (UNCONDITIONAL BASELINE) PADA SAHAM INI
  // =========================================================================
  const lastEvalIdx = n - 1 - H;
  let baseWins = 0;
  let baseRetSum = 0;
  let baseCount = 0;

  for (let t = warmup; t <= lastEvalIdx; t++) {
    const entry = candles[t].close;
    const exit = candles[t + H].close;
    if (entry <= 0) continue;
    const ret = ((exit - entry) / entry) * 100;
    if (ret > 0) baseWins++;
    baseRetSum += ret;
    baseCount++;
  }

  const baselineWinRatePct =
    baseCount > 0 ? Number(((baseWins / baseCount) * 100).toFixed(1)) : 50;
  const baselineAvgReturnPct =
    baseCount > 0 ? Number((baseRetSum / baseCount).toFixed(2)) : 0;

  // =========================================================================
  // 2. PRE-KOMPUTASI SERI KAUSAL (BROKER FLOW, FREQUENCY, & FVG POOL)
  // =========================================================================
  const brokerCatMap = new Map(brokers.map((b) => [b.code, b.category]));
  const dailyInstRatioByDate = new Map<string, number>();

  if (brokerActivities.length > 0) {
    const byDate = new Map<
      string,
      { smartNet: number; totalTurnoverLot: number }
    >();
    for (const act of brokerActivities) {
      const cat = brokerCatMap.get(act.brokerCode) ?? "LOCAL_INSTITUTION";
      const net = act.buyLot - act.sellLot;
      const cur = byDate.get(act.date) ?? { smartNet: 0, totalTurnoverLot: 0 };
      if (cat === "FOREIGN_INSTITUTION" || cat === "LOCAL_INSTITUTION") {
        cur.smartNet += net;
      } else {
        cur.smartNet -= net * 0.5;
      }
      cur.totalTurnoverLot += act.buyLot + act.sellLot;
      byDate.set(act.date, cur);
    }

    for (const [dt, agg] of byDate.entries()) {
      const denom = Math.max(1, agg.totalTurnoverLot * 0.5);
      dailyInstRatioByDate.set(dt, agg.smartNet / denom);
    }
  }

  // Rasio akumulasi institusi 3-bar kausal
  const causalInstScore: number[] = new Array(n).fill(0);
  for (let t = 0; t < n; t++) {
    let sum = 0;
    let cnt = 0;
    for (let k = Math.max(0, t - 2); k <= t; k++) {
      const dayKey = candles[k].time.slice(0, 10);
      const r = dailyInstRatioByDate.get(dayKey);
      if (r !== undefined) {
        sum += r;
        cnt++;
      }
    }
    causalInstScore[t] = cnt > 0 ? sum / cnt : 0;
  }

  // Deteksi kausal bar-demi-bar untuk Bullish FVG Retest (0% bocoran masa depan!)
  const causalFvgRetestFlags: boolean[] = new Array(n).fill(false);
  const activeBullFvgs: CausalBullFvg[] = [];

  for (let t = 2; t < n; t++) {
    const c = candles[t];

    // 1. Cek apakah bar t memantul dari Bullish FVG aktif yang sudah terbentuk pada k <= t - 1
    for (const fvg of activeBullFvgs) {
      if (fvg.mitigated || fvg.createdIdx >= t) continue;
      if (c.low <= fvg.top && c.close > fvg.bottom && c.close > c.open) {
        causalFvgRetestFlags[t] = true;
      }
      // Jika ditembus penuh ke bawah pada penutupan bar t, tandai termitigasi untuk bar berikutnya (t + 1)
      if (c.close < fvg.bottom) {
        fvg.mitigated = true;
      }
    }

    // 2. Di penutupan bar t, cek apakah kombinasi [t-2, t-1, t] baru saja mencetak Bullish FVG baru
    const c0 = candles[t - 2];
    const c1 = candles[t - 1];
    const body1 = Math.abs(c1.close - c1.open);
    const range1 = Math.max(1e-8, c1.high - c1.low);
    if (c.low > c0.high && c1.close > c1.open && body1 / range1 >= 0.45) {
      activeBullFvgs.push({
        createdIdx: t,
        bottom: c0.high,
        top: c.low,
        mitigated: false,
      });
    }
  }

  // Seri kausal Frequency & Lot/Tx
  const lotDiv = Math.max(1, lotSize);
  const freqArr = candles.map((c) => Math.max(1, c.frequency ?? 500));
  const lotPerTxArr = candles.map(
    (c, i) => c.volume / lotDiv / freqArr[i]
  );
  const freqMa15 = computeSMAAligned(freqArr, 15);
  const lotTxMa15 = computeSMAAligned(lotPerTxArr, 15);
  const atrMa5 = computeSMAAligned(
    atr14Aligned.map((v) => v ?? 0),
    5
  );
  const atrMa20 = computeSMAAligned(
    atr14Aligned.map((v) => v ?? 0),
    20
  );

  // =========================================================================
  // 3. DEFINISI 8 SINYAL KUANTITATIF KAUSAL
  // =========================================================================
  const definitions: readonly SignalDefinition[] = [
    {
      id: "INSTITUTIONAL_ACCUM_FLOW",
      label: "Akumulasi Broker / Institusi",
      category: "ORDER_FLOW",
      ruleSummary:
        "Dominasi beli bersih broker institusi/asing 3-bar berturut disertai harga bertahan positif.",
      testAtBar: (t) =>
        t >= 2 &&
        causalInstScore[t] >= 0.14 &&
        candles[t].close >= candles[t - 1].close,
    },
    {
      id: "VOLUME_BREAKOUT_MA20",
      label: "Breakout Ekspansi Volume (>1.3x MA20)",
      category: "TREND_BREAKOUT",
      ruleSummary:
        "Candle hijau ditutup di atas SMA-20 dengan lonjakan volume ≥ 1.30x MA Volume (20).",
      testAtBar: (t) => {
        const s20 = sma20Aligned[t];
        const v20 = volSma20[t];
        if (s20 === null || v20 === null || t < 1) return false;
        const c = candles[t];
        return (
          c.close > c.open &&
          c.close > candles[t - 1].close &&
          c.close > s20 &&
          c.volume >= v20 * 1.3
        );
      },
    },
    {
      id: "MA_TREND_PULLBACK",
      label: "Pullback Uptrend ke EMA-21 / SMA-20",
      category: "MEAN_REVERSION",
      ruleSummary:
        "Struktur SMA-20 > SMA-50 (uptrend), harga menguji support dinamis EMA-21 lalu ditutup memantul hijau.",
      testAtBar: (t) => {
        const s20 = sma20Aligned[t];
        const s50 = sma50Aligned[t];
        const e21 = ema21[t];
        if (s20 === null || s50 === null || e21 === null) return false;
        const c = candles[t];
        return (
          s20 > s50 &&
          c.low <= e21 * 1.015 &&
          c.close >= e21 &&
          c.close > c.open
        );
      },
    },
    {
      id: "RSI_OVERSOLD_TURN",
      label: "Reversal Jenuh Jual RSI (≤ 40 Hook-Up)",
      category: "MEAN_REVERSION",
      ruleSummary:
        "RSI(14) menyentuh zona tertekan (≤ 40) kemudian memutar naik minimal +1.8 poin disertai candle positif.",
      testAtBar: (t) => {
        if (t < 2) return false;
        const rCurr = rsi14Aligned[t];
        const rPrev = rsi14Aligned[t - 1];
        const rPrev2 = rsi14Aligned[t - 2];
        if (rCurr === null || rPrev === null) return false;
        const recentMin =
          rPrev2 !== null ? Math.min(rPrev, rPrev2) : rPrev;
        return (
          recentMin <= 40 &&
          rCurr >= rPrev + 1.8 &&
          rCurr <= 52 &&
          candles[t].close >= candles[t].open
        );
      },
    },
    {
      id: "STOCH_RSI_BULL_CROSS",
      label: "StochRSI Bullish Cross (Zona ≤ 25)",
      category: "MOMENTUM",
      ruleSummary:
        "Garis cepat StochRSI %K memotong ke atas garis sinyal %D dari area jenuh jual Chande-Kroll (≤ 25) disertai candle hijau.",
      testAtBar: (t) => {
        if (t < 1) return false;
        const kCurr = stochRsiKAligned[t];
        const dCurr = stochRsiDAligned[t];
        const kPrev = stochRsiKAligned[t - 1];
        const dPrev = stochRsiDAligned[t - 1];
        if (kCurr === null || dCurr === null || kPrev === null || dPrev === null) {
          return false;
        }
        return (
          kPrev <= dPrev + 0.5 &&
          kCurr > dCurr &&
          Math.min(kPrev, kCurr) <= 25 &&
          kCurr <= 45 &&
          candles[t].close >= candles[t].open
        );
      },
    },
    {
      id: "MACD_BULLISH_CROSS",
      label: "Golden Cross Momentum MACD",
      category: "MOMENTUM",
      ruleSummary:
        "Histogram MACD berbalik dari zona negatif menjadi positif (garis MACD memotong ke atas Signal).",
      testAtBar: (t) => {
        if (t < 1) return false;
        const hCurr = macdHistAligned[t];
        const hPrev = macdHistAligned[t - 1];
        if (hCurr === null || hPrev === null) return false;
        return (
          hPrev <= 0 &&
          hCurr > 0 &&
          candles[t].close >= candles[t - 1].close
        );
      },
    },
    {
      id: "BULLISH_FVG_RETEST",
      label: "Pantulan Zona Demand Bullish FVG",
      category: "MEAN_REVERSION",
      ruleSummary:
        "Harga menjemput likuiditas di dalam celah Bullish Fair Value Gap yang belum termitigasi lalu memantul.",
      testAtBar: (t) => causalFvgRetestFlags[t] === true,
    },
    {
      id: "FREQUENCY_SMART_SPIKE",
      label: "Anomali Frekuensi / Institutional Block",
      category: "ORDER_FLOW",
      ruleSummary:
        "Lonjakan frekuensi transaksi (≥ 1.35x MA) atau pembesaran ukuran order rata-rata per match (≥ 1.28x).",
      testAtBar: (t) => {
        const fMa = freqMa15[t];
        const lMa = lotTxMa15[t];
        if (fMa === null || lMa === null || fMa <= 0 || lMa <= 0) return false;
        const c = candles[t];
        const fRatio = freqArr[t] / fMa;
        const lRatio = lotPerTxArr[t] / lMa;
        return (
          c.close > c.open &&
          ((fRatio >= 1.35 && lRatio >= 0.95) || lRatio >= 1.28)
        );
      },
    },
    {
      id: "VOLATILITY_SQUEEZE_BREAKOUT",
      label: "Breakout Kompresi Volatilitas (ATR Squeeze)",
      category: "TREND_BREAKOUT",
      ruleSummary:
        "Volatilitas ATR menyempit di bawah rata-rata 20-bar diikuti penembusan harga tertinggi 5-bar.",
      testAtBar: (t) => {
        if (t < 6) return false;
        const a5 = atrMa5[t - 1];
        const a20 = atrMa20[t - 1];
        if (a5 === null || a20 === null || a20 <= 0) return false;
        let maxPrevHigh = candles[t - 5].high;
        for (let k = t - 4; k <= t - 1; k++) {
          if (candles[k].high > maxPrevHigh) maxPrevHigh = candles[k].high;
        }
        return (
          a5 <= a20 * 0.93 &&
          candles[t].close > maxPrevHigh &&
          candles[t].close > candles[t].open
        );
      },
    },
  ];

  // =========================================================================
  // 4. EKSEKUSI EVENT-STUDY NON-OVERLAPPING & CEK STATUS AKTIF SAAT INI
  // =========================================================================
  const cooldownBars = Math.max(3, Math.floor(H * 0.5));
  const stats: SignalBacktestStat[] = [];

  for (const def of definitions) {
    const samples: HistoricalSignalSample[] = [];
    let nextAllowedBar = warmup;
    let lastTrigTime: string | null = null;

    for (let t = warmup; t <= lastEvalIdx; t++) {
      if (t < nextAllowedBar) continue;
      if (!def.testAtBar(t)) continue;

      const entry = candles[t].close;
      if (entry <= 0) continue;

      const exit = candles[t + H].close;
      let maxHi = candles[t + 1].high;
      let minLo = candles[t + 1].low;
      for (let k = t + 1; k <= t + H; k++) {
        if (candles[k].high > maxHi) maxHi = candles[k].high;
        if (candles[k].low < minLo) minLo = candles[k].low;
      }

      const fwdRet = Number((((exit - entry) / entry) * 100).toFixed(2));
      const mfe = Number((((maxHi - entry) / entry) * 100).toFixed(2));
      const mae = Number((((minLo - entry) / entry) * 100).toFixed(2));

      samples.push({
        triggerTime: candles[t].time,
        entryPrice: entry,
        exitTime: candles[t + H].time,
        exitPrice: exit,
        forwardReturnPct: fwdRet,
        maxUpsideMfePct: Math.max(0, mfe),
        maxDrawdownMaePct: Math.min(0, mae),
      });

      lastTrigTime = candles[t].time;
      nextAllowedBar = t + cooldownBars;
    }

    // Evaluasi apakah sinyal ini sedang aktif/menyala pada 3 candle terakhir di ujung kanan chart!
    let isActiveNow = false;
    for (let t = Math.max(warmup, n - 3); t <= n - 1; t++) {
      if (def.testAtBar(t)) {
        isActiveNow = true;
        lastTrigTime = candles[t].time;
      }
    }

    const sampleCount = samples.length;
    const winCount = samples.filter((s) => s.forwardReturnPct > 0).length;
    const winRatePct =
      sampleCount > 0
        ? Number(((winCount / sampleCount) * 100).toFixed(1))
        : 0;
    const winRateLiftPct =
      sampleCount > 0
        ? Number((winRatePct - baselineWinRatePct).toFixed(1))
        : 0;

    let sumRet = 0;
    let sumMfe = 0;
    let sumMae = 0;
    let grossGain = 0;
    let grossLoss = 0;

    for (const s of samples) {
      sumRet += s.forwardReturnPct;
      sumMfe += s.maxUpsideMfePct;
      sumMae += s.maxDrawdownMaePct;
      if (s.forwardReturnPct > 0) grossGain += s.forwardReturnPct;
      else grossLoss += Math.abs(s.forwardReturnPct);
    }

    const avgReturnPct =
      sampleCount > 0 ? Number((sumRet / sampleCount).toFixed(2)) : 0;
    const alphaVsBaselinePct =
      sampleCount > 0
        ? Number((avgReturnPct - baselineAvgReturnPct).toFixed(2))
        : 0;
    const avgMfePct =
      sampleCount > 0 ? Number((sumMfe / sampleCount).toFixed(2)) : 0;
    const avgMaePct =
      sampleCount > 0 ? Number((sumMae / sampleCount).toFixed(2)) : 0;
    const profitFactor =
      sampleCount === 0
        ? 0
        : grossLoss === 0
          ? grossGain > 0
            ? 9.9
            : 1.0
          : Number(Math.min(9.9, grossGain / grossLoss).toFixed(2));

    // Empirical Bayes Shrinkage (k = 3 pseudo-trials pada prior baseline saham terkait)
    const kPrior = 3;
    const shrunkWinPct =
      ((winCount + kPrior * (baselineWinRatePct / 100)) /
        (sampleCount + kPrior)) *
      100;
    const shrunkRet =
      (sumRet + kPrior * baselineAvgReturnPct) / (sampleCount + kPrior);
    const shrunkAlpha = shrunkRet - baselineAvgReturnPct;

    let rawEdge =
      shrunkWinPct * 0.62 +
      clamp(shrunkAlpha * 4.2, -18, 26) +
      clamp((profitFactor - 1.0) * 6.5, -10, 16);

    let reliability: SignalBacktestStat["reliability"];
    if (sampleCount >= 4 && winRatePct >= 58 && avgReturnPct > 0) {
      reliability = "PROVEN";
      rawEdge += 5;
    } else if (sampleCount >= 3) {
      reliability = "MODERATE";
    } else {
      reliability = "LIMITED_SAMPLE";
      rawEdge -= 16; // Penalti statistik agar sinyal 1-2 sampel tidak mengalahkan sinyal yang teruji berulang kali
    }

    const edgeScore = sampleCount === 0 ? 0 : Math.round(clamp(rawEdge, 8, 98));

    stats.push({
      id: def.id,
      label: def.label,
      category: def.category,
      ruleSummary: def.ruleSummary,
      sampleCount,
      winCount,
      winRatePct,
      winRateLiftPct,
      avgReturnPct,
      alphaVsBaselinePct,
      avgMfePct,
      avgMaePct,
      profitFactor,
      edgeScore,
      reliability,
      isActiveNow,
      lastTriggeredTime: lastTrigTime,
      recentSamples: samples.slice(-4).reverse(),
    });
  }

  // Urutkan dari keunggulan statistik (Edge Score) tertinggi
  const rankedSignals = stats
    .filter((s) => s.sampleCount > 0)
    .sort((a, b) => b.edgeScore - a.edgeScore || b.winRatePct - a.winRatePct);

  const bestProvenSignal =
    rankedSignals.find((s) => s.sampleCount >= 3) ?? rankedSignals[0] ?? null;

  const activeProvenSignals = rankedSignals.filter(
    (s) =>
      s.isActiveNow &&
      s.sampleCount >= 2 &&
      s.winRatePct >= 55 &&
      s.avgReturnPct > 0
  );

  // =========================================================================
  // 5. IDENTIFIKASI KEPRIBADIAN / KARAKTERISTIK PERGERAKAN SAHAM
  // =========================================================================
  const top3 = rankedSignals.slice(0, 3);
  const scoreByCat = {
    ORDER_FLOW: 0,
    TREND_BREAKOUT: 0,
    MEAN_REVERSION: 0,
    MOMENTUM: 0,
  };
  for (const item of top3) {
    scoreByCat[item.category] += item.edgeScore;
  }

  let dominantArchetype: SignalBehaviorArchetype = "BALANCED_HYBRID";
  let archetypeLabel = "Hybrid Multi-Factor";

  const flowStrength = scoreByCat.ORDER_FLOW;
  const breakoutStrength = scoreByCat.TREND_BREAKOUT + scoreByCat.MOMENTUM * 0.7;
  const dipStrength = scoreByCat.MEAN_REVERSION;

  if (flowStrength >= breakoutStrength && flowStrength >= dipStrength && flowStrength > 0) {
    dominantArchetype = "ORDER_FLOW_DRIVEN";
    archetypeLabel = "Order-Flow & Institutional Driven";
  } else if (dipStrength >= breakoutStrength && dipStrength > 0) {
    dominantArchetype = "DIP_MEAN_REVERSION";
    archetypeLabel = "Buy-on-Dip / Mean Reversion";
  } else if (breakoutStrength > 0) {
    dominantArchetype = "TREND_MOMENTUM_RUNNER";
    archetypeLabel = "Momentum & Volume Breakout";
  }

  let executiveSummary: string;
  if (bestProvenSignal) {
    const second = rankedSignals[1];
    const activeNote =
      activeProvenSignals.length > 0
        ? ` Saat ini pemicu teruji (${activeProvenSignals
            .map((a) => a.label)
            .slice(0, 2)
            .join(" & ")}) SEDANG AKTIF pada candle terbaru.`
        : ` Saat ini belum ada pemicu teratas yang menyala; tunggu kemunculan sinyal tersebut untuk probabilitas optimal.`;

    executiveSummary = `Berdasarkan uji historis kausal ${baseCount} bar pada ${ticker} (proyeksi ${H} candle ke depan, acuan acak ${baselineWinRatePct}%), kenaikan harga paling konsisten didorong oleh ${bestProvenSignal.label} (Win Rate ${bestProvenSignal.winRatePct}% dari ${bestProvenSignal.sampleCount}x kejadian, rata-rata return ${
      bestProvenSignal.avgReturnPct > 0 ? "+" : ""
    }${bestProvenSignal.avgReturnPct}%, Profit Factor ${bestProvenSignal.profitFactor}x)${
      second && second.sampleCount >= 3
        ? ` serta ${second.label} (Win Rate ${second.winRatePct}%)`
        : ""
    }.${activeNote}`;
  } else {
    executiveSummary = `Belum ditemukan pemicu tunggal dengan frekuensi sampel memadai pada rentang ${ticker} saat ini.`;
  }

  return {
    forwardHoldingBars: H,
    evaluatedBarsCount: baseCount,
    baselineWinRatePct,
    baselineAvgReturnPct,
    dominantArchetype,
    archetypeLabel,
    rankedSignals,
    bestProvenSignal,
    activeProvenSignals,
    executiveSummary,
  };
}
