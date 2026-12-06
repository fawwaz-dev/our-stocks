import type { Candle } from "@/core/types/market";

function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Mengestimasi Frekuensi Transaksi harian (jumlah kali match di BEI) secara deterministik
 * berdasarkan likuiditas emiten, lot harian, dan volatilitas intraday apabila API IDX belum dihubungkan.
 */
export function calibrateIdxDailyFrequency(
  ticker: string,
  candle: Omit<Candle, "frequency">,
  index: number
): number {
  const lotVolume = Math.max(100, Math.round(candle.volume / 100));
  const seed = hashStr(`${ticker}:${candle.time}:${index}`);
  const jitter = 0.82 + ((seed % 1000) / 1000) * 0.42; // 0.82 - 1.24

  // Karakteristik ukuran rata-rata lot per transaksi tiap emiten BEI
  const baseLotPerTx =
    ticker === "GOTO"
      ? 420
      : ticker === "BBCA" || ticker === "BMRI"
        ? 26
        : ticker === "BBRI" || ticker === "TLKM" || ticker === "ANTM"
          ? 34
          : 28;

  const rangeSpreadPct =
    candle.low > 0 ? (candle.high - candle.low) / candle.low : 0.015;

  // Sesekali muncul anomali split-order (Frequency Spike) saat kompresi harga atau awal ekspansi
  const isSplitOrderDay = seed % 19 === 0;
  const isInstitutionalBlockDay = !isSplitOrderDay && seed % 13 === 0;

  let effectiveLotPerTx = baseLotPerTx / (1 + rangeSpreadPct * 5.5);
  if (isSplitOrderDay) {
    effectiveLotPerTx *= 0.42; // Frekuensi melonjak >2x terhadap volume
  } else if (isInstitutionalBlockDay) {
    effectiveLotPerTx *= 1.65; // Hajaran lot besar, frekuensi tenang
  }

  const estFreq = Math.round((lotVolume / Math.max(3, effectiveLotPerTx)) * jitter);
  return Math.max(25, estFreq);
}
