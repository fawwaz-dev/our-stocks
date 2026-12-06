import type { Candle } from "@/core/types/market";
import type {
  VpvrAnalysis,
  VpvrBin,
  VpvrNodeKind,
  VpvrPositionStatus,
} from "@/core/types/technical";

/**
 * Mesin Volume Profile Visible Range (VPVR) Standar Institusional:
 * Berlandaskan Auction Market Theory — J. Peter Steidlmayer (1985, CBOT Market Profile)
 * & James Dalton (1990, Mind Over Markets), ditambah pemisahan Buy/Sell Volume berbasis
 * Bulk Volume Classification / Close-Location Value (Easley, López de Prado, & O'Hara, 2012).
 *
 * Fitur Matematis:
 * 1. Konservasi Volume 100%: Volume tiap bar didistribusikan secara proporsional ke seluruh bin harga
 *    yang beririsan dengan rentang [Low, High] dengan bobot puncak di Typical Price (H + L + 2C)/4.
 * 2. Point of Control (POC): Bin dengan akumulasi volume tertinggi (Fair Value Magnet).
 * 3. Value Area 70% (1-Sigma Normal Distribution): Dihitung menggunakan algoritma ekspansi dua-langkah
 *    Steidlmayer (CBOT Two-Step Expansion) dari POC hingga mencakup >= 70% total volume.
 * 4. Deteksi High Volume Node (HVN — Acceptance) & Low Volume Node (LVN — Liquidity Vacuum).
 */
export function analyzeVpvr(
  candles: readonly Candle[],
  numBins = 24,
  lotSize = 100
): VpvrAnalysis {
  if (candles.length === 0) {
    return {
      pocPrice: 0,
      vahPrice: 0,
      valPrice: 0,
      valueAreaVolumePercent: 0,
      positionStatus: "INSIDE_VA_UPPER",
      nearestHvnSupport: null,
      nearestLvnVacuum: null,
      bins: [],
    };
  }

  let minLow = Infinity;
  let maxHigh = -Infinity;
  let hasDecimalPrices = false;
  for (const c of candles) {
    if (c.low < minLow) minLow = c.low;
    if (c.high > maxHigh) maxHigh = c.high;
    if (Math.abs(c.close - Math.round(c.close)) > 1e-4) {
      hasDecimalPrices = true;
    }
  }

  const useCents = hasDecimalPrices || lotSize === 1;
  const roundP = (v: number) =>
    useCents ? Number(v.toFixed(2)) : Math.round(v);

  const lastClose = candles[candles.length - 1].close;
  if (maxHigh <= minLow) {
    return {
      pocPrice: lastClose,
      vahPrice: lastClose,
      valPrice: lastClose,
      valueAreaVolumePercent: 100,
      positionStatus: "INSIDE_VA_UPPER",
      nearestHvnSupport: lastClose,
      nearestLvnVacuum: null,
      bins: [
        {
          priceLow: lastClose,
          priceHigh: lastClose,
          priceCenter: lastClose,
          totalLot: candles.reduce(
            (s, c) => s + Math.round(c.volume / Math.max(1, lotSize)),
            0
          ),
          buyLot: 0,
          sellLot: 0,
          normalizedWidth: 1,
          inValueArea: true,
          kind: "POC",
        },
      ],
    };
  }

  const binCount = Math.max(8, numBins);
  const binStep = (maxHigh - minLow) / binCount;

  const rawTotal = new Array<number>(binCount).fill(0);
  const rawBuy = new Array<number>(binCount).fill(0);
  const rawSell = new Array<number>(binCount).fill(0);

  // 1. Alokasi Volume Beririsan [Low, High] berbobot Typical Price
  for (const c of candles) {
    const candleLot = Math.max(0, c.volume / Math.max(1, lotSize));
    if (candleLot === 0) continue;

    // Close-Location Value dalam [0, 1] sebagai proksi rasio agresor beli vs jual (BVC)
    const buyShare =
      c.high > c.low ? (c.close - c.low) / (c.high - c.low) : 0.5;
    const typicalPrice = (c.high + c.low + 2 * c.close) / 4;

    const firstBin = Math.max(
      0,
      Math.min(binCount - 1, Math.floor((c.low - minLow) / binStep))
    );
    const lastBin = Math.max(
      0,
      Math.min(binCount - 1, Math.floor((c.high - minLow) / binStep))
    );

    if (firstBin === lastBin) {
      rawTotal[firstBin] += candleLot;
      rawBuy[firstBin] += candleLot * buyShare;
      rawSell[firstBin] += candleLot * (1 - buyShare);
      continue;
    }

    const weights: number[] = [];
    let weightSum = 0;

    for (let b = firstBin; b <= lastBin; b++) {
      const bLow = minLow + b * binStep;
      const bHigh = bLow + binStep;
      const bCenter = (bLow + bHigh) / 2;

      const overlap = Math.max(0, Math.min(c.high, bHigh) - Math.max(c.low, bLow));
      const distFactor = 1 / (1 + Math.abs(bCenter - typicalPrice) / binStep);
      const w = overlap * (0.5 + distFactor);
      weights.push(w);
      weightSum += w;
    }

    if (weightSum <= 0) continue;
    for (let idx = 0; idx < weights.length; idx++) {
      const b = firstBin + idx;
      const alloc = candleLot * (weights[idx] / weightSum);
      rawTotal[b] += alloc;
      rawBuy[b] += alloc * buyShare;
      rawSell[b] += alloc * (1 - buyShare);
    }
  }

  // 2. Identifikasi Point of Control (POC)
  let pocIdx = 0;
  let maxBinVol = -1;
  let grandTotalLot = 0;

  for (let b = 0; b < binCount; b++) {
    grandTotalLot += rawTotal[b];
    if (rawTotal[b] > maxBinVol) {
      maxBinVol = rawTotal[b];
      pocIdx = b;
    }
  }

  // 3. Algoritma Steidlmayer Two-Step Expansion untuk 70% Value Area (1-Sigma)
  const targetVaVol = grandTotalLot * 0.7;
  let vaLowIdx = pocIdx;
  let vaHighIdx = pocIdx;
  let currentVaVol = rawTotal[pocIdx];

  while (currentVaVol < targetVaVol && (vaLowIdx > 0 || vaHighIdx < binCount - 1)) {
    const up1 = vaHighIdx + 1 < binCount ? rawTotal[vaHighIdx + 1] : -1;
    const up2 = vaHighIdx + 2 < binCount ? rawTotal[vaHighIdx + 2] : 0;
    const down1 = vaLowIdx - 1 >= 0 ? rawTotal[vaLowIdx - 1] : -1;
    const down2 = vaLowIdx - 2 >= 0 ? rawTotal[vaLowIdx - 2] : 0;

    const upPairSum = up1 >= 0 ? up1 + Math.max(0, up2) : -1;
    const downPairSum = down1 >= 0 ? down1 + Math.max(0, down2) : -1;

    if (upPairSum >= downPairSum && up1 >= 0) {
      vaHighIdx++;
      currentVaVol += rawTotal[vaHighIdx];
      if (currentVaVol < targetVaVol && vaHighIdx + 1 < binCount && up2 > 0) {
        vaHighIdx++;
        currentVaVol += rawTotal[vaHighIdx];
      }
    } else if (down1 >= 0) {
      vaLowIdx--;
      currentVaVol += rawTotal[vaLowIdx];
      if (currentVaVol < targetVaVol && vaLowIdx - 1 >= 0 && down2 > 0) {
        vaLowIdx--;
        currentVaVol += rawTotal[vaLowIdx];
      }
    } else {
      break;
    }
  }

  const avgBinVol = grandTotalLot / binCount;
  const bins: VpvrBin[] = [];
  const hvnSupports: number[] = [];
  const lvnVacuums: number[] = [];

  for (let b = 0; b < binCount; b++) {
    const priceLow = roundP(minLow + b * binStep);
    const priceHigh = roundP(minLow + (b + 1) * binStep);
    const priceCenter = roundP(minLow + (b + 0.5) * binStep);
    const inValueArea = b >= vaLowIdx && b <= vaHighIdx;

    // Klasifikasi HVN (Puncak Lokal > 1.25x rata-rata) & LVN (Lembah Lokal < 0.60x rata-rata)
    const prevVol = b > 0 ? rawTotal[b - 1] : rawTotal[b];
    const nextVol = b < binCount - 1 ? rawTotal[b + 1] : rawTotal[b];

    let kind: VpvrNodeKind = "NORMAL";
    if (b === pocIdx) {
      kind = "POC";
    } else if (
      rawTotal[b] >= avgBinVol * 1.25 &&
      rawTotal[b] >= prevVol &&
      rawTotal[b] >= nextVol
    ) {
      kind = "HVN";
      if (priceCenter <= lastClose) {
        hvnSupports.push(priceCenter);
      }
    } else if (
      b > 0 &&
      b < binCount - 1 &&
      rawTotal[b] <= avgBinVol * 0.6 &&
      rawTotal[b] <= prevVol &&
      rawTotal[b] <= nextVol
    ) {
      kind = "LVN";
      lvnVacuums.push(priceCenter);
    }

    bins.push({
      priceLow,
      priceHigh,
      priceCenter,
      totalLot: Math.round(rawTotal[b]),
      buyLot: Math.round(rawBuy[b]),
      sellLot: Math.round(rawSell[b]),
      normalizedWidth:
        maxBinVol > 0 ? Number((rawTotal[b] / maxBinVol).toFixed(4)) : 0,
      inValueArea,
      kind,
    });
  }

  const pocPrice = bins[pocIdx].priceCenter;
  const valPrice = bins[vaLowIdx].priceLow;
  const vahPrice = bins[vaHighIdx].priceHigh;
  const valueAreaVolumePercent =
    grandTotalLot > 0
      ? Number(((currentVaVol / grandTotalLot) * 100).toFixed(1))
      : 0;

  let positionStatus: VpvrPositionStatus;
  if (lastClose > vahPrice) positionStatus = "ABOVE_VA";
  else if (lastClose < valPrice) positionStatus = "BELOW_VA";
  else if (lastClose >= pocPrice) positionStatus = "INSIDE_VA_UPPER";
  else positionStatus = "INSIDE_VA_LOWER";

  // Support HVN terdekat di bawah harga & LVN terdekat terhadap harga
  hvnSupports.sort((a, b) => b - a);
  lvnVacuums.sort((a, b) => Math.abs(a - lastClose) - Math.abs(b - lastClose));

  return {
    pocPrice,
    vahPrice,
    valPrice,
    valueAreaVolumePercent,
    positionStatus,
    nearestHvnSupport: hvnSupports[0] ?? (pocPrice <= lastClose ? pocPrice : valPrice),
    nearestLvnVacuum: lvnVacuums[0] ?? null,
    bins,
  };
}
