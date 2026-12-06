import type { Candle } from "@/core/types/market";
import type { DivergenceSignal, SwingPivot } from "@/core/types/technical";
import {
  computeATRAligned,
  computeSMAAligned,
  detectSwingPivots,
} from "../indicators";

interface DualPivotPoint {
  readonly pivot: SwingPivot;
  readonly oscIndex: number;
  readonly oscValue: number;
  readonly closeExtreme: number;
}

/**
 * Mencari titik ekstremum lokal ko-temporal pada Oscillator di sekitar [p.index - 2, p.index + 1]
 * serta memvalidasi bahwa Oscillator benar-benar mengalami pembalikan arah lokal (Wilder Failure Swing Turn),
 * bukan sekadar titik miring di tengah garis lurus.
 */
function extractDualExtrema(
  candles: readonly Candle[],
  pivots: readonly SwingPivot[],
  oscAligned: readonly (number | null)[],
  kind: "HIGH" | "LOW"
): DualPivotPoint[] {
  const n = candles.length;
  const out: DualPivotPoint[] = [];

  for (const p of pivots) {
    if (p.kind !== kind) continue;

    const from = Math.max(1, p.index - 2);
    const to = Math.min(n - 2, p.index + 1);
    if (to < from) continue;

    let bestIdx = -1;
    let bestVal: number | null = null;

    for (let k = from; k <= to; k++) {
      const v = oscAligned[k];
      if (v === null || v === undefined) continue;
      if (
        bestVal === null ||
        (kind === "LOW" && v <= bestVal) ||
        (kind === "HIGH" && v >= bestVal)
      ) {
        bestVal = v;
        bestIdx = k;
      }
    }

    if (bestVal === null || bestIdx < 1 || bestIdx >= n - 1) continue;

    // Pastikan Oscillator benar-benar berbelok lokal (bukan garis datar / lereng monoton)
    const prev1 = oscAligned[bestIdx - 1];
    const prev2 = bestIdx >= 2 ? oscAligned[bestIdx - 2] : prev1;
    const next1 = oscAligned[bestIdx + 1];
    const next2 = bestIdx + 2 < n ? oscAligned[bestIdx + 2] : next1;

    if (kind === "LOW") {
      const wasHigherBefore =
        (prev1 !== null && prev1 > bestVal) ||
        (prev2 !== null && prev2 > bestVal);
      const turnedUpAfter =
        (next1 !== null && next1 > bestVal) ||
        (next2 !== null && next2 > bestVal);
      if (!wasHigherBefore || !turnedUpAfter) continue;
    } else {
      const wasLowerBefore =
        (prev1 !== null && prev1 < bestVal) ||
        (prev2 !== null && prev2 < bestVal);
      const turnedDownAfter =
        (next1 !== null && next1 < bestVal) ||
        (next2 !== null && next2 < bestVal);
      if (!wasLowerBefore || !turnedDownAfter) continue;
    }

    // Ekstremum harga penutupan (Close) di sekitar pivot (Constance Brown CMT: RSI & MACD berbasis Close)
    const cFrom = Math.max(0, p.index - 1);
    const cTo = Math.min(n - 1, p.index + 1);
    let closeExt = candles[p.index].close;
    for (let k = cFrom; k <= cTo; k++) {
      if (kind === "LOW") closeExt = Math.min(closeExt, candles[k].close);
      else closeExt = Math.max(closeExt, candles[k].close);
    }

    out.push({
      pivot: p,
      oscIndex: bestIdx,
      oscValue: bestVal,
      closeExtreme: closeExt,
    });
  }

  return out;
}

/**
 * Validasi Geometri "Non-Crossing Ray / Line-of-Sight" Bawah (untuk Bullish Divergence):
 * Garis penghubung antara lembah 1 dan lembah 2 TIDAK BOLEH ditembus ke bawah oleh
 * harga penutupan/lembah candle tengah maupun nilai oscillator tengah.
 */
function hasCleanLowerLineOfSight(params: {
  readonly candles: readonly Candle[];
  readonly oscAligned: readonly (number | null)[];
  readonly prev: DualPivotPoint;
  readonly curr: DualPivotPoint;
  readonly priceTolerance: number;
  readonly oscTolerance: number;
}): { readonly valid: boolean; readonly swingBounce: number } {
  const { candles, oscAligned, prev, curr, priceTolerance, oscTolerance } =
    params;
  const i1 = prev.pivot.index;
  const i2 = curr.pivot.index;
  const spanP = i2 - i1;
  if (spanP < 2) return { valid: false, swingBounce: 0 };

  for (let k = i1 + 1; k < i2; k++) {
    const frac = (k - i1) / spanP;
    const rayPrice =
      prev.pivot.price + (curr.pivot.price - prev.pivot.price) * frac;
    // Tidak boleh ada Close yang menembus ke bawah garis ray, atau sumbu yang menusuk dalam
    if (
      candles[k].close < rayPrice - priceTolerance * 0.25 ||
      candles[k].low < rayPrice - priceTolerance
    ) {
      return { valid: false, swingBounce: 0 };
    }
  }

  const o1 = prev.oscIndex;
  const o2 = curr.oscIndex;
  const spanO = o2 - o1;
  if (spanO < 2) return { valid: false, swingBounce: 0 };

  let maxOscBetween = Math.max(prev.oscValue, curr.oscValue);
  for (let k = o1 + 1; k < o2; k++) {
    const val = oscAligned[k];
    if (val === null) continue;
    if (val > maxOscBetween) maxOscBetween = val;

    const frac = (k - o1) / spanO;
    const rayOsc = prev.oscValue + (curr.oscValue - prev.oscValue) * frac;
    if (val < rayOsc - oscTolerance) {
      return { valid: false, swingBounce: 0 };
    }
  }

  const swingBounce = maxOscBetween - Math.max(prev.oscValue, curr.oscValue);
  return { valid: true, swingBounce };
}

/**
 * Validasi Geometri "Non-Crossing Ray / Line-of-Sight" Atas (untuk Bearish Divergence):
 * Garis penghubung antara puncak 1 dan puncak 2 TIDAK BOLEH ditembus ke atas oleh
 * harga penutupan/puncak candle tengah maupun nilai oscillator tengah.
 */
function hasCleanUpperLineOfSight(params: {
  readonly candles: readonly Candle[];
  readonly oscAligned: readonly (number | null)[];
  readonly prev: DualPivotPoint;
  readonly curr: DualPivotPoint;
  readonly priceTolerance: number;
  readonly oscTolerance: number;
}): { readonly valid: boolean; readonly swingPullback: number } {
  const { candles, oscAligned, prev, curr, priceTolerance, oscTolerance } =
    params;
  const i1 = prev.pivot.index;
  const i2 = curr.pivot.index;
  const spanP = i2 - i1;
  if (spanP < 2) return { valid: false, swingPullback: 0 };

  for (let k = i1 + 1; k < i2; k++) {
    const frac = (k - i1) / spanP;
    const rayPrice =
      prev.pivot.price + (curr.pivot.price - prev.pivot.price) * frac;
    if (
      candles[k].close > rayPrice + priceTolerance * 0.25 ||
      candles[k].high > rayPrice + priceTolerance
    ) {
      return { valid: false, swingPullback: 0 };
    }
  }

  const o1 = prev.oscIndex;
  const o2 = curr.oscIndex;
  const spanO = o2 - o1;
  if (spanO < 2) return { valid: false, swingPullback: 0 };

  let minOscBetween = Math.min(prev.oscValue, curr.oscValue);
  for (let k = o1 + 1; k < o2; k++) {
    const val = oscAligned[k];
    if (val === null) continue;
    if (val < minOscBetween) minOscBetween = val;

    const frac = (k - o1) / spanO;
    const rayOsc = prev.oscValue + (curr.oscValue - prev.oscValue) * frac;
    if (val > rayOsc + oscTolerance) {
      return { valid: false, swingPullback: 0 };
    }
  }

  const swingPullback = Math.min(prev.oscValue, curr.oscValue) - minOscBetween;
  return { valid: true, swingPullback };
}

/**
 * Validasi Non-Invalidasi Pasca-Pivot (Lifecycle Aktif):
 * Sinyal divergensi yang sudah gagal/ditembus setelah titik ke-2 (mis. Bullish Div yang
 * kemudian jebol membuat titik terendah baru) wajib digugurkan agar tidak menyesatkan!
 */
function isBullishDivergenceStillIntact(
  candles: readonly Candle[],
  oscAligned: readonly (number | null)[],
  prev: DualPivotPoint,
  curr: DualPivotPoint,
  atrTol: number
): boolean {
  const lastIdx = candles.length - 1;
  // Hanya sinyal aktif dalam 22 bar terakhir dari ujung kanan chart yang relevan
  if (lastIdx - curr.pivot.index > 22) return false;

  const minAllowedOsc = Math.min(prev.oscValue, curr.oscValue);
  for (let k = curr.pivot.index + 1; k <= lastIdx; k++) {
    if (candles[k].close < curr.pivot.price) return false;
    if (candles[k].low < curr.pivot.price - atrTol * 0.2) return false;
    const ov = oscAligned[k];
    if (ov !== null && ov < minAllowedOsc - 0.5) return false;
  }
  return true;
}

function isBearishDivergenceStillIntact(
  candles: readonly Candle[],
  oscAligned: readonly (number | null)[],
  prev: DualPivotPoint,
  curr: DualPivotPoint,
  atrTol: number
): boolean {
  const lastIdx = candles.length - 1;
  if (lastIdx - curr.pivot.index > 22) return false;

  const maxAllowedOsc = Math.max(prev.oscValue, curr.oscValue);
  for (let k = curr.pivot.index + 1; k <= lastIdx; k++) {
    if (candles[k].close > curr.pivot.price) return false;
    if (candles[k].high > curr.pivot.price + atrTol * 0.2) return false;
    const ov = oscAligned[k];
    if (ov !== null && ov > maxAllowedOsc + 0.5) return false;
  }
  return true;
}

/**
 * Mesin Kuantitatif Deteksi Bullish & Bearish Divergence Standar CMT / Literatur Akademik:
 * - J. Welles Wilder Jr. (1978): Failure Swings & Zona Ekstremum Oversold/Overbought
 * - Andrew Cardwell & Constance Brown (CMT Level II/III):
 *   * Close-Confirmed Structural Extrema (mencegah false wick divergence)
 *   * Positive/Negative Reversal (Hidden Divergence) dengan Filter Rezim Tren SMA-50
 * - Alexander Elder (1993) & Gerald Appel (2005): MACD Centerline / Deep Reset Divergence
 * - Non-Crossing Tangent Ray (Line-of-Sight pada Harga DAN Oscillator) + Validasi Pasca-Pivot Aktif
 */
export function detectDivergences(
  candles: readonly Candle[],
  rsi14Aligned: readonly (number | null)[],
  macdLineAligned: readonly (number | null)[],
  macdHistAligned?: readonly (number | null)[],
  atr14Aligned?: readonly (number | null)[],
  sma50Aligned?: readonly (number | null)[]
): DivergenceSignal[] {
  if (candles.length < 30) return [];

  const atrArr = atr14Aligned ?? computeATRAligned(candles, 14);
  const sma50Arr =
    sma50Aligned ?? computeSMAAligned(candles.map((c) => c.close), 50);

  // Kausal konfirmasi 2 bar di kanan pivot (mencegah sinyal prematur sebelum harga berbelok)
  const pivots = detectSwingPivots(candles, 4, 2);
  const signals: DivergenceSignal[] = [];

  const getAtrAt = (idx: number): number => {
    const v = atrArr[idx];
    return v !== null && v > 0 ? v : candles[idx].close * 0.018;
  };

  // =========================================================================
  // 1. RSI (14) BULLISH DIVERGENCES (REGULAR & HIDDEN)
  // =========================================================================
  const rsiLows = extractDualExtrema(candles, pivots, rsi14Aligned, "LOW");

  for (let i = 1; i < rsiLows.length; i++) {
    const curr = rsiLows[i];
    const atr = getAtrAt(curr.pivot.index);

    for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
      const prev = rsiLows[j];
      const barDiff = curr.pivot.index - prev.pivot.index;
      if (barDiff < 6 || barDiff > 55) continue;

      if (
        !isBullishDivergenceStillIntact(
          candles,
          rsi14Aligned,
          prev,
          curr,
          atr
        )
      ) {
        continue;
      }

      const minPriceDisp = Math.max(prev.pivot.price * 0.004, atr * 0.25);

      // A. REGULAR BULLISH DIVERGENCE (Wilder / Brown Exhaustion Reversal):
      // - Harga Lower Low pada Wick DAN Close
      // - Lembah pertama berasal dari area jenuh jual / tertekan (RSI <= 40)
      // - RSI membentuk Higher Low (+2.0 poin) dengan Failure Swing Bounce di tengah >= +4.5 poin
      // - Garis penghubung bebas tembusan (Non-Crossing Ray)
      if (
        curr.pivot.price <= prev.pivot.price - minPriceDisp &&
        curr.closeExtreme < prev.closeExtreme &&
        prev.oscValue <= 40 &&
        curr.oscValue <= 52 &&
        curr.oscValue >= prev.oscValue + 2.0
      ) {
        const los = hasCleanLowerLineOfSight({
          candles,
          oscAligned: rsi14Aligned,
          prev,
          curr,
          priceTolerance: atr * 0.35,
          oscTolerance: 0.8,
        });
        if (!los.valid || los.swingBounce < 4.5) continue;

        const priceDropAtr = (prev.pivot.price - curr.pivot.price) / atr;
        const rsiRise = curr.oscValue - prev.oscValue;
        const oversoldBonus = prev.oscValue <= 30 ? 8 : 0;
        const strength = Math.min(
          97,
          Math.round(58 + rsiRise * 1.9 + priceDropAtr * 3.2 + oversoldBonus)
        );

        signals.push({
          id: `RSI-REG-BULL-${prev.pivot.time}-${curr.pivot.time}`,
          type: "REGULAR_BULLISH",
          indicator: "RSI_14",
          startTime: prev.pivot.time,
          endTime: curr.pivot.time,
          startPrice: prev.pivot.price,
          endPrice: curr.pivot.price,
          startIndicatorValue: Number(prev.oscValue.toFixed(2)),
          endIndicatorValue: Number(curr.oscValue.toFixed(2)),
          strength,
          description: `Regular Bullish Divergence (Wilder Failure Swing): Harga mencetak Lower Low terkonfirmasi Close (${prev.pivot.price} → ${curr.pivot.price}), sedangkan RSI-14 membentuk Higher Low (${prev.oscValue.toFixed(1)} → ${curr.oscValue.toFixed(1)}) tanpa pelanggaran garis pandang.`,
        });
        break;
      }

      // B. HIDDEN BULLISH DIVERGENCE (Cardwell Positive Reversal — Kontinuasi Uptrend):
      // - Wajib berada pada rezim tren naik (Close >= SMA-50 * 0.985)
      // - Harga bertahan membentuk Higher Low signifikan (Wick & Close)
      // - RSI kuras momentum lebih dalam (Lower Low <= -2.5 poin) di zona support bull (28 - 52)
      const sma50Curr = sma50Arr[curr.pivot.index];
      const inBullRegime =
        sma50Curr === null || candles[curr.pivot.index].close >= sma50Curr * 0.985;

      if (
        inBullRegime &&
        curr.pivot.price >= prev.pivot.price + Math.max(prev.pivot.price * 0.008, atr * 0.4) &&
        curr.closeExtreme > prev.closeExtreme &&
        curr.oscValue <= prev.oscValue - 2.5 &&
        curr.oscValue >= 28 &&
        curr.oscValue <= 52
      ) {
        const los = hasCleanLowerLineOfSight({
          candles,
          oscAligned: rsi14Aligned,
          prev,
          curr,
          priceTolerance: atr * 0.35,
          oscTolerance: 0.8,
        });
        if (!los.valid || los.swingBounce < 4.5) continue;

        const rsiFlush = prev.oscValue - curr.oscValue;
        const strength = Math.min(93, Math.round(56 + rsiFlush * 2.0));

        signals.push({
          id: `RSI-HID-BULL-${prev.pivot.time}-${curr.pivot.time}`,
          type: "HIDDEN_BULLISH",
          indicator: "RSI_14",
          startTime: prev.pivot.time,
          endTime: curr.pivot.time,
          startPrice: prev.pivot.price,
          endPrice: curr.pivot.price,
          startIndicatorValue: Number(prev.oscValue.toFixed(2)),
          endIndicatorValue: Number(curr.oscValue.toFixed(2)),
          strength,
          description: `Hidden Bullish Divergence (Cardwell Positive Reversal): Harga menjaga struktur Higher Low (${prev.pivot.price} → ${curr.pivot.price}) di rezim tren naik sementara RSI mereset jenuh (${prev.oscValue.toFixed(1)} → ${curr.oscValue.toFixed(1)}).`,
        });
        break;
      }
    }
  }

  // =========================================================================
  // 2. RSI (14) BEARISH DIVERGENCES (REGULAR & HIDDEN)
  // =========================================================================
  const rsiHighs = extractDualExtrema(candles, pivots, rsi14Aligned, "HIGH");

  for (let i = 1; i < rsiHighs.length; i++) {
    const curr = rsiHighs[i];
    const atr = getAtrAt(curr.pivot.index);

    for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
      const prev = rsiHighs[j];
      const barDiff = curr.pivot.index - prev.pivot.index;
      if (barDiff < 6 || barDiff > 55) continue;

      if (
        !isBearishDivergenceStillIntact(
          candles,
          rsi14Aligned,
          prev,
          curr,
          atr
        )
      ) {
        continue;
      }

      const minPriceDisp = Math.max(prev.pivot.price * 0.004, atr * 0.25);

      // A. REGULAR BEARISH DIVERGENCE (Wilder / Brown Exhaustion Reversal):
      // - Harga Higher High pada Wick DAN Close
      // - Puncak pertama berasal dari area jenuh beli / panas (RSI >= 60)
      // - RSI membentuk Lower High (<= -2.0 poin) dengan Failure Swing Pullback >= 4.5 poin
      if (
        curr.pivot.price >= prev.pivot.price + minPriceDisp &&
        curr.closeExtreme > prev.closeExtreme &&
        prev.oscValue >= 60 &&
        curr.oscValue >= 48 &&
        curr.oscValue <= prev.oscValue - 2.0
      ) {
        const los = hasCleanUpperLineOfSight({
          candles,
          oscAligned: rsi14Aligned,
          prev,
          curr,
          priceTolerance: atr * 0.35,
          oscTolerance: 0.8,
        });
        if (!los.valid || los.swingPullback < 4.5) continue;

        const priceRiseAtr = (curr.pivot.price - prev.pivot.price) / atr;
        const rsiDrop = prev.oscValue - curr.oscValue;
        const obBonus = prev.oscValue >= 70 ? 8 : 0;
        const strength = Math.min(
          97,
          Math.round(58 + rsiDrop * 1.9 + priceRiseAtr * 3.2 + obBonus)
        );

        signals.push({
          id: `RSI-REG-BEAR-${prev.pivot.time}-${curr.pivot.time}`,
          type: "REGULAR_BEARISH",
          indicator: "RSI_14",
          startTime: prev.pivot.time,
          endTime: curr.pivot.time,
          startPrice: prev.pivot.price,
          endPrice: curr.pivot.price,
          startIndicatorValue: Number(prev.oscValue.toFixed(2)),
          endIndicatorValue: Number(curr.oscValue.toFixed(2)),
          strength,
          description: `Regular Bearish Divergence (Wilder Failure Swing): Harga mencetak Higher High terkonfirmasi Close (${prev.pivot.price} → ${curr.pivot.price}), namun momentum RSI-14 melemah ke Lower High (${prev.oscValue.toFixed(1)} → ${curr.oscValue.toFixed(1)}).`,
        });
        break;
      }

      // B. HIDDEN BEARISH DIVERGENCE (Cardwell Negative Reversal — Kontinuasi Downtrend):
      const sma50Curr = sma50Arr[curr.pivot.index];
      const inBearRegime =
        sma50Curr === null || candles[curr.pivot.index].close <= sma50Curr * 1.015;

      if (
        inBearRegime &&
        curr.pivot.price <= prev.pivot.price - Math.max(prev.pivot.price * 0.008, atr * 0.4) &&
        curr.closeExtreme < prev.closeExtreme &&
        curr.oscValue >= prev.oscValue + 2.5 &&
        curr.oscValue >= 48 &&
        curr.oscValue <= 72
      ) {
        const los = hasCleanUpperLineOfSight({
          candles,
          oscAligned: rsi14Aligned,
          prev,
          curr,
          priceTolerance: atr * 0.35,
          oscTolerance: 0.8,
        });
        if (!los.valid || los.swingPullback < 4.5) continue;

        const rsiStretch = curr.oscValue - prev.oscValue;
        const strength = Math.min(92, Math.round(55 + rsiStretch * 2.0));

        signals.push({
          id: `RSI-HID-BEAR-${prev.pivot.time}-${curr.pivot.time}`,
          type: "HIDDEN_BEARISH",
          indicator: "RSI_14",
          startTime: prev.pivot.time,
          endTime: curr.pivot.time,
          startPrice: prev.pivot.price,
          endPrice: curr.pivot.price,
          startIndicatorValue: Number(prev.oscValue.toFixed(2)),
          endIndicatorValue: Number(curr.oscValue.toFixed(2)),
          strength,
          description: `Hidden Bearish Divergence (Cardwell Negative Reversal): Pantulan harga tertahan membentuk Lower High (${prev.pivot.price} → ${curr.pivot.price}) pada tren turun meski RSI menanjak ke ${curr.oscValue.toFixed(1)}.`,
        });
        break;
      }
    }
  }

  // =========================================================================
  // 3. MACD DIVERGENCE (Gerald Appel & Alexander Elder Zero-Line Reset Rule)
  // Menggunakan MACD Histogram bila tersedia (atau MACD Line)
  // =========================================================================
  const macdOsc = macdHistAligned ?? macdLineAligned;
  const macdLows = extractDualExtrema(candles, pivots, macdOsc, "LOW");
  const macdHighs = extractDualExtrema(candles, pivots, macdOsc, "HIGH");

  // 3A. Regular Bullish MACD Divergence
  for (let i = 1; i < macdLows.length; i++) {
    const curr = macdLows[i];
    const atr = getAtrAt(curr.pivot.index);

    for (let j = i - 1; j >= Math.max(0, i - 2); j--) {
      const prev = macdLows[j];
      const barDiff = curr.pivot.index - prev.pivot.index;
      if (barDiff < 7 || barDiff > 55) continue;
      if (!isBullishDivergenceStillIntact(candles, macdOsc, prev, curr, atr)) {
        continue;
      }

      const minPriceDisp = Math.max(prev.pivot.price * 0.004, atr * 0.25);
      const minOscImprove = Math.abs(prev.oscValue) * 0.14;

      if (
        prev.oscValue < 0 &&
        curr.oscValue < Math.abs(prev.oscValue) * 0.15 &&
        curr.pivot.price <= prev.pivot.price - minPriceDisp &&
        curr.closeExtreme < prev.closeExtreme &&
        curr.oscValue >= prev.oscValue + minOscImprove
      ) {
        const los = hasCleanLowerLineOfSight({
          candles,
          oscAligned: macdOsc,
          prev,
          curr,
          priceTolerance: atr * 0.35,
          oscTolerance: Math.abs(prev.oscValue) * 0.06,
        });
        if (!los.valid) continue;

        // Elder Rule: Di antara lembah 1 & 2, MACD wajib sempat memutus tekanan (naik >= 60% menuju 0 atau menyeberang > 0)
        let maxMidMacd = prev.oscValue;
        for (let k = prev.oscIndex + 1; k < curr.oscIndex; k++) {
          const mv = macdOsc[k];
          if (mv !== null && mv > maxMidMacd) maxMidMacd = mv;
        }
        const elderZeroCrossed = maxMidMacd >= 0;
        const retracedEnough = maxMidMacd >= prev.oscValue * 0.4;
        if (!elderZeroCrossed && !retracedEnough) continue;

        const strength = Math.min(
          94,
          Math.round(70 + (elderZeroCrossed ? 12 : 4))
        );

        signals.push({
          id: `MACD-REG-BULL-${prev.pivot.time}-${curr.pivot.time}`,
          type: "REGULAR_BULLISH",
          indicator: "MACD",
          startTime: prev.pivot.time,
          endTime: curr.pivot.time,
          startPrice: prev.pivot.price,
          endPrice: curr.pivot.price,
          startIndicatorValue: Number(prev.oscValue.toFixed(4)),
          endIndicatorValue: Number(curr.oscValue.toFixed(4)),
          strength,
          description: `Regular Bullish MACD Divergence (${elderZeroCrossed ? "Elder Zero-Line Crossover" : "Appel Momentum Reset"}): Harga Lower Low (${prev.pivot.price} → ${curr.pivot.price}), impuls negatif MACD menyusut signifikan.`,
        });
        break;
      }
    }
  }

  // 3B. Regular Bearish MACD Divergence
  for (let i = 1; i < macdHighs.length; i++) {
    const curr = macdHighs[i];
    const atr = getAtrAt(curr.pivot.index);

    for (let j = i - 1; j >= Math.max(0, i - 2); j--) {
      const prev = macdHighs[j];
      const barDiff = curr.pivot.index - prev.pivot.index;
      if (barDiff < 7 || barDiff > 55) continue;
      if (!isBearishDivergenceStillIntact(candles, macdOsc, prev, curr, atr)) {
        continue;
      }

      const minPriceDisp = Math.max(prev.pivot.price * 0.004, atr * 0.25);
      const minOscWeaken = Math.abs(prev.oscValue) * 0.14;

      if (
        prev.oscValue > 0 &&
        curr.oscValue > -Math.abs(prev.oscValue) * 0.15 &&
        curr.pivot.price >= prev.pivot.price + minPriceDisp &&
        curr.closeExtreme > prev.closeExtreme &&
        curr.oscValue <= prev.oscValue - minOscWeaken
      ) {
        const los = hasCleanUpperLineOfSight({
          candles,
          oscAligned: macdOsc,
          prev,
          curr,
          priceTolerance: atr * 0.35,
          oscTolerance: Math.abs(prev.oscValue) * 0.06,
        });
        if (!los.valid) continue;

        let minMidMacd = prev.oscValue;
        for (let k = prev.oscIndex + 1; k < curr.oscIndex; k++) {
          const mv = macdOsc[k];
          if (mv !== null && mv < minMidMacd) minMidMacd = mv;
        }
        const elderZeroCrossed = minMidMacd <= 0;
        const retracedEnough = minMidMacd <= prev.oscValue * 0.4;
        if (!elderZeroCrossed && !retracedEnough) continue;

        const strength = Math.min(
          94,
          Math.round(70 + (elderZeroCrossed ? 12 : 4))
        );

        signals.push({
          id: `MACD-REG-BEAR-${prev.pivot.time}-${curr.pivot.time}`,
          type: "REGULAR_BEARISH",
          indicator: "MACD",
          startTime: prev.pivot.time,
          endTime: curr.pivot.time,
          startPrice: prev.pivot.price,
          endPrice: curr.pivot.price,
          startIndicatorValue: Number(prev.oscValue.toFixed(4)),
          endIndicatorValue: Number(curr.oscValue.toFixed(4)),
          strength,
          description: `Regular Bearish MACD Divergence (${elderZeroCrossed ? "Elder Zero-Line Crossover" : "Appel Momentum Decay"}): Harga Higher High (${prev.pivot.price} → ${curr.pivot.price}), dorongan positif MACD melandai.`,
        });
        break;
      }
    }
  }

  // Urutkan berdasarkan waktu terbaru terlebih dahulu, lalu kekuatan sinyal tertinggi
  signals.sort((a, b) => {
    const tCmp = b.endTime.localeCompare(a.endTime);
    if (tCmp !== 0) return tCmp;
    return b.strength - a.strength;
  });

  return signals.slice(0, 6);
}
