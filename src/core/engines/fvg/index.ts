import type { Candle } from "@/core/types/market";
import type {
  FvgAnalysis,
  FvgMitigationStatus,
  FvgZone,
} from "@/core/types/technical";

/**
 * Mesin Deteksi Fair Value Gap (Market Microstructure Liquidity Void / ICT 3-Bar Imbalance):
 * Mensyaratkan:
 * 1. Inefisiensi 3-bar murni: High[t-2] < Low[t] (Bullish) atau Low[t-2] > High[t] (Bearish).
 * 2. Validasi Institutional Displacement pada candle tengah [t-1]:
 *    - Arah candle searah celah (Bullish: Close > Open; Bearish: Close < Open).
 *    - Body-to-Range Ratio |Close - Open| / (High - Low) >= 0.50 (bukan sekadar ekor doji tipis).
 *    - Lebar celah melampaui ambang minimum berbasis volatilitas ATR.
 * 3. Pelacakan Mitigasi ke depan dan perhitungan Consequent Encroachment (CE = 50% Midpoint).
 */
export function analyzeFairValueGaps(
  candles: readonly Candle[],
  atr14Aligned: readonly (number | null)[]
): FvgAnalysis {
  const n = candles.length;
  if (n < 5) {
    return {
      activeZones: [],
      nearestBullish: null,
      nearestBearish: null,
      freshBullishCount: 0,
      freshBearishCount: 0,
      summary: "Data candle belum cukup untuk memetakan Fair Value Gap (FVG).",
    };
  }

  const lastClose = candles[n - 1].close;
  const hasDecimals = candles.some(
    (c) => Math.abs(c.close - Math.round(c.close)) > 1e-4
  );
  const roundP = (v: number) =>
    hasDecimals ? Number(v.toFixed(2)) : Math.round(v);
  const lastTime = candles[n - 1].time;
  const lookbackStart = Math.max(2, n - 120);
  const activeZones: FvgZone[] = [];

  for (let i = lookbackStart; i < n; i++) {
    const c1 = candles[i - 2];
    const c2 = candles[i - 1]; // Displacement candle
    const c3 = candles[i];

    const c2Range = Math.max(1e-6, c2.high - c2.low);
    const c2Body = Math.abs(c2.close - c2.open);
    const bodyRatio = c2Body / c2Range;

    const atr = atr14Aligned[i - 1] ?? c2Range;
    const minGapSize = Math.max(c2.close * 0.0035, atr * 0.20);

    // 1. Evaluasi Bullish FVG: High[i-2] < Low[i] + Bullish Displacement pada c2
    if (
      c3.low - c1.high >= minGapSize &&
      c2.close > c2.open &&
      bodyRatio >= 0.5
    ) {
      const bottom = c1.high;
      const top = c3.low;
      const span = top - bottom;

      let lowestAfter = Infinity;
      for (let k = i + 1; k < n; k++) {
        if (candles[k].low < lowestAfter) {
          lowestAfter = candles[k].low;
        }
      }

      let status: FvgMitigationStatus = "FRESH";
      let mitigatedPercent = 0;

      if (lowestAfter <= bottom) {
        status = "MITIGATED";
        mitigatedPercent = 100;
      } else if (lowestAfter < top) {
        status = "PARTIAL";
        mitigatedPercent = Math.min(
          99,
          Math.max(1, Math.round(((top - lowestAfter) / span) * 100))
        );
      }

      if (status !== "MITIGATED") {
        const midpoint = roundP((top + bottom) / 2);
        const distancePercent = Number(
          (((lastClose - top) / Math.max(1, lastClose)) * 100).toFixed(2)
        );
        const gapPercent = Number(((span / Math.max(1, bottom)) * 100).toFixed(2));

        activeZones.push({
          id: `FVG-BULL-${c2.time}`,
          direction: "BULLISH",
          time: c2.time,
          endTime: lastTime,
          top,
          bottom,
          midpoint,
          gapPercent,
          status,
          mitigatedPercent,
          distancePercent,
        });
      }
    }

    // 2. Evaluasi Bearish FVG: Low[i-2] > High[i] + Bearish Displacement pada c2
    if (
      c1.low - c3.high >= minGapSize &&
      c2.close < c2.open &&
      bodyRatio >= 0.5
    ) {
      const top = c1.low;
      const bottom = c3.high;
      const span = top - bottom;

      let highestAfter = -Infinity;
      for (let k = i + 1; k < n; k++) {
        if (candles[k].high > highestAfter) {
          highestAfter = candles[k].high;
        }
      }

      let status: FvgMitigationStatus = "FRESH";
      let mitigatedPercent = 0;

      if (highestAfter >= top) {
        status = "MITIGATED";
        mitigatedPercent = 100;
      } else if (highestAfter > bottom) {
        status = "PARTIAL";
        mitigatedPercent = Math.min(
          99,
          Math.max(1, Math.round(((highestAfter - bottom) / span) * 100))
        );
      }

      if (status !== "MITIGATED") {
        const midpoint = roundP((top + bottom) / 2);
        const distancePercent = Number(
          (((bottom - lastClose) / Math.max(1, lastClose)) * 100).toFixed(2)
        );
        const gapPercent = Number(((span / Math.max(1, bottom)) * 100).toFixed(2));

        activeZones.push({
          id: `FVG-BEAR-${c2.time}`,
          direction: "BEARISH",
          time: c2.time,
          endTime: lastTime,
          top,
          bottom,
          midpoint,
          gapPercent,
          status,
          mitigatedPercent,
          distancePercent,
        });
      }
    }
  }

  const sortedByProximity = [...activeZones].sort(
    (a, b) => Math.abs(a.midpoint - lastClose) - Math.abs(b.midpoint - lastClose)
  );

  const bullZones = sortedByProximity.filter(
    (z) => z.direction === "BULLISH" && z.bottom <= lastClose * 1.02
  );
  const bearZones = sortedByProximity.filter(
    (z) => z.direction === "BEARISH" && z.top >= lastClose * 0.98
  );

  const nearestBullish = bullZones[0] ?? null;
  const nearestBearish = bearZones[0] ?? null;

  const freshBullishCount = activeZones.filter(
    (z) => z.direction === "BULLISH" && z.status === "FRESH"
  ).length;
  const freshBearishCount = activeZones.filter(
    (z) => z.direction === "BEARISH" && z.status === "FRESH"
  ).length;

  let summary: string;
  if (nearestBullish && Math.abs(nearestBullish.distancePercent) <= 3.0) {
    summary = `Harga berada dekat area Demand Bullish FVG (${nearestBullish.status}) di Rp ${nearestBullish.bottom.toLocaleString("id-ID")} – Rp ${nearestBullish.top.toLocaleString("id-ID")} (CE 50%: Rp ${nearestBullish.midpoint.toLocaleString("id-ID")}).`;
  } else if (nearestBearish && Math.abs(nearestBearish.distancePercent) <= 3.0) {
    summary = `Harga mendekati zona Supply Bearish FVG (${nearestBearish.status}) di Rp ${nearestBearish.bottom.toLocaleString("id-ID")} – Rp ${nearestBearish.top.toLocaleString("id-ID")} yang berpotensi menjadi magnet/resisten.`;
  } else if (nearestBullish) {
    summary = `Terdapat ${activeZones.length} Displacement FVG belum tertutup penuh; pijakan Bullish FVG terdekat di Rp ${nearestBullish.bottom.toLocaleString("id-ID")} – Rp ${nearestBullish.top.toLocaleString("id-ID")}.`;
  } else if (nearestBearish) {
    summary = `Terdapat ${activeZones.length} Displacement FVG aktif; atap Bearish FVG terdekat berada di Rp ${nearestBearish.bottom.toLocaleString("id-ID")} – Rp ${nearestBearish.top.toLocaleString("id-ID")}.`;
  } else {
    summary = "Seluruh celah imbalance (Displacement FVG) pada rentang terbaru sudah termitigasi.";
  }

  return {
    activeZones: sortedByProximity.slice(0, 6),
    nearestBullish,
    nearestBearish,
    freshBullishCount,
    freshBearishCount,
    summary,
  };
}
