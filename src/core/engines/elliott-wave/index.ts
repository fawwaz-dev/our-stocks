import type { Candle } from "@/core/types/market";
import type {
  ElliottWaveAnalysis,
  ElliottWaveRuleCheck,
  SwingPivot,
  WaveLabel,
  WavePoint,
  WaveProjectionPoint,
} from "@/core/types/technical";

const EPS = 1e-8;

interface ExtremumBar {
  readonly index: number;
  readonly time: string;
  readonly price: number;
}

function getLowestLow(
  candles: readonly Candle[],
  startIdx: number,
  endIdx: number
): ExtremumBar {
  const from = Math.max(0, Math.min(startIdx, candles.length - 1));
  const to = Math.max(from, Math.min(endIdx, candles.length - 1));
  let bestIdx = from;
  let bestPrice = candles[from].low;

  for (let i = from + 1; i <= to; i++) {
    if (candles[i].low < bestPrice) {
      bestPrice = candles[i].low;
      bestIdx = i;
    }
  }

  return {
    index: bestIdx,
    time: candles[bestIdx].time,
    price: bestPrice,
  };
}

function getHighestHigh(
  candles: readonly Candle[],
  startIdx: number,
  endIdx: number
): ExtremumBar {
  const from = Math.max(0, Math.min(startIdx, candles.length - 1));
  const to = Math.max(from, Math.min(endIdx, candles.length - 1));
  let bestIdx = from;
  let bestPrice = candles[from].high;

  for (let i = from + 1; i <= to; i++) {
    if (candles[i].high > bestPrice) {
      bestPrice = candles[i].high;
      bestIdx = i;
    }
  }

  return {
    index: bestIdx,
    time: candles[bestIdx].time,
    price: bestPrice,
  };
}

function calcAvgVolume(
  candles: readonly Candle[],
  startIdx: number,
  endIdx: number
): number {
  const from = Math.max(0, startIdx);
  const to = Math.min(candles.length - 1, endIdx);
  if (to < from) return 0;
  let sum = 0;
  for (let i = from; i <= to; i++) {
    sum += candles[i].volume;
  }
  return sum / (to - from + 1);
}

function fmtWavePrice(val: number, refPrice: number): number {
  const isDec = Math.abs(refPrice - Math.round(refPrice)) > 1e-4;
  return isDec ? Number(val.toFixed(2)) : Math.round(val);
}

function resolveDegreeLabel(spanBars: number): string {
  if (spanBars >= 75) return "Intermediate Degree";
  if (spanBars >= 30) return "Minor Degree";
  return "Minute Degree";
}

/**
 * Mengekstrak titik ZigZag Alternating Pivots (LOW <-> HIGH) berbasis persentase deviasi
 * dengan penguncian ekstremum kausal pada sumbu High/Low aktual.
 */
export function extractZigZagPivots(
  candles: readonly Candle[],
  deviationPercent = 4.5
): SwingPivot[] {
  if (candles.length < 10) return [];

  const threshold = deviationPercent / 100;
  const pivots: SwingPivot[] = [];

  let trend: "UP" | "DOWN" | null = null;
  let lastHighIdx = 0;
  let lastHighPrice = candles[0].high;
  let lastLowIdx = 0;
  let lastLowPrice = candles[0].low;

  for (let i = 1; i < candles.length; i++) {
    const high = candles[i].high;
    const low = candles[i].low;

    if (trend === null) {
      if (high >= lastLowPrice * (1 + threshold)) {
        pivots.push({
          index: lastLowIdx,
          time: candles[lastLowIdx].time,
          price: lastLowPrice,
          kind: "LOW",
        });
        trend = "UP";
        lastHighIdx = i;
        lastHighPrice = high;
      } else if (low <= lastHighPrice * (1 - threshold)) {
        pivots.push({
          index: lastHighIdx,
          time: candles[lastHighIdx].time,
          price: lastHighPrice,
          kind: "HIGH",
        });
        trend = "DOWN";
        lastLowIdx = i;
        lastLowPrice = low;
      } else {
        if (high > lastHighPrice) {
          lastHighPrice = high;
          lastHighIdx = i;
        }
        if (low < lastLowPrice) {
          lastLowPrice = low;
          lastLowIdx = i;
        }
      }
    } else if (trend === "UP") {
      if (high >= lastHighPrice) {
        lastHighPrice = high;
        lastHighIdx = i;
      } else if (low <= lastHighPrice * (1 - threshold)) {
        pivots.push({
          index: lastHighIdx,
          time: candles[lastHighIdx].time,
          price: lastHighPrice,
          kind: "HIGH",
        });
        trend = "DOWN";
        lastLowIdx = i;
        lastLowPrice = low;
      }
    } else {
      if (low <= lastLowPrice) {
        lastLowPrice = low;
        lastLowIdx = i;
      } else if (high >= lastLowPrice * (1 + threshold)) {
        pivots.push({
          index: lastLowIdx,
          time: candles[lastLowIdx].time,
          price: lastLowPrice,
          kind: "LOW",
        });
        trend = "UP";
        lastHighIdx = i;
        lastHighPrice = high;
      }
    }
  }

  const lastIdx = candles.length - 1;
  if (trend === "UP") {
    pivots.push({
      index: lastHighIdx,
      time: candles[lastHighIdx].time,
      price: lastHighPrice,
      kind: "HIGH",
    });
  } else if (trend === "DOWN") {
    pivots.push({
      index: lastLowIdx,
      time: candles[lastLowIdx].time,
      price: lastLowPrice,
      kind: "LOW",
    });
  } else {
    pivots.push({
      index: lastIdx,
      time: candles[lastIdx].time,
      price: candles[lastIdx].close,
      kind: "HIGH",
    });
  }

  return pivots;
}

/**
 * Validasi Monotonisitas Ekstremum OHLC Antar-Pivot (Standar NEoWave / Quant EW):
 * Memastikan tidak ada sumbu (wick) intrabar di antara dua label gelombang yang menembus
 * titik awal atau akhir gelombang tersebut.
 */
function validateAlternatingSequence(
  candles: readonly Candle[],
  seq: readonly SwingPivot[]
): boolean {
  if (seq.length < 2) return false;

  for (let i = 0; i < seq.length - 1; i++) {
    const a = seq[i];
    const b = seq[i + 1];
    if (b.index <= a.index || a.kind === b.kind) return false;

    if (a.kind === "LOW" && b.kind === "HIGH") {
      if (b.price <= a.price) return false;
      const minInLeg = getLowestLow(candles, a.index, b.index);
      const maxInLeg = getHighestHigh(candles, a.index, b.index);
      if (minInLeg.price < a.price - EPS) return false;
      if (maxInLeg.price > b.price + EPS) return false;
    } else {
      if (b.price >= a.price) return false;
      const maxInLeg = getHighestHigh(candles, a.index, b.index);
      const minInLeg = getLowestLow(candles, a.index, b.index);
      if (maxInLeg.price > a.price + EPS) return false;
      if (minInLeg.price < b.price - EPS) return false;
    }
  }

  return true;
}

function degreeProminenceBonus(spanBars: number, totalBars: number): number {
  const ratio = spanBars / Math.max(1, totalBars);
  if (spanBars < 8) return -10;
  if (ratio >= 0.25 && ratio <= 0.92) return 10;
  if (ratio >= 0.14) return 5;
  return 0;
}

interface ScoredCandidate {
  readonly rankScore: number;
  readonly analysis: ElliottWaveAnalysis;
}

/**
 * ============================================================================
 * EVALUATOR 1: BULLISH IMPULSE BERTAHAP (Frost & Prechter CMT + Glenn Neely)
 * Mendukung:
 * - 6 Pivot: (0)-(1)-(2)-(3)-(4)-(5) Selesai / Ekstensi Akhir W5
 * - 5 Pivot: (0)-(1)-(2)-(3)-(4) -> Developing Wave (5?)
 * - 4 Pivot: (0)-(1)-(2)-(3) -> Developing Wave (4?) atau Ekstensi Aktif (3?)
 * - 3 Pivot: (0)-(1)-(2) -> Developing Wave (3?)
 * Seluruh sumbu candle wajib mematuhi 3 Aturan Kardinal tanpa pengecualian!
 * ============================================================================
 */
function evaluateBullishImpulseSequence(
  candles: readonly Candle[],
  seq: readonly SwingPivot[]
): ScoredCandidate | null {
  if (seq.length < 3 || seq.length > 6 || seq[0].kind !== "LOW") return null;
  if (!validateAlternatingSequence(candles, seq)) return null;

  const lastIdx = candles.length - 1;
  const lastClose = candles[lastIdx].close;
  const [p0, p1, p2, p3, p4, p5] = seq;

  // ATURAN PANGKAL MUTLAK (Origin Non-Breach):
  // Sejak puncak Wave 1 tercapai hingga candle paling kanan saat ini, TIDAK BOLEH ada 1 pun low <= Origin (0)!
  const postW1Lowest = getLowestLow(candles, p1.index, lastIdx);
  if (postW1Lowest.price <= p0.price + EPS) return null;

  const w1 = p1.price - p0.price;
  const w2 = p1.price - p2.price;
  if (w1 <= 0 || w2 <= 0) return null;

  const w2Retrace = w2 / w1;
  // ATURAN KARDINAL 1: Wave 2 TIDAK PERNAH retrace >= 100% dari Wave 1 (dibatasi proporsional 14.6% - 95%)
  if (p2.price <= p0.price + EPS || w2Retrace < 0.146 || w2Retrace > 0.95) {
    return null;
  }

  const endPivot = seq[seq.length - 1];
  const barsSinceEnd = lastIdx - endPivot.index;
  if (barsSinceEnd > 24) return null;

  const spanBars = lastIdx - p0.index;
  const degreeLabel = resolveDegreeLabel(spanBars);
  const promBonus = degreeProminenceBonus(spanBars, candles.length);

  // -------------------------------------------------------------------------
  // TAHAP D (3 PIVOT): (0)-(1)-(2) Terkonfirmasi -> Menuju / Membangun Wave (3?)
  // -------------------------------------------------------------------------
  if (seq.length === 3) {
    const postP2Low = getLowestLow(candles, p2.index, lastIdx);
    if (postP2Low.price < p2.price - EPS) return null;

    const devHigh = getHighestHigh(candles, p2.index, lastIdx);
    const isP2Live = p2.index >= lastIdx - 1 && devHigh.index === p2.index;

    const points: WavePoint[] = [
      { label: "0", index: p0.index, time: p0.time, price: p0.price },
      { label: "1", index: p1.index, time: p1.time, price: p1.price },
      {
        label: "2",
        index: p2.index,
        time: p2.time,
        price: p2.price,
        isDeveloping: isP2Live,
      },
    ];

    const projectedPath: WaveProjectionPoint[] =
      devHigh.index > p2.index && devHigh.price > p2.price
        ? [
            { label: "2", time: p2.time, price: p2.price },
            { label: "3?", time: devHigh.time, price: devHigh.price },
          ]
        : [];

    const fibW3 = fmtWavePrice(p2.price + w1 * 1.618, lastClose);
    const fibMinW3 = fmtWavePrice(p2.price + w1 * 1.0, lastClose);

    let conf = 68;
    if (w2Retrace >= 0.382 && w2Retrace <= 0.786) conf += 7;
    if (devHigh.price > p1.price) conf += 5;

    return {
      rankScore: conf + promBonus - 6, // Lebih rendah dari struktur 4-6 pivot jika keduanya valid
      analysis: {
        trend: "BULLISH_IMPULSE",
        completionStatus: "DEVELOPING",
        degreeLabel,
        currentWave:
          devHigh.price > p1.price
            ? "Breakout Wave (3?) Aktif"
            : "Awal Wave (3?) dari Higher Low (2)",
        confidence: Math.min(86, conf),
        points,
        projectedPath,
        fibonacciTargets: [
          { label: "Target Standar Wave 3 (1.618x W1)", price: fibW3 },
          { label: "Target Minimum Wave 3 (1.00x W1)", price: fibMinW3 },
        ],
        invalidationLevel: p0.price,
        ruleChecks: [
          {
            ruleName: "Kardinal 1: Retracement Wave 2 < 100% Wave 1",
            passed: true,
            detail: `Wave 2 terkoreksi ${(w2Retrace * 100).toFixed(1)}% dari Wave 1 (Low ${p2.price} > Origin ${p0.price}).`,
          },
          {
            ruleName: "Validasi Ekstremum Kausal",
            passed: true,
            detail: `Seluruh sumbu harga bertahan di atas titik koreksi Wave 2 (${p2.price}).`,
          },
        ],
        summary: `Koreksi Wave (2) tertahan sehat sebesar ${(w2Retrace * 100).toFixed(1)}% di ${p2.price} (di atas pangkal ${p0.price}). Struktur kini dalam fase proyeksi/pembentukan Wave (3?) dengan target 1.618x di ${fibW3} selama tidak menembus invalidasi ${p0.price}.`,
      },
    };
  }

  // Mulai 4 Pivot ke atas: Validasi Wave 3
  const w3 = p3.price - p2.price;
  const w3Ext = w3 / w1;
  // ATURAN KARDINAL 2 (Bagian A): Puncak Wave 3 wajib melampaui puncak Wave 1
  if (w3 <= 0 || p3.price <= p1.price + EPS) return null;

  const volW1 = calcAvgVolume(candles, p0.index, p1.index);
  const volW3 = calcAvgVolume(candles, p2.index, p3.index);
  const hasW3VolumeExpansion = volW1 > 0 && volW3 >= volW1 * 1.05;

  // -------------------------------------------------------------------------
  // TAHAP C (4 PIVOT): (0)-(1)-(2)-(3) -> Ekstensi W3 atau Koreksi Berjalan W4?
  // -------------------------------------------------------------------------
  if (seq.length === 4) {
    // Saat Wave 5 belum ada, W3 wajib >= W1 agar dijamin tidak menjadi gelombang terpendek
    if (w3 < w1) return null;

    const postP3High = getHighestHigh(candles, p3.index, lastIdx);
    if (postP3High.price > p3.price + EPS) return null;

    const devLow = getLowestLow(candles, p3.index, lastIdx);
    // ATURAN KARDINAL 3 PADA GELOMBANG BERJALAN: Koreksi setelah W3 dilarang keras menyentuh Puncak W1!
    if (p3.index < lastIdx && devLow.price <= p1.price + EPS) return null;

    const devW4Retrace = (p3.price - devLow.price) / w3;
    if (devW4Retrace > 0.62) return null;

    const isExtendingW3 = p3.index >= lastIdx - 1;
    const points: WavePoint[] = [
      { label: "0", index: p0.index, time: p0.time, price: p0.price },
      { label: "1", index: p1.index, time: p1.time, price: p1.price },
      { label: "2", index: p2.index, time: p2.time, price: p2.price },
      {
        label: "3",
        index: p3.index,
        time: p3.time,
        price: p3.price,
        isDeveloping: isExtendingW3,
      },
    ];

    const projectedPath: WaveProjectionPoint[] =
      !isExtendingW3 && devLow.index > p3.index && devLow.price < p3.price
        ? [
            { label: "3", time: p3.time, price: p3.price },
            { label: "4?", time: devLow.time, price: devLow.price },
          ]
        : [];

    const idealW4 = fmtWavePrice(
      Math.max(p1.price * 1.01, p3.price - w3 * 0.382),
      lastClose
    );
    const projW5 = fmtWavePrice(
      (projectedPath.length > 0 ? devLow.price : idealW4) + w1,
      lastClose
    );

    let conf = 76;
    if (w2Retrace >= 0.382 && w2Retrace <= 0.786) conf += 5;
    if (w3Ext >= 1.382 && w3Ext <= 2.618) conf += 7;
    if (hasW3VolumeExpansion) conf += 4;

    return {
      rankScore: conf + promBonus + 4,
      analysis: {
        trend: "BULLISH_IMPULSE",
        completionStatus: "DEVELOPING",
        degreeLabel,
        currentWave: isExtendingW3
          ? "Ekstensi Aktif Wave (3?)"
          : "Koreksi Berjalan Wave (4?)",
        confidence: Math.min(93, conf),
        points,
        projectedPath,
        fibonacciTargets: [
          { label: "Proyeksi Puncak Wave 5 (W5 = W1)", price: projW5 },
          { label: "Zona Support Ideal Wave 4 (38.2% W3)", price: idealW4 },
        ],
        invalidationLevel: p1.price, // Overlap ke teritori W1 membatalkan skenario Wave 4
        ruleChecks: [
          {
            ruleName: "Kardinal 1: Retracement Wave 2 < 100%",
            passed: true,
            detail: `Wave 2 retrace ${(w2Retrace * 100).toFixed(1)}% dari Wave 1 (${p2.price} > ${p0.price}).`,
          },
          {
            ruleName: "Kardinal 2: Ekstensi Kuat Wave 3 >= Wave 1",
            passed: true,
            detail: `Wave 3 berekspansi ${w3Ext.toFixed(2)}x panjang Wave 1.`,
          },
          {
            ruleName: "Kardinal 3: Pullback Wave 4? Di Atas Puncak Wave 1",
            passed: true,
            detail: `Terendah setelah puncak W3 (${devLow.price}) terjaga murni di atas Puncak W1 (${p1.price}).`,
          },
        ],
        summary: isExtendingW3
          ? `Gelombang impulsif berada pada akselerasi Wave (3?) sebesar ${w3Ext.toFixed(2)}x Wave 1. Batas disiplin overlap Wave 1 berada di ${p1.price}.`
          : `Wave (1)-(2)-(3) telah terkonfirmasi dan harga sedang membentuk koreksi sehat Wave (4?) di atas puncak Wave 1 (${p1.price}) sebelum proyeksi Wave (5) ke ${projW5}.`,
      },
    };
  }

  // Mulai 5 Pivot ke atas: Validasi Wave 4
  const w4 = p3.price - p4.price;
  const w4Retrace = w4 / w3;

  // ATURAN KARDINAL 3 MUTLAK (Seluruh sumbu antara P3 s/d P5 atau sekarang dilarang menyentuh P1!)
  const w4CheckEnd = p5 ? p5.index : lastIdx;
  const lowestSinceP3 = getLowestLow(candles, p3.index, w4CheckEnd);
  if (
    p4.price <= p1.price + EPS ||
    lowestSinceP3.price <= p1.price + EPS ||
    w4 <= 0 ||
    w4Retrace < 0.08 ||
    w4Retrace > 0.62
  ) {
    return null;
  }

  const alternationDiff = Math.abs(w2Retrace - w4Retrace);
  const hasAlternation = alternationDiff >= 0.14;

  // -------------------------------------------------------------------------
  // TAHAP B (5 PIVOT): (0)-(1)-(2)-(3)-(4) -> Membangun Wave (5?)
  // -------------------------------------------------------------------------
  if (seq.length === 5) {
    if (w3 < w1) return null;

    const postP4Low = getLowestLow(candles, p4.index, lastIdx);
    if (postP4Low.price < p4.price - EPS) return null;

    const devHigh = getHighestHigh(candles, p4.index, lastIdx);
    const isP4JustSet = p4.index >= lastIdx - 1 && devHigh.index === p4.index;

    const points: WavePoint[] = [
      { label: "0", index: p0.index, time: p0.time, price: p0.price },
      { label: "1", index: p1.index, time: p1.time, price: p1.price },
      { label: "2", index: p2.index, time: p2.time, price: p2.price },
      { label: "3", index: p3.index, time: p3.time, price: p3.price },
      {
        label: "4",
        index: p4.index,
        time: p4.time,
        price: p4.price,
        isDeveloping: isP4JustSet,
      },
    ];

    const projectedPath: WaveProjectionPoint[] =
      devHigh.index > p4.index && devHigh.price > p4.price
        ? [
            { label: "4", time: p4.time, price: p4.price },
            { label: "5?", time: devHigh.time, price: devHigh.price },
          ]
        : [];

    const fibEqualW1 = fmtWavePrice(
      Math.max(p3.price * 1.005, p4.price + w1),
      lastClose
    );
    const fib0618Net03 = fmtWavePrice(
      Math.max(p3.price * 1.005, p4.price + (p3.price - p0.price) * 0.618),
      lastClose
    );

    let conf = 80;
    if (w2Retrace >= 0.382 && w2Retrace <= 0.786) conf += 5;
    if (w3Ext >= 1.382 && w3Ext <= 2.618) conf += 6;
    if (w4Retrace >= 0.236 && w4Retrace <= 0.50) conf += 4;
    if (hasAlternation) conf += 3;

    return {
      rankScore: conf + promBonus + 9,
      analysis: {
        trend: "BULLISH_IMPULSE",
        completionStatus: "DEVELOPING",
        degreeLabel,
        currentWave: "Dorongan Aktif Wave (5?)",
        confidence: Math.min(96, conf),
        points,
        projectedPath,
        fibonacciTargets: [
          { label: "Target Standar Wave 5 (W5 = W1)", price: fibEqualW1 },
          { label: "Proyeksi Fib 0.618x (W0–W3)", price: fib0618Net03 },
        ],
        invalidationLevel: p4.price,
        ruleChecks: [
          {
            ruleName: "Kardinal 1: Retracement Wave 2 < 100%",
            passed: true,
            detail: `Wave 2 retrace ${(w2Retrace * 100).toFixed(1)}% (${p2.price} > ${p0.price}).`,
          },
          {
            ruleName: "Kardinal 2: Wave 3 Bukan Gelombang Terpendek",
            passed: true,
            detail: `Ekstensi Wave 3 mencapai ${w3Ext.toFixed(2)}x Wave 1.`,
          },
          {
            ruleName: "Kardinal 3: Wave 4 Tidak Overlap Wave 1",
            passed: true,
            detail: `Low Wave 4 (${p4.price}) terkunci di atas Puncak Wave 1 (${p1.price}).`,
          },
          {
            ruleName: "Guideline: Alternation Wave 2 vs Wave 4",
            passed: hasAlternation,
            detail: `Kontras kedalaman W2 (${(w2Retrace * 100).toFixed(0)}%) vs W4 (${(w4Retrace * 100).toFixed(0)}%).`,
          },
        ],
        summary: `Struktur (0)-(1)-(2)-(3)-(4) lulus 3/3 Aturan Kardinal; Wave (4) selesai di ${p4.price} (> Puncak W1 ${p1.price}) dan sedang mendorong Wave (5?) menuju ${Math.min(fibEqualW1, fib0618Net03)} – ${Math.max(fibEqualW1, fib0618Net03)}.`,
      },
    };
  }

  // -------------------------------------------------------------------------
  // TAHAP A (6 PIVOT): (0)-(1)-(2)-(3)-(4)-(5) Lengkap (Non-Truncated Standard Impulse)
  // -------------------------------------------------------------------------
  if (!p5) return null;
  const w5 = p5.price - p4.price;
  // Standar Quant EW: Tolak "Truncated 5th" semu (wajib P5 > P3) & pastikan W3 bukan yang terpendek
  if (w5 <= 0 || p5.price <= p3.price + EPS) return null;
  if (w3 < w1 && w3 < w5) return null;

  // Setelah P5: tidak boleh ada candle lebih tinggi dari P5, dan jika sudah koreksi jauh > 16 bar biarkan ABC mengambil alih
  if (barsSinceEnd > 16) return null;
  const postP5High = getHighestHigh(candles, p5.index, lastIdx);
  if (postP5High.price > p5.price + EPS) return null;
  const postP5Low = getLowestLow(candles, p5.index, lastIdx);
  if (postP5Low.price <= p2.price + EPS) return null;

  const isStillStretchingW5 = p5.index >= lastIdx - 1;
  const points: WavePoint[] = [
    { label: "0", index: p0.index, time: p0.time, price: p0.price },
    { label: "1", index: p1.index, time: p1.time, price: p1.price },
    { label: "2", index: p2.index, time: p2.time, price: p2.price },
    { label: "3", index: p3.index, time: p3.time, price: p3.price },
    { label: "4", index: p4.index, time: p4.time, price: p4.price },
    {
      label: "5",
      index: p5.index,
      time: p5.time,
      price: p5.price,
      isDeveloping: isStillStretchingW5,
    },
  ];

  const projectedPath: WaveProjectionPoint[] =
    !isStillStretchingW5 && postP5Low.index > p5.index && postP5Low.price < p5.price
      ? [
          { label: "5", time: p5.time, price: p5.price },
          { label: "A?", time: postP5Low.time, price: postP5Low.price },
        ]
      : [];

  const totalCycle = p5.price - p0.price;
  const extW5Target = fmtWavePrice(p4.price + w1 * 1.618, lastClose);
  const supportRetrace382 = fmtWavePrice(p5.price - totalCycle * 0.382, lastClose);

  let conf = 82;
  if (w2Retrace >= 0.382 && w2Retrace <= 0.786) conf += 4;
  if (w3Ext >= 1.382 && w3Ext <= 2.618) conf += 6;
  if (w4Retrace >= 0.236 && w4Retrace <= 0.50) conf += 3;
  if (hasAlternation) conf += 3;

  return {
    rankScore: conf + promBonus + 11,
    analysis: {
      trend: "BULLISH_IMPULSE",
      completionStatus: isStillStretchingW5 ? "DEVELOPING" : "COMPLETED",
      degreeLabel,
      currentWave: isStillStretchingW5
        ? "Puncak Aktif Wave (5?)"
        : "Siklus 5-Wave Selesai (Waspada A-B-C)",
      confidence: Math.min(97, conf),
      points,
      projectedPath,
      fibonacciTargets: isStillStretchingW5
        ? [
            { label: "Ekstensi Atas Wave 5 (1.618x W1)", price: extW5Target },
            { label: "Support Koreksi Fib 38.2% Siklus", price: supportRetrace382 },
          ]
        : [
            { label: "Zona Tarikan Wave 4 Sebelumnya", price: p4.price },
            { label: "Retracement Siklus 38.2% (Target A-B-C)", price: supportRetrace382 },
          ],
      invalidationLevel: p4.price,
      ruleChecks: [
        {
          ruleName: "Kardinal 1: Retracement Wave 2 < 100%",
          passed: true,
          detail: `Wave 2 retrace ${(w2Retrace * 100).toFixed(1)}% dari Wave 1 (${p2.price} > ${p0.price}).`,
        },
        {
          ruleName: "Kardinal 2: Wave 3 Bukan Gelombang Terpendek",
          passed: true,
          detail: `W1 = +${fmtWavePrice(w1, lastClose)}, W3 = +${fmtWavePrice(w3, lastClose)} (${w3Ext.toFixed(2)}x), W5 = +${fmtWavePrice(w5, lastClose)}.`,
        },
        {
          ruleName: "Kardinal 3: Wave 4 Tidak Overlap Wave 1",
          passed: true,
          detail: `Low Wave 4 (${p4.price}) murni di atas Puncak Wave 1 (${p1.price}).`,
        },
        {
          ruleName: "Guideline: Alternation & Volume W3",
          passed: hasAlternation || hasW3VolumeExpansion,
          detail: `Kontras W2/W4 ${(alternationDiff * 100).toFixed(0)}%${hasW3VolumeExpansion ? " • Volume W3 ekspansif" : ""}.`,
        },
      ],
      summary: isStillStretchingW5
        ? `Impuls 5-gelombang menguji area puncak Wave (5?) di ${p5.price} (3/3 Aturan Kardinal lulus). Disiplin trailing stop pada ${p4.price}.`
        : `Siklus 5-gelombang Bullish Impulse telah lengkap di ${p5.price} (lulus 3/3 Aturan Kardinal). Waspadai fase koreksi sehat A-B-C menuju area Wave (4) di ${p4.price} – ${supportRetrace382}.`,
    },
  };
}

/**
 * ============================================================================
 * EVALUATOR 2: BEARISH IMPULSE BERTAHAP (0-1-2-3-4-5 Turun)
 * Mematuhi 3 Aturan Kardinal Mutlak secara simetris.
 * ============================================================================
 */
function evaluateBearishImpulseSequence(
  candles: readonly Candle[],
  seq: readonly SwingPivot[]
): ScoredCandidate | null {
  if (seq.length < 4 || seq.length > 6 || seq[0].kind !== "HIGH") return null;
  if (!validateAlternatingSequence(candles, seq)) return null;

  const lastIdx = candles.length - 1;
  const lastClose = candles[lastIdx].close;
  const [p0, p1, p2, p3, p4, p5] = seq;

  // ATURAN PANGKAL MUTLAK: Sejak lembah W1 hingga bar terakhir, tidak boleh ada high >= Origin (0)
  const postW1Highest = getHighestHigh(candles, p1.index, lastIdx);
  if (postW1Highest.price >= p0.price - EPS) return null;

  const w1 = p0.price - p1.price;
  const w2 = p2.price - p1.price;
  const w3 = p2.price - p3.price;
  if (w1 <= 0 || w2 <= 0 || w3 <= 0) return null;

  const w2Retrace = w2 / w1;
  const w3Ext = w3 / w1;
  if (p2.price >= p0.price - EPS || w2Retrace < 0.146 || w2Retrace > 0.95) {
    return null;
  }
  if (p3.price >= p1.price - EPS) return null;

  const endPivot = seq[seq.length - 1];
  const barsSinceEnd = lastIdx - endPivot.index;
  if (barsSinceEnd > 22) return null;

  const spanBars = lastIdx - p0.index;
  const degreeLabel = resolveDegreeLabel(spanBars);
  const promBonus = degreeProminenceBonus(spanBars, candles.length);

  // 4 Pivot Bearish: (0)-(1)-(2)-(3) -> Rebound Wave (4?) di bawah Low W1
  if (seq.length === 4) {
    if (w3 < w1) return null;
    const postP3Low = getLowestLow(candles, p3.index, lastIdx);
    if (postP3Low.price < p3.price - EPS) return null;

    const devHigh = getHighestHigh(candles, p3.index, lastIdx);
    if (p3.index < lastIdx && devHigh.price >= p1.price - EPS) return null;
    if ((devHigh.price - p3.price) / w3 > 0.62) return null;

    const isExtendingW3 = p3.index >= lastIdx - 1;
    const points: WavePoint[] = [
      { label: "0", index: p0.index, time: p0.time, price: p0.price },
      { label: "1", index: p1.index, time: p1.time, price: p1.price },
      { label: "2", index: p2.index, time: p2.time, price: p2.price },
      {
        label: "3",
        index: p3.index,
        time: p3.time,
        price: p3.price,
        isDeveloping: isExtendingW3,
      },
    ];

    const projectedPath: WaveProjectionPoint[] =
      !isExtendingW3 && devHigh.index > p3.index && devHigh.price > p3.price
        ? [
            { label: "3", time: p3.time, price: p3.price },
            { label: "4?", time: devHigh.time, price: devHigh.price },
          ]
        : [];

    const fibW4Cap = fmtWavePrice(
      Math.min(p1.price * 0.99, p3.price + w3 * 0.382),
      lastClose
    );
    const fibDownW5 = fmtWavePrice(
      Math.max(0.5, (projectedPath.length > 0 ? devHigh.price : fibW4Cap) - w1),
      lastClose
    );

    const conf = Math.min(91, 76 + (w3Ext >= 1.382 ? 7 : 0));
    return {
      rankScore: conf + promBonus + 3,
      analysis: {
        trend: "BEARISH_IMPULSE",
        completionStatus: "DEVELOPING",
        degreeLabel,
        currentWave: isExtendingW3
          ? "Penurunan Aktif Bearish Wave (3?)"
          : "Pantulan Korektif Bearish Wave (4?)",
        confidence: conf,
        points,
        projectedPath,
        fibonacciTargets: [
          { label: "Proyeksi Bawah Wave 5 (W5 = W1)", price: fibDownW5 },
          { label: "Resisten Pantulan Wave 4 (38.2% W3)", price: fibW4Cap },
        ],
        invalidationLevel: p1.price,
        ruleChecks: [
          {
            ruleName: "Kardinal 1: High Wave 2 < Origin Wave 0",
            passed: true,
            detail: `Pantulan Wave 2 ${(w2Retrace * 100).toFixed(1)}% tertahan di bawah ${p0.price}.`,
          },
          {
            ruleName: "Kardinal 2: Penurunan Wave 3 >= Wave 1",
            passed: true,
            detail: `Ekstensi penurunan Wave 3 sebesar ${w3Ext.toFixed(2)}x Wave 1.`,
          },
          {
            ruleName: "Kardinal 3: Rebound Wave 4? Di Bawah Low Wave 1",
            passed: true,
            detail: `Tertinggi setelah W3 (${devHigh.price}) tetap di bawah Low W1 (${p1.price}).`,
          },
        ],
        summary: `Tren turun impulsif berada pada struktur Bearish Wave (3)/(4?) di bawah resisten Low Wave 1 (${p1.price}), menyisakan risiko lanjutan Wave (5) menuju ${fibDownW5}.`,
      },
    };
  }

  const w4 = p4.price - p3.price;
  const w4Retrace = w4 / w3;
  const w4End = p5 ? p5.index : lastIdx;
  const highestSinceP3 = getHighestHigh(candles, p3.index, w4End);
  if (
    p4.price >= p1.price - EPS ||
    highestSinceP3.price >= p1.price - EPS ||
    w4 <= 0 ||
    w4Retrace < 0.08 ||
    w4Retrace > 0.62
  ) {
    return null;
  }

  if (seq.length === 5) {
    if (w3 < w1) return null;
    const postP4High = getHighestHigh(candles, p4.index, lastIdx);
    if (postP4High.price > p4.price + EPS) return null;

    const devLow = getLowestLow(candles, p4.index, lastIdx);
    const points: WavePoint[] = [
      { label: "0", index: p0.index, time: p0.time, price: p0.price },
      { label: "1", index: p1.index, time: p1.time, price: p1.price },
      { label: "2", index: p2.index, time: p2.time, price: p2.price },
      { label: "3", index: p3.index, time: p3.time, price: p3.price },
      {
        label: "4",
        index: p4.index,
        time: p4.time,
        price: p4.price,
        isDeveloping: p4.index >= lastIdx - 1 && devLow.index === p4.index,
      },
    ];

    const projectedPath: WaveProjectionPoint[] =
      devLow.index > p4.index && devLow.price < p4.price
        ? [
            { label: "4", time: p4.time, price: p4.price },
            { label: "5?", time: devLow.time, price: devLow.price },
          ]
        : [];

    const fibDownW5 = fmtWavePrice(Math.max(0.5, p4.price - w1), lastClose);
    const conf = Math.min(94, 79 + (w3Ext >= 1.382 ? 7 : 0));

    return {
      rankScore: conf + promBonus + 8,
      analysis: {
        trend: "BEARISH_IMPULSE",
        completionStatus: "DEVELOPING",
        degreeLabel,
        currentWave: "Penurunan Aktif Bearish Wave (5?)",
        confidence: conf,
        points,
        projectedPath,
        fibonacciTargets: [
          { label: "Target Bawah Bearish Wave 5 (W5 = W1)", price: fibDownW5 },
        ],
        invalidationLevel: p4.price,
        ruleChecks: [
          {
            ruleName: "Kardinal 1: Wave 2 < Origin Wave 0",
            passed: true,
            detail: `High Wave 2 (${p2.price}) di bawah pangkal ${p0.price}.`,
          },
          {
            ruleName: "Kardinal 2: Wave 3 Bukan Gelombang Terpendek",
            passed: true,
            detail: `Penurunan Wave 3 = ${w3Ext.toFixed(2)}x Wave 1.`,
          },
          {
            ruleName: "Kardinal 3: Wave 4 Tidak Overlap Low Wave 1",
            passed: true,
            detail: `High Wave 4 (${p4.price}) tertahan murni di bawah Low W1 (${p1.price}).`,
          },
        ],
        summary: `Pantulan Bearish Wave (4) tertahan di ${p4.price} (< Low W1 ${p1.price}); harga sedang menuntaskan gelombang turun Wave (5?) menuju area ${fibDownW5}.`,
      },
    };
  }

  if (!p5) return null;
  const w5 = p4.price - p5.price;
  if (w5 <= 0 || p5.price >= p3.price - EPS) return null;
  if (w3 < w1 && w3 < w5) return null;
  if (barsSinceEnd > 16) return null;

  const postP5Low = getLowestLow(candles, p5.index, lastIdx);
  if (postP5Low.price < p5.price - EPS) return null;
  const postP5High = getHighestHigh(candles, p5.index, lastIdx);
  if (postP5High.price >= p2.price - EPS) return null;

  const isStretching = p5.index >= lastIdx - 1;
  const points: WavePoint[] = [
    { label: "0", index: p0.index, time: p0.time, price: p0.price },
    { label: "1", index: p1.index, time: p1.time, price: p1.price },
    { label: "2", index: p2.index, time: p2.time, price: p2.price },
    { label: "3", index: p3.index, time: p3.time, price: p3.price },
    { label: "4", index: p4.index, time: p4.time, price: p4.price },
    {
      label: "5",
      index: p5.index,
      time: p5.time,
      price: p5.price,
      isDeveloping: isStretching,
    },
  ];

  const projectedPath: WaveProjectionPoint[] =
    !isStretching && postP5High.index > p5.index && postP5High.price > p5.price
      ? [
          { label: "5", time: p5.time, price: p5.price },
          { label: "A?", time: postP5High.time, price: postP5High.price },
        ]
      : [];

  const rebound382 = fmtWavePrice(
    p5.price + (p0.price - p5.price) * 0.382,
    lastClose
  );
  const conf = Math.min(95, 82 + (w3Ext >= 1.382 ? 7 : 0));

  return {
    rankScore: conf + promBonus + 10,
    analysis: {
      trend: "BEARISH_IMPULSE",
      completionStatus: isStretching ? "DEVELOPING" : "COMPLETED",
      degreeLabel,
      currentWave: isStretching
        ? "Akhir Penurunan Bearish Wave (5?)"
        : "Bearish 5-Wave Selesai (Potensi Rebound)",
      confidence: conf,
      points,
      projectedPath,
      fibonacciTargets: [
        { label: "Resisten Rebound Fib 38.2% Siklus", price: rebound382 },
        { label: "Resisten Puncak Wave 4", price: p4.price },
      ],
      invalidationLevel: p4.price,
      ruleChecks: [
        {
          ruleName: "Kardinal 1: Wave 2 < Origin Wave 0",
          passed: true,
          detail: `High Wave 2 (${p2.price}) < Origin (${p0.price}).`,
        },
        {
          ruleName: "Kardinal 2: Wave 3 Bukan Terpendek",
          passed: true,
          detail: `Penurunan Wave 3 mencapai ${w3Ext.toFixed(2)}x Wave 1.`,
        },
        {
          ruleName: "Kardinal 3: Wave 4 Tidak Overlap Low Wave 1",
          passed: true,
          detail: `High Wave 4 (${p4.price}) < Low Wave 1 (${p1.price}).`,
        },
      ],
      summary: `Siklus penurunan 5-gelombang tervalidasi penuh hingga ${p5.price}. Pantau tanda kelelahan jual untuk potensi pantulan teknis ke ${rebound382}.`,
    },
  };
}

/**
 * ============================================================================
 * EVALUATOR 3: STRUKTUR KOREKTIF KETAT ZIGZAG A-B-C (Frost & Prechter)
 * Wave B DILARANG melebihi titik pangkal Wave 0 (0.20 <= |B|/|A| <= 0.95)
 * sehingga tidak pernah ada koreksi Wave B yang melebihi Wave A!
 * ============================================================================
 */
function evaluateCorrectiveAbcSequence(
  candles: readonly Candle[],
  seq: readonly SwingPivot[]
): ScoredCandidate | null {
  if ((seq.length !== 3 && seq.length !== 4) || seq[0].kind !== "HIGH") {
    return null;
  }
  if (!validateAlternatingSequence(candles, seq)) return null;

  const lastIdx = candles.length - 1;
  const lastClose = candles[lastIdx].close;
  const [p0, pA, pB, pC] = seq;

  // Pangkal koreksi P0 tidak boleh ditembus ke atas oleh sumbu mana pun setelah pA!
  const postAHighest = getHighestHigh(candles, pA.index, lastIdx);
  if (postAHighest.price >= p0.price - EPS) return null;

  const wA = p0.price - pA.price;
  const wB = pB.price - pA.price;
  if (wA <= 0 || wB <= 0) return null;

  const bRetrace = wB / wA;
  // ATURAN ZIGZAG KETAT: Wave B wajib < 100% Wave A (20% s/d 95%)
  if (pB.price >= p0.price - EPS || bRetrace < 0.20 || bRetrace > 0.95) {
    return null;
  }

  const endPivot = seq[seq.length - 1];
  if (lastIdx - endPivot.index > 20) return null;

  const spanBars = lastIdx - p0.index;
  const degreeLabel = resolveDegreeLabel(spanBars);
  const promBonus = degreeProminenceBonus(spanBars, candles.length);

  // 3 Pivot: (0)-(A)-(B) Terkonfirmasi -> Sedang turun membentuk Wave (C?)
  if (seq.length === 3) {
    const postBHigh = getHighestHigh(candles, pB.index, lastIdx);
    if (postBHigh.price > pB.price + EPS) return null;

    const devLow = getLowestLow(candles, pB.index, lastIdx);
    if (devLow.index <= pB.index || lastClose >= pB.price) return null;

    const points: WavePoint[] = [
      { label: "0", index: p0.index, time: p0.time, price: p0.price },
      { label: "A", index: pA.index, time: pA.time, price: pA.price },
      { label: "B", index: pB.index, time: pB.time, price: pB.price },
    ];

    const projectedPath: WaveProjectionPoint[] = [
      { label: "B", time: pB.time, price: pB.price },
      { label: "C?", time: devLow.time, price: devLow.price },
    ];

    const fibEqualC = fmtWavePrice(Math.max(0.5, pB.price - wA), lastClose);
    const fibRebound = fmtWavePrice(fibEqualC + wA * 0.618, lastClose);

    return {
      rankScore: 73 + promBonus,
      analysis: {
        trend: "CORRECTION_ABC",
        completionStatus: "DEVELOPING",
        degreeLabel,
        currentWave: "Koreksi Aktif A-B-C (Wave C?)",
        confidence: 76,
        points,
        projectedPath,
        fibonacciTargets: [
          { label: "Target Kesetaraan Wave C = Wave A", price: fibEqualC },
          { label: "Resisten Pantulan Pasca-C (61.8%)", price: fibRebound },
        ],
        invalidationLevel: pB.price,
        ruleChecks: [
          {
            ruleName: "ZigZag Rule: Retracement Wave B < 100% Wave A",
            passed: true,
            detail: `Pantulan Wave B sebesar ${(bRetrace * 100).toFixed(1)}% tertahan di bawah pangkal ${p0.price}.`,
          },
          {
            ruleName: "Validasi Arah Wave C?",
            passed: true,
            detail: `Harga bergerak turun dari puncak B (${pB.price}) menuju target kesetaraan C = A.`,
          },
        ],
        summary: `Pantulan korektif Wave (B) tertahan ${(bRetrace * 100).toFixed(1)}% di ${pB.price} (< Origin ${p0.price}) dan harga sedang menyelesaikan penurunan Wave (C?) menuju ${fibEqualC}.`,
      },
    };
  }

  // 4 Pivot Lengkap: (0)-(A)-(B)-(C) di mana Wave C wajib menguji/menembus area rendah Wave A
  if (!pC) return null;
  const wC = pB.price - pC.price;
  const cVsA = wC / wA;
  // Jika pC jauh di atas pA, itu bukan C melainkan Higher Low (Wave 2 Bullish!) -> biarkan Evaluator 1 menangani
  if (wC <= 0 || pC.price > pA.price * 1.015 || cVsA < 0.618 || cVsA > 2.618) {
    return null;
  }

  const postCLow = getLowestLow(candles, pC.index, lastIdx);
  if (postCLow.price < pC.price - EPS) return null;

  const isStillFallingC = pC.index >= lastIdx - 1;
  const devHighAfterC = getHighestHigh(candles, pC.index, lastIdx);

  const points: WavePoint[] = [
    { label: "0", index: p0.index, time: p0.time, price: p0.price },
    { label: "A", index: pA.index, time: pA.time, price: pA.price },
    { label: "B", index: pB.index, time: pB.time, price: pB.price },
    {
      label: "C",
      index: pC.index,
      time: pC.time,
      price: pC.price,
      isDeveloping: isStillFallingC,
    },
  ];

  const projectedPath: WaveProjectionPoint[] =
    !isStillFallingC &&
    devHighAfterC.index > pC.index &&
    devHighAfterC.price > pC.price
      ? [
          { label: "C", time: pC.time, price: pC.price },
          { label: "1?", time: devHighAfterC.time, price: devHighAfterC.price },
        ]
      : [];

  const fibTargetRebound = fmtWavePrice(
    pC.price + (p0.price - pC.price) * 0.618,
    lastClose
  );
  const fibExt1618C = fmtWavePrice(
    Math.max(0.5, pB.price - wA * 1.618),
    lastClose
  );

  let conf = 78;
  if (bRetrace >= 0.382 && bRetrace <= 0.786) conf += 5;
  if (cVsA >= 0.85 && cVsA <= 1.65) conf += 5;

  return {
    rankScore: conf + promBonus + 2,
    analysis: {
      trend: "CORRECTION_ABC",
      completionStatus: isStillFallingC ? "DEVELOPING" : "COMPLETED",
      degreeLabel,
      currentWave: isStillFallingC
        ? "Penyelesaian Wave (C?)"
        : lastClose > pB.price
          ? "Koreksi A-B-C Selesai (Breakout Awal W1)"
          : "Akhir Koreksi A-B-C (Uji Support C)",
      confidence: Math.min(90, conf),
      points,
      projectedPath,
      fibonacciTargets: isStillFallingC
        ? [
            { label: "Ekstensi Bawah Wave C (1.618x A)", price: fibExt1618C },
            { label: "Target Rebound Fib 61.8%", price: fibTargetRebound },
          ]
        : [
            { label: "Target Pemulihan Fib 61.8% Siklus", price: fibTargetRebound },
            { label: "Konfirmasi Breakout Puncak Wave B", price: pB.price },
          ],
      invalidationLevel: pC.price,
      ruleChecks: [
        {
          ruleName: "ZigZag Rule: Wave B < Origin Wave 0",
          passed: true,
          detail: `Wave B memantul ${(bRetrace * 100).toFixed(1)}% dari Wave A (${pB.price} < ${p0.price}).`,
        },
        {
          ruleName: "Proporsi Fibonacci Wave C terhadap Wave A",
          passed: true,
          detail: `Panjang Wave C = ${cVsA.toFixed(2)}x Wave A dengan ujung C di ${pC.price}.`,
        },
      ],
      summary: isStillFallingC
        ? `Struktur korektif 3-gelombang (A-B-C) sedang menguji dasar Wave (C?) di ${pC.price} (${cVsA.toFixed(2)}x Wave A).`
        : `Koreksi 3-gelombang ZigZag (A-B-C) terkonfirmasi proporsional hingga ${pC.price}. Bertahan di atas ${pC.price} membuka peluang siklus impuls baru menuju ${fibTargetRebound}.`,
    },
  };
}

/**
 * ============================================================================
 * FALLBACK EKSTREMUM PASTI-VALID (Guaranteed Zero-Breach Major Swing Anchor):
 * Mengunci titik (0) pada Ekstremum Global terendah/tertinggi yang tidak pernah
 * tertembus hingga candle terakhir, sehingga secara matematis MUSTAHIL terjadi
 * gelombang koreksi yang melebihi gelombang sebelumnya!
 * ============================================================================
 */
function buildGuaranteedValidMajorSwing(
  candles: readonly Candle[]
): ElliottWaveAnalysis {
  const lastIdx = candles.length - 1;
  const lastClose = candles[lastIdx].close;
  const searchStart = Math.max(0, candles.length - 95);

  const majorLow = getLowestLow(candles, searchStart, lastIdx);
  const majorHigh = getHighestHigh(candles, searchStart, lastIdx);
  const degreeLabel = resolveDegreeLabel(
    lastIdx - Math.min(majorLow.index, majorHigh.index)
  );

  // KASUS 1: Lembah Utama terjadi lebih dulu daripada Puncak Utama -> Siklus Awal Bullish (0)->(1)->[2?]
  if (majorLow.index < majorHigh.index) {
    const p1 = getHighestHigh(candles, majorLow.index, lastIdx);
    const w1 = Math.max(EPS, p1.price - majorLow.price);
    const isP1AtEnd = p1.index >= lastIdx - 1;
    const devLow = getLowestLow(candles, p1.index, lastIdx);
    const retracePct = ((p1.price - devLow.price) / w1) * 100;

    const points: WavePoint[] = [
      {
        label: "0",
        index: majorLow.index,
        time: majorLow.time,
        price: majorLow.price,
      },
      {
        label: "1",
        index: p1.index,
        time: p1.time,
        price: p1.price,
        isDeveloping: isP1AtEnd,
      },
    ];

    const projectedPath: WaveProjectionPoint[] =
      !isP1AtEnd && devLow.index > p1.index && devLow.price < p1.price
        ? [
            { label: "1", time: p1.time, price: p1.price },
            { label: "2?", time: devLow.time, price: devLow.price },
          ]
        : [];

    const fibRetrace618 = fmtWavePrice(p1.price - w1 * 0.618, lastClose);
    const fibTargetW3 = fmtWavePrice(
      (projectedPath.length > 0 ? devLow.price : fibRetrace618) + w1 * 1.618,
      lastClose
    );

    return {
      trend: "FORMING",
      completionStatus: "DEVELOPING",
      degreeLabel,
      currentWave: isP1AtEnd
        ? "Pembentukan Impuls Awal Wave (1?)"
        : "Koreksi Awal Wave (2?) Di Atas Pangkal (0)",
      confidence: 68,
      points,
      projectedPath,
      fibonacciTargets: [
        { label: "Proyeksi Ekstensi Wave 3 (1.618x W1)", price: fibTargetW3 },
        { label: "Batas Retrace Golden Ratio W2 (61.8%)", price: fibRetrace618 },
      ],
      invalidationLevel: majorLow.price,
      ruleChecks: [
        {
          ruleName: "Kardinal 1: Koreksi Wave 2? < 100% Wave 1",
          passed: true,
          detail: isP1AtEnd
            ? `Wave (1?) masih berekspansi dari pangkal ekstremum ${majorLow.price}.`
            : `Retracement berjalan Wave (2?) sebesar ${retracePct.toFixed(1)}% (${devLow.price} > Origin ${majorLow.price}).`,
        },
      ],
      summary: isP1AtEnd
        ? `Harga sedang membangun ayunan impulsif awal Wave (1?) dari pangkal terendah ${majorLow.price}. Tunggu pembentukan Higher Low Wave (2) untuk proyeksi penuh.`
        : `Pasca ayunan Wave (1) di ${p1.price}, harga sedang mengalami koreksi sehat Wave (2?) sebesar ${retracePct.toFixed(1)}% di atas pangkal ${majorLow.price}.`,
    };
  }

  // KASUS 2: Puncak Utama terjadi lebih dulu daripada Lembah Utama -> Siklus Awal Korektif / Turun (0)->(A)->[B?]
  const pA = getLowestLow(candles, majorHigh.index, lastIdx);
  const wA = Math.max(EPS, majorHigh.price - pA.price);
  const isPaAtEnd = pA.index >= lastIdx - 1;
  const devHigh = getHighestHigh(candles, pA.index, lastIdx);
  const bRetracePct = ((devHigh.price - pA.price) / wA) * 100;

  const points: WavePoint[] = [
    {
      label: "0",
      index: majorHigh.index,
      time: majorHigh.time,
      price: majorHigh.price,
    },
    {
      label: "A",
      index: pA.index,
      time: pA.time,
      price: pA.price,
      isDeveloping: isPaAtEnd,
    },
  ];

  const projectedPath: WaveProjectionPoint[] =
    !isPaAtEnd && devHigh.index > pA.index && devHigh.price > pA.price
      ? [
          { label: "A", time: pA.time, price: pA.price },
          { label: "B?", time: devHigh.time, price: devHigh.price },
        ]
      : [];

  const fibB618 = fmtWavePrice(pA.price + wA * 0.618, lastClose);
  const fibTargetC = fmtWavePrice(
    Math.max(0.5, (projectedPath.length > 0 ? devHigh.price : fibB618) - wA),
    lastClose
  );

  return {
    trend: "FORMING",
    completionStatus: "DEVELOPING",
    degreeLabel,
    currentWave: isPaAtEnd
      ? "Ayunan Turun Awal Wave (A?)"
      : "Pantulan Korektif Awal Wave (B?)",
    confidence: 66,
    points,
    projectedPath,
    fibonacciTargets: [
      { label: "Resisten Pantulan Fib 61.8% (Wave B)", price: fibB618 },
      { label: "Proyeksi Kesetaraan Bawah (Wave C = A)", price: fibTargetC },
    ],
    invalidationLevel: majorHigh.price,
    ruleChecks: [
      {
        ruleName: "Aturan Korektif: Pantulan Wave B? < Origin Wave 0",
        passed: true,
        detail: isPaAtEnd
          ? `Gelombang turun awal dari puncak ekstremum ${majorHigh.price} belum selesai memantul.`
          : `Pantulan berjalan Wave (B?) sebesar ${bRetracePct.toFixed(1)}% (${devHigh.price} < Origin ${majorHigh.price}).`,
      },
    ],
    summary: isPaAtEnd
      ? `Harga berada pada ayunan koreksi awal Wave (A?) dari puncak ${majorHigh.price}; tunggu konfirmasi pantulan Wave (B) sebelum menentukan skenario lanjutan.`
      : `Harga memantul terbatas sebesar ${bRetracePct.toFixed(1)}% pada fase Wave (B?) di bawah pangkal ${majorHigh.price}.`,
  };
}

/**
 * Mesin Kuantitatif Elliott Wave Multi-Skala (Standar CMT / Frost & Prechter / Neely):
 * - Memindai 6 skala deviasi ZigZag (Minute s/d Intermediate Degree)
 * - Memvalidasi 100% sumbu High/Low intrabar terhadap 3 Aturan Kardinal Mutlak
 * - Memisahkan secara tegas Gelombang Selesai (Confirmed) vs Gelombang Berjalan (Developing/Projected)
 */
export function analyzeElliottWave(
  candles: readonly Candle[],
  atr14Aligned: readonly (number | null)[],
  sensitivityMultiplier = 1.0
): ElliottWaveAnalysis {
  if (candles.length < 35) {
    return {
      trend: "FORMING",
      completionStatus: "DEVELOPING",
      currentWave: "Data belum cukup",
      confidence: 30,
      points: [],
      projectedPath: [],
      fibonacciTargets: [],
      invalidationLevel: null,
      ruleChecks: [],
      summary:
        "Membutuhkan minimal 35 bar perdagangan untuk memetakan struktur Elliott Wave.",
    };
  }

  let atrPctSum = 0;
  let atrCount = 0;
  for (let i = Math.max(0, candles.length - 45); i < candles.length; i++) {
    const atr = atr14Aligned[i];
    if (atr !== null && candles[i].close > 0) {
      atrPctSum += (atr / candles[i].close) * 100;
      atrCount++;
    }
  }
  const avgAtrPct = atrCount > 0 ? atrPctSum / atrCount : 2.2;
  const baseDeviation = Math.min(
    11.0,
    Math.max(2.2, avgAtrPct * 2.0 * sensitivityMultiplier)
  );

  let bestCandidate: ScoredCandidate | null = null;

  const registerCandidate = (cand: ScoredCandidate | null) => {
    if (!cand) return;
    if (!bestCandidate || cand.rankScore > bestCandidate.rankScore) {
      bestCandidate = cand;
    }
  };

  // Multi-Scale Degree Scan (6 tingkat sensitivitas dari sub-gelombang hingga struktur mayor)
  for (const mult of [0.55, 0.75, 1.0, 1.3, 1.65, 2.1]) {
    const dev = Math.min(18.0, Math.max(1.5, baseDeviation * mult));
    const pivots = extractZigZagPivots(candles, dev);
    if (pivots.length < 3) continue;

    const minStart = Math.max(0, pivots.length - 9);
    for (let start = minStart; start <= pivots.length - 3; start++) {
      for (const len of [6, 5, 4, 3]) {
        if (start + len > pivots.length) continue;
        const slice = pivots.slice(start, start + len);

        registerCandidate(evaluateBullishImpulseSequence(candles, slice));
        registerCandidate(evaluateBearishImpulseSequence(candles, slice));
        if (len === 4 || len === 3) {
          registerCandidate(evaluateCorrectiveAbcSequence(candles, slice));
        }
      }
    }
  }

  if (bestCandidate !== null) {
    return (bestCandidate as ScoredCandidate).analysis;
  }

  return buildGuaranteedValidMajorSwing(candles);
}
