import type { Candle } from "@/core/types/market";
import type { MarketPhaseAnalysis, MarketPhaseType } from "@/core/types/technical";
import type { AlignedIndicators } from "../indicators";

/**
 * Mesin Klasifikasi Fase Pasar Institusional:
 * Menggabungkan Stan Weinstein Stage Analysis (1988, 30-Week MA ≈ SMA-150 Daily + Slope)
 * dengan Hukum Wyckoff (1931, Effort vs Result: Up/Down Volume Ratio & Volatility Contraction).
 */
export function analyzeMarketPhase(
  candles: readonly Candle[],
  indicators: AlignedIndicators,
  lookbackBars = 30
): MarketPhaseAnalysis {
  const n = candles.length;
  const lastCandle = candles[n - 1];
  const close = lastCandle.close;

  const lookbackWindow = candles.slice(Math.max(0, n - lookbackBars));
  const supportLevel = Math.min(...lookbackWindow.map((c) => c.low));
  const resistanceLevel = Math.max(...lookbackWindow.map((c) => c.high));

  const sma20 = indicators.sma20Aligned[n - 1] ?? close;
  const sma50 = indicators.sma50Aligned[n - 1] ?? close;
  const sma50Prev = indicators.sma50Aligned[Math.max(0, n - 20)] ?? sma50;
  // Stan Weinstein 30-Week MA diwakili secara presisi oleh SMA-150 pada timeframe harian (30 minggu * 5 hari bursa)
  const sma150 = indicators.sma150Aligned[n - 1] ?? sma50;
  const sma150Prev = indicators.sma150Aligned[Math.max(0, n - 20)] ?? sma150;

  const sma50SlopePct = sma50Prev > 0 ? ((sma50 - sma50Prev) / sma50Prev) * 100 : 0;
  const sma150SlopePct =
    sma150Prev > 0 ? ((sma150 - sma150Prev) / sma150Prev) * 100 : sma50SlopePct;

  // Wyckoff Effort vs Result: Up-Volume vs Down-Volume Ratio dalam window lookback
  let upVolumeSum = 0;
  let downVolumeSum = 0;
  const startIdx = Math.max(1, n - lookbackBars);
  for (let i = startIdx; i < n; i++) {
    if (candles[i].close > candles[i - 1].close) {
      upVolumeSum += candles[i].volume;
    } else if (candles[i].close < candles[i - 1].close) {
      downVolumeSum += candles[i].volume;
    }
  }
  const upDownVolRatio = Number(
    (upVolumeSum / Math.max(1, downVolumeSum)).toFixed(2)
  );

  // Posisi harga terhadap siklus menengah (120 hari bursa)
  const macroWindow = candles.slice(Math.max(0, n - 120));
  const macroLow = Math.min(...macroWindow.map((c) => c.low));
  const macroHigh = Math.max(...macroWindow.map((c) => c.high));
  const rangePosition =
    macroHigh > macroLow ? (close - macroLow) / (macroHigh - macroLow) : 0.5;

  // Rasio Kontraksi Volatilitas (ATR 10 bar vs ATR 60 bar — Minervini VCP / Wyckoff Spring prep)
  let recentAtrSum = 0;
  let recentAtrCnt = 0;
  let baseAtrSum = 0;
  let baseAtrCnt = 0;

  for (let i = Math.max(0, n - 60); i < n; i++) {
    const a = indicators.atr14Aligned[i];
    if (a !== null) {
      baseAtrSum += a;
      baseAtrCnt++;
      if (i >= n - 10) {
        recentAtrSum += a;
        recentAtrCnt++;
      }
    }
  }
  const avgBaseAtr = baseAtrCnt > 0 ? baseAtrSum / baseAtrCnt : 1;
  const avgRecentAtr = recentAtrCnt > 0 ? recentAtrSum / recentAtrCnt : avgBaseAtr;
  const volatilityRatio = Number((avgRecentAtr / Math.max(0.01, avgBaseAtr)).toFixed(2));

  const maAlignment: "BULLISH" | "BEARISH" | "MIXED" =
    close > sma50 && sma50 >= sma150
      ? "BULLISH"
      : close < sma50 && sma50 <= sma150
        ? "BEARISH"
        : "MIXED";

  let phase: MarketPhaseType;
  let stageLabel: string;
  let confidence = 72;
  const reasons: string[] = [];

  // Kriteria Weinstein Stage 2 (Advancing): Harga > MA150 & MA50, slope positif
  if (close > sma150 && close > sma50 && (sma150SlopePct > 0.3 || sma50SlopePct > 1.2)) {
    phase = "MARKUP";
    stageLabel = "Weinstein Stage 2 — Markup (Advancing Trend)";
    const volBonus = upDownVolRatio >= 1.15 ? 6 : 0;
    confidence = Math.min(95, Math.round(74 + Math.max(0, sma50SlopePct) * 2.2 + volBonus));
    reasons.push(
      `Harga (${close.toLocaleString("id-ID")}) bertahan di atas proxy 30-Week MA / SMA150 (${Math.round(sma150).toLocaleString("id-ID")}) & SMA50 (${Math.round(sma50).toLocaleString("id-ID")}).`
    );
    reasons.push(
      `Rasio Up/Down Volume ${upDownVolRatio}x (${
        upDownVolRatio >= 1.05 ? "partisipasi beli institusional sehat" : "kenaikan moderat"
      }).`
    );
    reasons.push(
      `Rentang struktur berjalan: Support ${supportLevel.toLocaleString("id-ID")} dan Resistance ${resistanceLevel.toLocaleString("id-ID")}.`
    );
  } else if (close < sma150 && close < sma50 && sma50SlopePct < -1.0 && rangePosition < 0.48) {
    // Kriteria Weinstein Stage 4 (Declining): Harga < MA150 & MA50 yang menurun
    phase = "MARKDOWN";
    stageLabel = "Weinstein Stage 4 — Markdown (Declining Trend)";
    confidence = Math.min(93, Math.round(73 + Math.abs(sma50SlopePct) * 2.3));
    reasons.push(
      `Harga berada di bawah SMA50 (${Math.round(sma50).toLocaleString("id-ID")}) dan SMA150 (${Math.round(sma150).toLocaleString("id-ID")}) dengan kemiringan negatif (${sma50SlopePct.toFixed(1)}%).`
    );
    reasons.push(
      `Rasio Up/Down Volume ${upDownVolRatio}x menunjukkan suplai jual masih mendominasi permintaan.`
    );
  } else if (rangePosition >= 0.62 && (sma50SlopePct <= 1.2 || close < sma20)) {
    // Kriteria Weinstein Stage 3 / Wyckoff Distribution: Area atas siklus, momentum melambat / churn
    phase = "DISTRIBUTION";
    stageLabel = "Weinstein Stage 3 — Distribution (Topping / Churn)";
    confidence = upDownVolRatio < 1.0 ? 81 : 73;
    reasons.push(
      `Harga berada di kuartil atas siklus (${Math.round(rangePosition * 100)}% dari rentang 120 hari) namun kemiringan MA50 melandai (${sma50SlopePct.toFixed(1)}%).`
    );
    reasons.push(
      `Rasio Up/Down Volume ${upDownVolRatio}x mengindikasikan pergantian kepemilikan di antara Support ${supportLevel.toLocaleString("id-ID")} – Resistance ${resistanceLevel.toLocaleString("id-ID")}.`
    );
  } else {
    // Kriteria Weinstein Stage 1 / Wyckoff Accumulation: Pembentukan Base & Kontraksi Volatilitas
    phase = "ACCUMULATION";
    stageLabel = "Weinstein Stage 1 — Accumulation (Basing Structure)";
    confidence = volatilityRatio <= 0.95 && upDownVolRatio >= 1.0 ? 85 : 75;
    reasons.push(
      `Harga membentuk base mendatar (${supportLevel.toLocaleString("id-ID")} – ${resistanceLevel.toLocaleString("id-ID")}) seiring melandainya SMA150 (${Math.round(sma150).toLocaleString("id-ID")}).`
    );
    reasons.push(
      `Rasio kompresi volatilitas ATR ${volatilityRatio}x dan Up/Down Volume ${upDownVolRatio}x (${
        upDownVolRatio >= 1.05 ? "indikasi penyerapan suplai oleh pembeli" : "fase keseimbangan suplai-permintaan"
      }).`
    );
  }

  return {
    phase,
    stageLabel,
    confidence,
    supportLevel,
    resistanceLevel,
    volatilityRatio,
    maAlignment,
    reasons,
  };
}
