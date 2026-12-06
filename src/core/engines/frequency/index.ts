import type { Candle } from "@/core/types/market";
import type {
  FrequencyAnalysis,
  FrequencyFootprint,
  FrequencyPoint,
} from "@/core/types/technical";

/**
 * Menghitung Rata-rata (Mean) & Simpangan Baku Sampel Terkoreksi Bessel (N - 1)
 * secara kausal pada jendela [start, end] — Bebas 100% dari Look-Ahead Bias!
 */
function computeCausalMeanStd(
  values: readonly number[],
  endIdx: number,
  windowSize: number
): { mean: number; std: number } {
  const start = Math.max(0, endIdx - windowSize + 1);
  const count = endIdx - start + 1;
  if (count <= 1) {
    return { mean: values[endIdx] ?? 0, std: 1 };
  }

  let sum = 0;
  for (let i = start; i <= endIdx; i++) {
    sum += values[i];
  }
  const mean = sum / count;

  let sqDiffSum = 0;
  for (let i = start; i <= endIdx; i++) {
    const d = values[i] - mean;
    sqDiffSum += d * d;
  }
  // Koreksi Bessel (count - 1) untuk unbiased sample variance
  const variance = sqDiffSum / (count - 1);
  const std = Math.sqrt(variance);
  return { mean, std };
}

/**
 * Mesin Mikrostruktur Frekuensi & Ukuran Transaksi (Stealth Trading & Trade-Size Analysis):
 * Berlandaskan literatur:
 * - Barclay & Warner (1993, Journal of Financial Economics) & Chakravarty (2001): Stealth Trading Hypothesis
 *   (institusi memecah order besar menjadi order menengah berulang sehingga frekuensi naik secara abnormal).
 * - Barber, Odean, & Zhu (2009, Review of Financial Studies): Small-trade retail crowd vs Large block trades.
 * Menggunakan Causal Rolling Z-Score (Z_freq dan Z_tradeSize) tanpa kebocoran data masa depan (Zero Look-Ahead Bias).
 */
export function analyzeFrequency(
  candles: readonly Candle[],
  maPeriod = 20,
  lotSize = 100
): FrequencyAnalysis {
  const n = candles.length;
  if (n === 0) {
    return {
      latestFrequency: 0,
      avgFrequency: 0,
      latestSpikeRatio: 1,
      latestAvgLotPerTx: 0,
      baselineAvgLotPerTx: 0,
      latestAnalyzerScore: 0,
      footprint: "NORMAL_FLOW",
      spikeCountRecent: 0,
      series: [],
      summary: "Data frekuensi belum tersedia.",
    };
  }

  const unitDiv = Math.max(1, lotSize);
  const freqs = candles.map((c) =>
    Math.max(1, Math.round(c.frequency ?? c.volume / 4500))
  );
  const lots = candles.map((c) => Math.max(1, Math.round(c.volume / unitDiv)));
  const avgLotsPerTx = candles.map((_, i) => lots[i] / freqs[i]);

  const effectiveWindow = Math.min(maPeriod, Math.max(5, n));
  const series: FrequencyPoint[] = [];
  let spikeCountRecent = 0;

  let lastBaselineFreq = freqs[n - 1];
  let lastBaselineLotTx = avgLotsPerTx[n - 1];
  let lastFreqZ = 0;
  let lastSizeZ = 0;

  for (let i = 0; i < n; i++) {
    // Gunakan baseline sebelum bar i (atau termasuk window kausal s/d i-1 bila tersedia) agar spike hari H tidak mendistorsi rata-ratanya sendiri
    const refEnd = i >= 4 ? i - 1 : i;
    const freqStats = computeCausalMeanStd(freqs, refEnd, effectiveWindow);
    const sizeStats = computeCausalMeanStd(avgLotsPerTx, refEnd, effectiveWindow);

    const safeFreqMean = Math.max(1, freqStats.mean);
    const safeFreqStd = Math.max(safeFreqMean * 0.08, freqStats.std);
    const safeSizeMean = Math.max(0.5, sizeStats.mean);
    const safeSizeStd = Math.max(safeSizeMean * 0.08, sizeStats.std);

    const zFreq = (freqs[i] - safeFreqMean) / safeFreqStd;
    const zSize = (avgLotsPerTx[i] - safeSizeMean) / safeSizeStd;
    const spikeRatio = Number((freqs[i] / safeFreqMean).toFixed(2));
    const lotPerTx = Number(avgLotsPerTx[i].toFixed(1));

    // Pemetaan Z-Score kausal ke skala [0, 100]: Z = 0 -> 35, Z = +2.0 sigma (97.7% persentil) -> 75, Z >= +3.0 sigma -> 90+
    const analyzerScore = Math.max(
      5,
      Math.min(99, Math.round(35 + 20 * zFreq))
    );

    if (i >= Math.max(0, n - 15) && (zFreq >= 1.8 || spikeRatio >= 1.75)) {
      spikeCountRecent++;
    }

    if (i === n - 1) {
      lastBaselineFreq = Math.round(safeFreqMean);
      lastBaselineLotTx = Number(safeSizeMean.toFixed(1));
      lastFreqZ = zFreq;
      lastSizeZ = zSize;
    }

    series.push({
      time: candles[i].time,
      frequency: freqs[i],
      avgLotPerTx: lotPerTx,
      spikeRatio,
      analyzerScore,
    });
  }

  const lastPoint = series[n - 1];
  const lotRatio = lastPoint.avgLotPerTx / Math.max(0.5, lastBaselineLotTx);

  let footprint: FrequencyFootprint = "NORMAL_FLOW";
  let summary: string;

  if (lastFreqZ >= 1.8 || lastPoint.spikeRatio >= 1.75) {
    if (lotRatio < 0.78 || lastSizeZ <= -1.0) {
      footprint = "RETAIL_CHURN";
      summary = `Anomali frekuensi +${lastFreqZ.toFixed(1)}σ (${lastPoint.spikeRatio}x rata-rata), namun ukuran transaksi menyusut ke ${lastPoint.avgLotPerTx} Lot/Tx (baseline ${lastBaselineLotTx} Lot/Tx). Pola partisipasi ritel padat / churning.`;
    } else {
      footprint = "BANDAR_SPLIT_SPIKE";
      summary = `Anomali frekuensi signifikan +${lastFreqZ.toFixed(1)}σ (${lastPoint.spikeRatio}x rata-rata, Skor ${lastPoint.analyzerScore}/100) dengan ukuran order terjaga ${lastPoint.avgLotPerTx} Lot/Tx. Sesuai hipotesis Stealth Order-Splitting institusi.`;
    }
  } else if (lastSizeZ >= 1.5 || lotRatio >= 1.32) {
    footprint = "INSTITUTIONAL_BLOCK";
    summary = `Ekspansi ukuran transaksi +${lastSizeZ.toFixed(1)}σ ke ${lastPoint.avgLotPerTx} Lot/Tx (baseline ${lastBaselineLotTx} Lot/Tx) tanpa keramaian frekuensi ritel. Jejak eksekusi blok institusional.`;
  } else {
    footprint = "NORMAL_FLOW";
    summary = `Frekuensi harian ${lastPoint.frequency.toLocaleString("id-ID")}x (Z = ${lastFreqZ >= 0 ? "+" : ""}${lastFreqZ.toFixed(1)}σ) dengan ukuran rata-rata ${lastPoint.avgLotPerTx} Lot/Tx berada dalam rentang ekuilibrium historis (${lastBaselineLotTx} Lot/Tx).`;
  }

  return {
    latestFrequency: lastPoint.frequency,
    avgFrequency: lastBaselineFreq,
    latestSpikeRatio: lastPoint.spikeRatio,
    latestAvgLotPerTx: lastPoint.avgLotPerTx,
    baselineAvgLotPerTx: lastBaselineLotTx,
    latestAnalyzerScore: lastPoint.analyzerScore,
    footprint,
    spikeCountRecent,
    series,
    summary,
  };
}
