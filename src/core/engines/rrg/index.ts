import type { Candle } from "@/core/types/market";
import type {
  RrgConclusion,
  RrgEntityLine,
  RrgQuadrant,
  RrgTrailPoint,
} from "@/core/types/technical";
import { computeEMAAligned, computeSMAAligned } from "../indicators";

function causalRmsDeviation(
  diffs: readonly number[],
  endIdx: number,
  windowSize: number
): number {
  const start = Math.max(0, endIdx - windowSize + 1);
  const count = endIdx - start + 1;
  if (count <= 1) return 1;

  let sq = 0;
  for (let i = start; i <= endIdx; i++) {
    sq += diffs[i] * diffs[i];
  }
  return Math.sqrt(sq / count);
}

export function classifyRrgQuadrant(
  rsRatio: number,
  rsMomentum: number
): RrgQuadrant {
  if (rsRatio >= 100 && rsMomentum >= 100) return "LEADING";
  if (rsRatio >= 100 && rsMomentum < 100) return "WEAKENING";
  if (rsRatio < 100 && rsMomentum < 100) return "LAGGING";
  return "IMPROVING";
}

/**
 * Mesin Relative Rotation Graph (RRG — "Grafik Cacing" 4 Kuadran):
 * Mengacu pada dinamika fase searah jarum jam Julius de Kempenaer (RRG Research / CMT Level III):
 * 1. Relative Strength (RS_t) = 100 * (Asset_t / Benchmark_t).
 * 2. JdK RS-Ratio (Sumbu X, pusat 100.0): Jarak ternormalisasi RS_t terhadap Moving Average-nya
 *    yang dihaluskan dengan EMA -> RS-Ratio > 100 berarti tren relatif mengungguli benchmark.
 * 3. JdK RS-Momentum (Sumbu Y, pusat 100.0): Laju perubahan (deviasi RS-Ratio terhadap EMA-nya sendiri,
 *    berpusat murni pada titik balik nol = 100.0) -> RS-Momentum > 100 berarti RS-Ratio sedang menanjak,
 *    menghasilkan siklus searah jarum jam: IMPROVING -> LEADING -> WEAKENING -> LAGGING.
 */
export function computeRrgEntityLine(params: {
  readonly id: string;
  readonly name: string;
  readonly group: string;
  readonly isSyariah?: boolean;
  readonly indices?: readonly string[];
  readonly assetCandles: readonly Candle[];
  readonly benchmarkCandles: readonly Candle[];
  readonly lookbackWindow?: number;
  readonly tailPoints?: number;
  readonly tailStepBars?: number;
}): RrgEntityLine | null {
  const {
    id,
    name,
    group,
    isSyariah,
    indices,
    assetCandles,
    benchmarkCandles,
    lookbackWindow = 20,
    tailPoints = 6,
    tailStepBars = 3,
  } = params;

  const benchMap = new Map<string, number>();
  for (const b of benchmarkCandles) {
    if (b.close > 0) benchMap.set(b.time, b.close);
  }

  const alignedTimes: string[] = [];
  const alignedAsset: number[] = [];
  const rawRs: number[] = [];

  for (const c of assetCandles) {
    const bClose = benchMap.get(c.time);
    if (bClose !== undefined && bClose > 0 && c.close > 0) {
      alignedTimes.push(c.time);
      alignedAsset.push(c.close);
      rawRs.push((c.close / bClose) * 100);
    }
  }

  const n = rawRs.length;
  if (n < 25) return null;

  const win = Math.min(lookbackWindow, Math.floor(n / 2));

  // 1. JdK RS-Ratio: deviasi proporsional rawRs terhadap SMA(win), dihaluskan EMA(5) lalu dinormalisasi kausal
  const smaRs = computeSMAAligned(rawRs, win);
  const relDiffRs: number[] = rawRs.map((val, i) => {
    const base = smaRs[i] ?? val;
    return base > 0 ? ((val - base) / base) * 100 : 0;
  });

  const smoothRelDiff = computeEMAAligned(relDiffRs, 5);
  const smoothRatioRaw: number[] = relDiffRs.map(
    (d, i) => smoothRelDiff[i] ?? d
  );

  const volWindow = Math.max(win * 2, 30);
  const rsRatioSeries: number[] = smoothRatioRaw.map((s, i) => {
    const scale = Math.max(
      0.4,
      causalRmsDeviation(smoothRatioRaw, i, volWindow)
    );
    return 100 + (s / scale) * 2.2;
  });

  // 2. JdK RS-Momentum: laju perubahan (velocity) murni dari smoothRatioRaw terhadap EMA pendeknya
  // Dihitung sebelum pembagian volatilitas agar kemiringan naik murni bebas distorsi kompresi penyebut RMS
  const momPeriod = Math.max(5, Math.round(win * 0.45));
  const emaRatioRef = computeEMAAligned(smoothRatioRaw, momPeriod);
  const rawVel: number[] = smoothRatioRaw.map((s, i) => {
    const ref = emaRatioRef[i] ?? s;
    return s - ref;
  });

  const smoothVelRaw = computeEMAAligned(rawVel, 3);
  const rsMomentumSeries: number[] = rawVel.map((v, i) => {
    const sv = smoothVelRaw[i] ?? v;
    const scale = Math.max(0.15, causalRmsDeviation(rawVel, i, volWindow));
    return 100 + (sv / scale) * 2.2;
  });

  // 3. Bangun Ekor Rotasi ("Cacing")
  const trail: RrgTrailPoint[] = [];
  for (let step = tailPoints - 1; step >= 0; step--) {
    const idx = n - 1 - step * tailStepBars;
    if (idx >= 0) {
      trail.push({
        time: alignedTimes[idx],
        rsRatio: Number(rsRatioSeries[idx].toFixed(2)),
        rsMomentum: Number(rsMomentumSeries[idx].toFixed(2)),
      });
    }
  }

  const head = trail[trail.length - 1];
  const currentQuadrant = classifyRrgQuadrant(head.rsRatio, head.rsMomentum);

  const startPriceIdx = Math.max(0, n - 1 - (tailPoints - 1) * tailStepBars);
  const startPrice = alignedAsset[startPriceIdx];
  const endPrice = alignedAsset[n - 1];
  const returnChangePct =
    startPrice > 0
      ? Number((((endPrice - startPrice) / startPrice) * 100).toFixed(2))
      : 0;

  const rrgStrengthScore = Number(
    ((head.rsRatio - 100) * 0.62 + (head.rsMomentum - 100) * 0.38).toFixed(2)
  );

  return {
    id,
    name,
    group,
    isSyariah,
    indices,
    currentQuadrant,
    rsRatio: head.rsRatio,
    rsMomentum: head.rsMomentum,
    returnChangePct,
    rrgStrengthScore,
    trail,
  };
}

export function buildSectorCompositeCandles(
  constituents: readonly (readonly Candle[])[]
): Candle[] {
  if (constituents.length === 0) return [];

  const baseDates = constituents[0].map((c) => c.time);
  const returnMaps = constituents.map((series) => {
    const map = new Map<string, number>();
    for (let i = 1; i < series.length; i++) {
      const prev = series[i - 1].close;
      if (prev > 0) {
        map.set(series[i].time, (series[i].close - prev) / prev);
      }
    }
    return map;
  });

  const composite: Candle[] = [];
  let indexLevel = 1000;

  for (let i = 0; i < baseDates.length; i++) {
    const date = baseDates[i];
    if (i > 0) {
      let retSum = 0;
      let cnt = 0;
      for (const rMap of returnMaps) {
        const r = rMap.get(date);
        if (r !== undefined) {
          retSum += r;
          cnt++;
        }
      }
      const avgRet = cnt > 0 ? retSum / cnt : 0;
      indexLevel = indexLevel * (1 + avgRet);
    }

    const rounded = Number(indexLevel.toFixed(2));
    composite.push({
      time: date,
      open: rounded,
      high: rounded,
      low: rounded,
      close: rounded,
      volume: 0,
    });
  }

  return composite;
}

export function summarizeRrgConclusion(
  lines: readonly RrgEntityLine[],
  entityNoun: "Sektor" | "Saham" = "Sektor"
): RrgConclusion {
  if (lines.length === 0) {
    return {
      headline: "Belum ada data rotasi yang cukup pada filter ini.",
      rotationRegime: "Netral",
      sweetSpotItems: [],
      leadingItems: [],
      profitTakingItems: [],
      avoidLaggingItems: [],
      actionableTakeaway: "Pilih cakupan indeks atau sektor lain untuk melihat peta rotasi.",
    };
  }

  const labelOf = (item: RrgEntityLine) =>
    entityNoun === "Sektor" ? item.name : item.id;

  const leading = lines.filter((l) => l.currentQuadrant === "LEADING");
  const improving = lines.filter((l) => l.currentQuadrant === "IMPROVING");
  const weakening = lines.filter((l) => l.currentQuadrant === "WEAKENING");
  const lagging = lines.filter((l) => l.currentQuadrant === "LAGGING");

  const accelerating = lines.filter((l) => {
    if (l.trail.length < 2) return false;
    const prev = l.trail[l.trail.length - 2];
    const curr = l.trail[l.trail.length - 1];
    return curr.rsRatio > prev.rsRatio && curr.rsMomentum >= prev.rsMomentum;
  });

  const bullishRatio = (leading.length + improving.length) / lines.length;
  let rotationRegime: string;
  if (bullishRatio >= 0.6) {
    rotationRegime = "Partisipasi Luas (Broad Risk-On)";
  } else if (bullishRatio >= 0.38) {
    rotationRegime = "Rotasi Selektif (Selective Leadership)";
  } else {
    rotationRegime = "Defensif / Konsentrasi Sempit";
  }

  const leadNames = leading.slice(0, 3).map(labelOf);
  const impNames = improving.slice(0, 3).map(labelOf);
  const weakNames = weakening.slice(0, 3).map(labelOf);
  const lagNames = lagging.slice(0, 3).map(labelOf);

  let headline: string;
  if (leadNames.length > 0 && impNames.length > 0) {
    headline = `Arus dana saat ini dipimpin oleh ${leadNames.join(", ")} (Leading), sementara ${impNames.join(", ")} mulai bangkit dari bawah (Improving).`;
  } else if (leadNames.length > 0) {
    headline = `Kepemimpinan relatif terhadap indeks acuan terpusat pada ${leadNames.join(", ")}.`;
  } else if (impNames.length > 0) {
    headline = `Belum ada pemimpin dominan, namun ${impNames.join(", ")} mulai menunjukkan pembalikan momentum awal (Improving).`;
  } else {
    headline = `Mayoritas ${entityNoun.toLowerCase()} sedang melemah relatif terhadap indeks acuan; utamakan seleksi ketat.`;
  }

  const accelLabel =
    accelerating.length > 0
      ? ` Ekor rotasi paling agresif mengarah ke kanan-atas terlihat pada ${accelerating
          .slice(0, 2)
          .map(labelOf)
          .join(" & ")}.`
      : "";

  const actionableTakeaway =
    impNames.length > 0 || leadNames.length > 0
      ? `Fokuskan pencarian peluang beli pada ${entityNoun.toLowerCase()} di kuadran Leading (${
          leadNames.join(", ") || "—"
        }) saat koreksi sehat, atau curi start awal di kuadran Improving (${
          impNames.join(", ") || "—"
        }).${
          weakNames.length > 0
            ? ` Waspadai aksi ambil untung pada ${weakNames.join(", ")} yang mulai melambat di Weakening.`
            : ""
        }${accelLabel}`
      : `Tunggu hingga ekor rotasi di kuadran Lagging mulai membelok naik menembus garis horizontal 100 menuju Improving sebelum melakukan akumulasi besar.`;

  return {
    headline,
    rotationRegime,
    sweetSpotItems: impNames,
    leadingItems: leadNames,
    profitTakingItems: weakNames,
    avoidLaggingItems: lagNames,
    actionableTakeaway,
  };
}
