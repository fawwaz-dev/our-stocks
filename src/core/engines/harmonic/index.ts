import type { Candle } from "@/core/types/market";
import type {
  HarmonicAnalysis,
  HarmonicPatternMatch,
  HarmonicPatternName,
  HarmonicPoint,
  SwingPivot,
} from "@/core/types/technical";
import { extractZigZagPivots } from "../elliott-wave";

/**
 * Spesifikasi Rasio Fibonacci Resmi Scott M. Carney (Harmonic Trading Vol. 1 & 2, 1999–2010):
 * Memisahkan secara tegas:
 * - Pola Retracement Internal (Gartley, Bat): Titik D TIDAK BOLEH menembus titik X (D < 1.0 XA).
 * - Pola Ekstensi Eksternal (Butterfly, Crab): Titik D WAJIB melampaui titik X (D > 1.0 XA).
 * - Pola Extreme Harmonic Impulse (Shark): Titik C WAJIB melampaui titik A (BC = 1.13–1.618 AB).
 * Serta memvalidasi konvergensi BC Projection (CD / BC) di dalam Potential Reversal Zone (PRZ).
 */
interface HarmonicTemplate {
  readonly name: HarmonicPatternName;
  readonly abMin: number;
  readonly abMax: number;
  readonly abIdeal: number;
  readonly bcMin: number;
  readonly bcMax: number;
  readonly adMin: number;
  readonly adMax: number;
  readonly adIdeal: number;
  readonly cdBcMin: number;
  readonly cdBcMax: number;
  readonly xConstraint: "INTERNAL_ONLY" | "EXTERNAL_ONLY" | "SHARK_C_BEYOND_A";
}

const HARMONIC_TEMPLATES: readonly HarmonicTemplate[] = [
  {
    // Gartley (Carney 1999): B = 0.618 XA, D = 0.786 XA, BC proj 1.272 - 1.618
    name: "GARTLEY",
    abMin: 0.56,
    abMax: 0.67,
    abIdeal: 0.618,
    bcMin: 0.382,
    bcMax: 0.886,
    adMin: 0.73,
    adMax: 0.84,
    adIdeal: 0.786,
    cdBcMin: 1.13,
    cdBcMax: 1.78,
    xConstraint: "INTERNAL_ONLY",
  },
  {
    // Bat (Carney 2001): B = 0.382 - 0.50 XA (< 0.618), D = 0.886 XA, BC proj 1.618 - 2.618
    name: "BAT",
    abMin: 0.35,
    abMax: 0.54,
    abIdeal: 0.45,
    bcMin: 0.382,
    bcMax: 0.886,
    adMin: 0.84,
    adMax: 0.94,
    adIdeal: 0.886,
    cdBcMin: 1.50,
    cdBcMax: 2.75,
    xConstraint: "INTERNAL_ONLY",
  },
  {
    // Butterfly (Gilmore / Carney): B = 0.786 XA, D = 1.272 (- 1.618) XA, BC proj 1.618 - 2.618
    name: "BUTTERFLY",
    abMin: 0.73,
    abMax: 0.84,
    abIdeal: 0.786,
    bcMin: 0.382,
    bcMax: 0.886,
    adMin: 1.20,
    adMax: 1.66,
    adIdeal: 1.272,
    cdBcMin: 1.50,
    cdBcMax: 2.75,
    xConstraint: "EXTERNAL_ONLY",
  },
  {
    // Crab (Carney 2000): B = 0.382 - 0.618 XA, D = 1.618 XA, BC proj 2.24 - 3.618
    name: "CRAB",
    abMin: 0.35,
    abMax: 0.65,
    abIdeal: 0.50,
    bcMin: 0.382,
    bcMax: 0.886,
    adMin: 1.50,
    adMax: 1.75,
    adIdeal: 1.618,
    cdBcMin: 2.05,
    cdBcMax: 3.75,
    xConstraint: "EXTERNAL_ONLY",
  },
  {
    // Shark (Carney 2011): C menembus A (BC = 1.13 - 1.618 AB), D = 0.886 - 1.13 XA
    name: "SHARK",
    abMin: 0.35,
    abMax: 0.65,
    abIdeal: 0.50,
    bcMin: 1.10,
    bcMax: 1.68,
    adMin: 0.84,
    adMax: 1.16,
    adIdeal: 0.886,
    cdBcMin: 1.50,
    cdBcMax: 2.40,
    xConstraint: "SHARK_C_BEYOND_A",
  },
];

function scoreRatioCloseness(actual: number, ideal: number, span: number): number {
  const err = Math.abs(actual - ideal) / Math.max(0.04, span);
  return Math.max(0, 100 * (1 - err * 0.6));
}

function fmtHarmonicPrice(val: number, refPrice: number): number {
  const isDec = Math.abs(refPrice - Math.round(refPrice)) > 1e-4;
  return isDec ? Number(val.toFixed(2)) : Math.round(val);
}

function evaluateFivePointXabcd(
  seq: readonly SwingPivot[]
): HarmonicPatternMatch[] {
  if (seq.length < 5) return [];
  const [pX, pA, pB, pC, pD] = seq;

  const isBullish = pX.kind === "LOW" && pA.kind === "HIGH";
  // Pastikan urutan alternating LOW-HIGH-LOW-HIGH-LOW atau sebaliknya
  if (isBullish) {
    if (pB.kind !== "LOW" || pC.kind !== "HIGH" || pD.kind !== "LOW") return [];
    if (pB.price <= pX.price || pB.price >= pA.price || pD.price >= pB.price) return [];
  } else {
    if (pB.kind !== "HIGH" || pC.kind !== "LOW" || pD.kind !== "HIGH") return [];
    if (pB.price >= pX.price || pB.price <= pA.price || pD.price <= pB.price) return [];
  }

  const xa = Math.abs(pA.price - pX.price);
  const ab = Math.abs(pB.price - pA.price);
  const bc = Math.abs(pC.price - pB.price);
  const cd = Math.abs(pD.price - pC.price);
  const ad = Math.abs(pD.price - pA.price);

  if (xa <= 0 || ab <= 0 || bc <= 0 || cd <= 0 || ad <= 0) return [];

  const abXa = Number((ab / xa).toFixed(3));
  const bcAb = Number((bc / ab).toFixed(3));
  const adXa = Number((ad / xa).toFixed(3));
  const cdBc = Number((cd / bc).toFixed(3));

  const matches: HarmonicPatternMatch[] = [];

  for (const tpl of HARMONIC_TEMPLATES) {
    // Penegakan Geometri Titik X & C sesuai definisi Scott Carney
    if (tpl.xConstraint === "INTERNAL_ONLY") {
      // Gartley & Bat: C tidak boleh melampaui A, dan D wajib berada di dalam X (tidak tembus X)
      if (isBullish && (pC.price >= pA.price || pD.price <= pX.price)) continue;
      if (!isBullish && (pC.price <= pA.price || pD.price >= pX.price)) continue;
    } else if (tpl.xConstraint === "EXTERNAL_ONLY") {
      // Butterfly & Crab: C tidak melampaui A, dan D WAJIB ekstensi menembus X
      if (isBullish && (pC.price >= pA.price || pD.price >= pX.price)) continue;
      if (!isBullish && (pC.price <= pA.price || pD.price <= pX.price)) continue;
    } else {
      // Shark: C WAJIB ekstensi melampaui A (1.13 - 1.618 AB)
      if (isBullish && pC.price <= pA.price) continue;
      if (!isBullish && pC.price >= pA.price) continue;
    }

    if (
      abXa >= tpl.abMin &&
      abXa <= tpl.abMax &&
      bcAb >= tpl.bcMin &&
      bcAb <= tpl.bcMax &&
      adXa >= tpl.adMin &&
      adXa <= tpl.adMax &&
      cdBc >= tpl.cdBcMin &&
      cdBc <= tpl.cdBcMax
    ) {
      const sAb = scoreRatioCloseness(abXa, tpl.abIdeal, tpl.abMax - tpl.abMin);
      const sAd = scoreRatioCloseness(adXa, tpl.adIdeal, tpl.adMax - tpl.adMin);
      const accuracy = Math.min(99, Math.max(68, Math.round(sAb * 0.45 + sAd * 0.55)));

      const idealD = isBullish
        ? fmtHarmonicPrice(pA.price - xa * tpl.adIdeal, pA.price)
        : fmtHarmonicPrice(pA.price + xa * tpl.adIdeal, pA.price);
      const przBand = fmtHarmonicPrice(Math.max(pA.price * 0.005, xa * 0.025), pA.price);
      const przLow = fmtHarmonicPrice(Math.min(pD.price, idealD) - przBand, pA.price);
      const przHigh = fmtHarmonicPrice(Math.max(pD.price, idealD) + przBand, pA.price);

      // Target resmi Carney diukur dari retracement kaki A-D (0.382 AD & 0.618 AD)
      const adSpan = Math.abs(pA.price - pD.price);
      const tp1 = isBullish
        ? fmtHarmonicPrice(pD.price + adSpan * 0.382, pA.price)
        : fmtHarmonicPrice(pD.price - adSpan * 0.382, pA.price);
      const tp2 = isBullish
        ? fmtHarmonicPrice(pD.price + adSpan * 0.618, pA.price)
        : fmtHarmonicPrice(pD.price - adSpan * 0.618, pA.price);
      const stopLoss =
        tpl.xConstraint === "INTERNAL_ONLY"
          ? isBullish
            ? fmtHarmonicPrice(pX.price * 0.985, pA.price)
            : fmtHarmonicPrice(pX.price * 1.015, pA.price)
          : isBullish
            ? fmtHarmonicPrice(przLow * 0.975, pA.price)
            : fmtHarmonicPrice(przHigh * 1.025, pA.price);

      const points: HarmonicPoint[] = [
        { leg: "X", index: pX.index, time: pX.time, price: pX.price },
        { leg: "A", index: pA.index, time: pA.time, price: pA.price },
        { leg: "B", index: pB.index, time: pB.time, price: pB.price },
        { leg: "C", index: pC.index, time: pC.time, price: pC.price },
        { leg: "D", index: pD.index, time: pD.time, price: pD.price },
      ];

      const dirText = isBullish ? "Bullish" : "Bearish";
      matches.push({
        name: tpl.name,
        direction: isBullish ? "BULLISH" : "BEARISH",
        status: "COMPLETED",
        accuracy,
        points,
        ratios: { abXa, bcAb, adXa },
        przLow,
        przHigh,
        tp1,
        tp2,
        stopLoss,
        summary: `Tervalidasi pola ${dirText} ${tpl.name} standar Carney di PRZ Rp ${przLow.toLocaleString("id-ID")} – Rp ${przHigh.toLocaleString("id-ID")} (B=${abXa} XA, D=${adXa} XA, CD=${cdBc} BC). Target retracement AD: TP1 Rp ${tp1.toLocaleString("id-ID")} & TP2 Rp ${tp2.toLocaleString("id-ID")}.`,
      });
    }
  }

  return matches;
}

function evaluateFormingHarmonic(
  seq4: readonly SwingPivot[],
  lastCandle: Candle,
  lastIndex: number
): HarmonicPatternMatch | null {
  if (seq4.length < 4) return null;
  const [pX, pA, pB, pC] = seq4;
  const isBullish = pX.kind === "LOW" && pA.kind === "HIGH";

  if (isBullish && (pB.price <= pX.price || pB.price >= pA.price)) return null;
  if (!isBullish && (pB.price >= pX.price || pB.price <= pA.price)) return null;

  const xa = Math.abs(pA.price - pX.price);
  const ab = Math.abs(pB.price - pA.price);
  const bc = Math.abs(pC.price - pB.price);
  if (xa <= 0 || ab <= 0 || bc <= 0) return null;

  const abXa = Number((ab / xa).toFixed(3));
  const bcAb = Number((bc / ab).toFixed(3));

  for (const tpl of HARMONIC_TEMPLATES) {
    if (tpl.xConstraint !== "SHARK_C_BEYOND_A") {
      if (isBullish && pC.price >= pA.price) continue;
      if (!isBullish && pC.price <= pA.price) continue;
    } else {
      if (isBullish && pC.price <= pA.price) continue;
      if (!isBullish && pC.price >= pA.price) continue;
    }

    if (abXa >= tpl.abMin && abXa <= tpl.abMax && bcAb >= tpl.bcMin && bcAb <= tpl.bcMax) {
      const projectedD = isBullish
        ? fmtHarmonicPrice(pA.price - xa * tpl.adIdeal, pA.price)
        : fmtHarmonicPrice(pA.price + xa * tpl.adIdeal, pA.price);
      if (projectedD <= 0) continue;

      if (isBullish && lastCandle.close >= pC.price) continue;
      if (!isBullish && lastCandle.close <= pC.price) continue;

      const projectedCdBc = Math.abs(projectedD - pC.price) / bc;
      if (projectedCdBc < tpl.cdBcMin * 0.9 || projectedCdBc > tpl.cdBcMax * 1.1) continue;

      const currentAdXa = Number((Math.abs(lastCandle.close - pA.price) / xa).toFixed(3));
      const przBand = fmtHarmonicPrice(Math.max(pA.price * 0.005, xa * 0.025), pA.price);
      const przLow = fmtHarmonicPrice(projectedD - przBand, pA.price);
      const przHigh = fmtHarmonicPrice(projectedD + przBand, pA.price);

      const adSpan = Math.abs(pA.price - projectedD);
      const tp1 = isBullish
        ? fmtHarmonicPrice(projectedD + adSpan * 0.382, pA.price)
        : fmtHarmonicPrice(projectedD - adSpan * 0.382, pA.price);
      const tp2 = isBullish
        ? fmtHarmonicPrice(projectedD + adSpan * 0.618, pA.price)
        : fmtHarmonicPrice(projectedD - adSpan * 0.618, pA.price);
      const stopLoss =
        tpl.xConstraint === "INTERNAL_ONLY"
          ? isBullish
            ? fmtHarmonicPrice(pX.price * 0.985, pA.price)
            : fmtHarmonicPrice(pX.price * 1.015, pA.price)
          : isBullish
            ? fmtHarmonicPrice(przLow * 0.975, pA.price)
            : fmtHarmonicPrice(przHigh * 1.025, pA.price);

      const accuracy = Math.min(
        89,
        Math.max(66, Math.round(scoreRatioCloseness(abXa, tpl.abIdeal, tpl.abMax - tpl.abMin)))
      );

      const dirText = isBullish ? "Bullish" : "Bearish";
      return {
        name: tpl.name,
        direction: isBullish ? "BULLISH" : "BEARISH",
        status: "FORMING_PRZ",
        accuracy,
        points: [
          { leg: "X", index: pX.index, time: pX.time, price: pX.price },
          { leg: "A", index: pA.index, time: pA.time, price: pA.price },
          { leg: "B", index: pB.index, time: pB.time, price: pB.price },
          { leg: "C", index: pC.index, time: pC.time, price: pC.price },
          { leg: "D", index: lastIndex, time: lastCandle.time, price: projectedD },
        ],
        ratios: { abXa, bcAb, adXa: tpl.adIdeal },
        przLow,
        przHigh,
        tp1,
        tp2,
        stopLoss,
        summary: `Sedang membentuk kaki CD pola ${dirText} ${tpl.name} (B=${abXa} XA, C=${bcAb} AB; progres saat ini ${currentAdXa} XA) menuju proyeksi PRZ D di Rp ${przLow.toLocaleString("id-ID")} – Rp ${przHigh.toLocaleString("id-ID")}.`,
      };
    }
  }

  return null;
}

export function analyzeHarmonicPatterns(
  candles: readonly Candle[],
  atr14Aligned: readonly (number | null)[],
  sensitivityMultiplier = 1.0
): HarmonicAnalysis {
  const n = candles.length;
  if (n < 30) {
    return { primaryPattern: null, alternativePatterns: [] };
  }

  let atrPctSum = 0;
  let cnt = 0;
  for (let i = Math.max(0, n - 40); i < n; i++) {
    const a = atr14Aligned[i];
    if (a !== null && candles[i].close > 0) {
      atrPctSum += (a / candles[i].close) * 100;
      cnt++;
    }
  }
  const avgAtrPct = cnt > 0 ? atrPctSum / cnt : 2.2;
  const baseDev = Math.min(9.5, Math.max(2.2, avgAtrPct * 1.8 * sensitivityMultiplier));

  const completedCandidates: HarmonicPatternMatch[] = [];
  const formingCandidates: HarmonicPatternMatch[] = [];

  for (const mult of [0.75, 1.0, 1.3]) {
    const pivots = extractZigZagPivots(candles, baseDev * mult);
    if (pivots.length >= 5) {
      for (let start = Math.max(0, pivots.length - 7); start <= pivots.length - 5; start++) {
        const seq5 = pivots.slice(start, start + 5);
        if (n - 1 - seq5[4].index <= 45) {
          completedCandidates.push(...evaluateFivePointXabcd(seq5));
        }
      }
    }

    if (pivots.length >= 4) {
      const seq4 = pivots.slice(-4);
      const forming = evaluateFormingHarmonic(seq4, candles[n - 1], n - 1);
      if (forming) {
        formingCandidates.push(forming);
      }
    }
  }

  const all = [...completedCandidates, ...formingCandidates];
  const uniqueMap = new Map<string, HarmonicPatternMatch>();

  for (const item of all) {
    const key = `${item.name}:${item.direction}:${item.status}`;
    const existing = uniqueMap.get(key);
    if (!existing || item.accuracy > existing.accuracy) {
      uniqueMap.set(key, item);
    }
  }

  const ranked = Array.from(uniqueMap.values()).sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "COMPLETED" ? -1 : 1;
    }
    return b.accuracy - a.accuracy;
  });

  return {
    primaryPattern: ranked[0] ?? null,
    alternativePatterns: ranked.slice(1, 3),
  };
}
