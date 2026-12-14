import type { Candle } from "@/core/types/market";
import type {
  IndicatorSnapshot,
  MacdPoint,
  StochRsiPoint,
  SwingPivot,
  TimeValuePoint,
} from "@/core/types/technical";

export interface AlignedIndicators {
  readonly snapshot: IndicatorSnapshot;
  readonly sma20Aligned: readonly (number | null)[];
  readonly sma50Aligned: readonly (number | null)[];
  readonly sma150Aligned: readonly (number | null)[];
  readonly sma200Aligned: readonly (number | null)[];
  readonly rsi14Aligned: readonly (number | null)[];
  readonly stochRsiKAligned: readonly (number | null)[];
  readonly stochRsiDAligned: readonly (number | null)[];
  readonly atr14Aligned: readonly (number | null)[];
  readonly macdHistAligned: readonly (number | null)[];
  readonly macdLineAligned: readonly (number | null)[];
}

/**
 * Simple Moving Average (SMA) dengan presisi penuh IEEE-754 (tanpa pembulatan intermediet).
 */
export function computeSMAAligned(
  values: readonly number[],
  period: number
): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return result;

  let windowSum = 0;
  for (let i = 0; i < values.length; i++) {
    windowSum += values[i];
    if (i >= period) {
      windowSum -= values[i - period];
    }
    if (i >= period - 1) {
      result[i] = windowSum / period;
    }
  }
  return result;
}

/**
 * Exponential Moving Average (EMA — Appel 1979) di-seed menggunakan SMA awal,
 * mempertahankan presisi penuh floating-point di sepanjang rekursi agar tidak terjadi drift pada saham harga rendah.
 */
export function computeEMAAligned(
  values: readonly number[],
  period: number
): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return result;

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  let ema = sum / period;
  result[period - 1] = ema;

  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result[i] = ema;
  }
  return result;
}

/**
 * Relative Strength Index (RSI — J. Welles Wilder Jr., 1978):
 * Menggunakan Wilder's Smoothing / RMA (alpha = 1 / N) dengan presisi penuh.
 */
export function computeRSIAligned(
  closes: readonly number[],
  period = 14
): (number | null)[] {
  const result: (number | null)[] = new Array(closes.length).fill(null);
  if (closes.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += -diff;
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  result[period] =
    avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    if (avgLoss === 0) {
      result[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      result[i] = 100 - 100 / (1 + rs);
    }
  }

  return result;
}

/**
 * Average True Range (ATR — J. Welles Wilder Jr., 1978):
 * True Range = max(H - L, |H - C_{t-1}|, |L - C_{t-1}|), dihaluskan dengan Wilder's RMA.
 */
export function computeATRAligned(
  candles: readonly Candle[],
  period = 14
): (number | null)[] {
  const result: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length <= period) return result;

  const trs: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < candles.length; i++) {
    const highLow = candles[i].high - candles[i].low;
    const highPrevClose = Math.abs(candles[i].high - candles[i - 1].close);
    const lowPrevClose = Math.abs(candles[i].low - candles[i - 1].close);
    trs.push(Math.max(highLow, highPrevClose, lowPrevClose));
  }

  let atr = 0;
  for (let i = 0; i < period; i++) {
    atr += trs[i];
  }
  atr /= period;
  result[period - 1] = atr;

  for (let i = period; i < candles.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
    result[i] = atr;
  }
  return result;
}

function toPoints(
  candles: readonly Candle[],
  aligned: readonly (number | null)[],
  decimals = 2
): TimeValuePoint[] {
  const out: TimeValuePoint[] = [];
  for (let i = 0; i < candles.length; i++) {
    const val = aligned[i];
    if (val !== null) {
      out.push({ time: candles[i].time, value: Number(val.toFixed(decimals)) });
    }
  }
  return out;
}

export function computeAllIndicators(candles: readonly Candle[]): AlignedIndicators {
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);

  const sma20Aligned = computeSMAAligned(closes, 20);
  const sma50Aligned = computeSMAAligned(closes, 50);
  const sma150Aligned = computeSMAAligned(closes, 150);
  const sma200Aligned = computeSMAAligned(closes, 200);
  const ema21Aligned = computeEMAAligned(closes, 21);
  const volumeSma20Aligned = computeSMAAligned(volumes, 20);
  const rsi14Aligned = computeRSIAligned(closes, 14);
  const atr14Aligned = computeATRAligned(candles, 14);

  // RSI Signal Line (SMA-14 dari nilai RSI-14 valid — standar Constance Brown / Cardwell CMT)
  const validRsiValues: number[] = [];
  const validRsiIndices: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    if (rsi14Aligned[i] !== null) {
      validRsiValues.push(rsi14Aligned[i] as number);
      validRsiIndices.push(i);
    }
  }
  const rsiSmaCompact = computeSMAAligned(validRsiValues, 14);
  const rsiSma14Aligned: (number | null)[] = new Array(candles.length).fill(null);
  for (let j = 0; j < validRsiIndices.length; j++) {
    if (rsiSmaCompact[j] !== null) {
      rsiSma14Aligned[validRsiIndices[j]] = rsiSmaCompact[j];
    }
  }

  // Stochastic RSI (Tushar Chande & Stanley Kroll, 1994 — The New Technical Trader):
  // Parameter Standar Institusional (14, 14, 3, 3):
  // 1. Raw StochRSI_t = 100 * (RSI_t - Lowest(RSI, 14)) / (Highest(RSI, 14) - Lowest(RSI, 14))
  //    (Apabila rentang Highest - Lowest == 0, ditetapkan netral = 50.0 untuk mencegah pembagian nol)
  // 2. %K = SMA(Raw StochRSI, 3)
  // 3. %D = SMA(%K, 3)
  const stochLookback = 14;
  const rawStochCompact: number[] = [];
  const rawStochCandleIndices: number[] = [];

  for (let j = stochLookback - 1; j < validRsiValues.length; j++) {
    let minR = validRsiValues[j - stochLookback + 1];
    let maxR = minR;
    for (let w = j - stochLookback + 2; w <= j; w++) {
      const rv = validRsiValues[w];
      if (rv < minR) minR = rv;
      if (rv > maxR) maxR = rv;
    }
    const denom = maxR - minR;
    const rawVal =
      denom <= 1e-9 ? 50.0 : ((validRsiValues[j] - minR) / denom) * 100;
    rawStochCompact.push(rawVal);
    rawStochCandleIndices.push(validRsiIndices[j]);
  }

  const kCompact = computeSMAAligned(rawStochCompact, 3);
  const validKValues: number[] = [];
  const validKCandleIndices: number[] = [];
  const stochRsiKAligned: (number | null)[] = new Array(candles.length).fill(
    null
  );

  for (let j = 0; j < kCompact.length; j++) {
    const kv = kCompact[j];
    if (kv !== null) {
      const cIdx = rawStochCandleIndices[j];
      stochRsiKAligned[cIdx] = kv;
      validKValues.push(kv);
      validKCandleIndices.push(cIdx);
    }
  }

  const dCompact = computeSMAAligned(validKValues, 3);
  const stochRsiDAligned: (number | null)[] = new Array(candles.length).fill(
    null
  );
  const stochRsiPoints: StochRsiPoint[] = [];

  for (let j = 0; j < dCompact.length; j++) {
    const dv = dCompact[j];
    if (dv !== null) {
      const cIdx = validKCandleIndices[j];
      const kv = validKValues[j];
      stochRsiDAligned[cIdx] = dv;
      stochRsiPoints.push({
        time: candles[cIdx].time,
        k: Number(kv.toFixed(2)),
        d: Number(dv.toFixed(2)),
      });
    }
  }

  // MACD Standar Gerald Appel (12, 26, 9) dalam presisi penuh sebelum serialisasi
  const ema12 = computeEMAAligned(closes, 12);
  const ema26 = computeEMAAligned(closes, 26);
  const macdLineAligned: (number | null)[] = new Array(candles.length).fill(null);
  const validMacdValues: number[] = [];
  const validMacdIndices: number[] = [];

  for (let i = 0; i < candles.length; i++) {
    if (ema12[i] !== null && ema26[i] !== null) {
      const m = (ema12[i] as number) - (ema26[i] as number);
      macdLineAligned[i] = m;
      validMacdValues.push(m);
      validMacdIndices.push(i);
    }
  }

  const signalCompact = computeEMAAligned(validMacdValues, 9);
  const macdHistAligned: (number | null)[] = new Array(candles.length).fill(null);
  const macdPoints: MacdPoint[] = [];

  for (let j = 0; j < validMacdIndices.length; j++) {
    const sig = signalCompact[j];
    const m = validMacdValues[j];
    const candleIdx = validMacdIndices[j];
    if (sig !== null) {
      const hist = m - sig;
      macdHistAligned[candleIdx] = hist;
      macdPoints.push({
        time: candles[candleIdx].time,
        macd: Number(m.toFixed(4)),
        signal: Number(sig.toFixed(4)),
        histogram: Number(hist.toFixed(4)),
      });
    }
  }

  return {
    snapshot: {
      sma20: toPoints(candles, sma20Aligned, 2),
      sma50: toPoints(candles, sma50Aligned, 2),
      sma150: toPoints(candles, sma150Aligned, 2),
      sma200: toPoints(candles, sma200Aligned, 2),
      ema21: toPoints(candles, ema21Aligned, 2),
      volumeSma20: toPoints(candles, volumeSma20Aligned, 0),
      rsi14: toPoints(candles, rsi14Aligned, 2),
      rsiSma14: toPoints(candles, rsiSma14Aligned, 2),
      stochRsi: stochRsiPoints,
      atr14: toPoints(candles, atr14Aligned, 2),
      macd: macdPoints,
    },
    sma20Aligned,
    sma50Aligned,
    sma150Aligned,
    sma200Aligned,
    rsi14Aligned,
    stochRsiKAligned,
    stochRsiDAligned,
    atr14Aligned,
    macdHistAligned,
    macdLineAligned,
  };
}

/**
 * Mendeteksi titik Swing High & Swing Low fraktal menggunakan window [leftBars, rightBars].
 */
export function detectSwingPivots(
  candles: readonly Candle[],
  leftBars = 4,
  rightBars = 3
): SwingPivot[] {
  const pivots: SwingPivot[] = [];
  if (candles.length < leftBars + rightBars + 1) return pivots;

  for (let i = leftBars; i < candles.length - rightBars; i++) {
    let isHigh = true;
    let isLow = true;
    const currHigh = candles[i].high;
    const currLow = candles[i].low;

    for (let j = i - leftBars; j <= i + rightBars; j++) {
      if (j === i) continue;
      if (candles[j].high > currHigh) isHigh = false;
      if (candles[j].low < currLow) isLow = false;
    }

    if (isHigh) {
      pivots.push({
        index: i,
        time: candles[i].time,
        price: currHigh,
        kind: "HIGH",
      });
    }
    if (isLow) {
      pivots.push({
        index: i,
        time: candles[i].time,
        price: currLow,
        kind: "LOW",
      });
    }
  }

  return pivots;
}
