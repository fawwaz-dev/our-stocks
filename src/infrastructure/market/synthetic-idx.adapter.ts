import type {
  Candle,
  CandleInterval,
  MarketDataset,
  MarketRegion,
  TimeRange,
} from "@/core/types/market";
import { calibrateIdxDailyFrequency } from "./frequency-calibrator";
import { resolveGlobalStockProfile, roundToIdxTick } from "./idx-directory";
import { US_BASE_PRICE_HINTS } from "./us-directory";

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seed: number): () => number {
  let state = seed || 123456789;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const IDX_BASE_PRICE_HINTS: Record<string, number> = {
  IHSG: 7280,
  BBCA: 9650,
  BBRI: 4380,
  BMRI: 6150,
  BBNI: 4720,
  TLKM: 2780,
  ASII: 4950,
  AMMN: 8800,
  BREN: 7400,
  ADRO: 2560,
  ANTM: 1620,
  GOTO: 76,
  BRIS: 2850,
  PGAS: 1580,
  ICBP: 11400,
  MDKA: 2150,
  PGEO: 1120,
  PTBA: 2740,
  MEDC: 1290,
  INCO: 3780,
  ISAT: 2360,
  CPIN: 4820,
  MAPI: 1460,
  ACES: 815,
  KLBF: 1410,
  CTRA: 1140,
  UNTR: 26500,
};

function rangeToTradingDays(range: TimeRange): number {
  switch (range) {
    case "3M":
      return 70;
    case "6M":
      return 135;
    case "1Y":
      return 250;
    case "2Y":
      return 500;
  }
}

function quantizePrice(val: number, region: MarketRegion): number {
  if (region === "US") {
    return Number(Math.max(1, val).toFixed(2));
  }
  return roundToIdxTick(val);
}

export function buildSyntheticIdxDataset(
  ticker: string,
  range: TimeRange,
  preferredRegion: MarketRegion = "IDX",
  interval: CandleInterval = "1D"
): MarketDataset {
  const profile = resolveGlobalStockProfile(ticker, preferredRegion);
  const isUs = profile.region === "US";
  const rand = createPrng(hashSeed(`${profile.region}:${profile.ticker}`));
  const totalDays = rangeToTradingDays(range);

  const fullDays = interval === "1W" ? 820 : 520;
  const startBase = isUs
    ? US_BASE_PRICE_HINTS[profile.ticker] ?? Number((65 + rand() * 320).toFixed(2))
    : IDX_BASE_PRICE_HINTS[profile.ticker] ?? roundToIdxTick(800 + rand() * 5500);

  let price = startBase * (0.78 + rand() * 0.25);

  const phaseOffset = Math.floor(rand() * 180);
  const dates: string[] = [];
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  while (dates.length < fullDays) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      dates.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  dates.reverse();

  const allCandles: Candle[] = [];

  for (let i = 0; i < fullDays; i++) {
    const cyclePos = (i + phaseOffset) % 220;
    let drift = 0;
    let volMult = 1.0;

    if (cyclePos < 45) {
      drift = (rand() - 0.495) * 0.008;
      volMult = 0.75;
    } else if (cyclePos < 75) {
      drift = 0.0045 + (rand() - 0.48) * 0.015;
      volMult = 1.35;
    } else if (cyclePos < 92) {
      drift = -0.004 + (rand() - 0.5) * 0.014;
      volMult = 0.8;
    } else if (cyclePos < 132) {
      drift = 0.0065 + (rand() - 0.46) * 0.018;
      volMult = 1.75;
    } else if (cyclePos < 148) {
      drift = -0.0028 + (rand() - 0.5) * 0.012;
      volMult = 0.9;
    } else if (cyclePos < 170) {
      drift = 0.0032 + (rand() - 0.49) * 0.013;
      volMult = 1.1;
    } else if (cyclePos < 192) {
      drift = -0.0055 + (rand() - 0.52) * 0.016;
      volMult = 1.3;
    } else {
      drift = -0.0022 + (rand() - 0.485) * 0.012;
      volMult = 0.85;
    }

    const open = quantizePrice(price, profile.region);
    const close = quantizePrice(price * (1 + drift), profile.region);
    const intradaySwing = Math.max(0.008, Math.abs(drift) * 1.4 + rand() * 0.014);
    const high = quantizePrice(
      Math.max(open, close) * (1 + intradaySwing * 0.65),
      profile.region
    );
    const low = quantizePrice(
      Math.min(open, close) * (1 - intradaySwing * 0.65),
      profile.region
    );

    const baseVolume = isUs
      ? 28_000_000
      : profile.ticker === "GOTO"
        ? 1_800_000_000
        : 45_000_000;
    const volume = Math.round(baseVolume * volMult * (0.6 + rand() * 0.9));

    const baseCandle = {
      time: dates[i],
      open,
      high: Math.max(high, open, close),
      low: Math.min(low, open, close),
      close,
      volume,
    };

    allCandles.push({
      ...baseCandle,
      frequency: calibrateIdxDailyFrequency(profile.ticker, baseCandle, i),
    });

    price = close;
  }

  if (interval === "1W") {
    const weekly: Candle[] = [];
    for (let i = 0; i < allCandles.length; i += 5) {
      const chunk = allCandles.slice(i, i + 5);
      if (chunk.length === 0) continue;
      weekly.push({
        time: chunk[chunk.length - 1].time,
        open: chunk[0].open,
        high: Math.max(...chunk.map((c) => c.high)),
        low: Math.min(...chunk.map((c) => c.low)),
        close: chunk[chunk.length - 1].close,
        volume: chunk.reduce((acc, c) => acc + c.volume, 0),
        frequency: chunk.reduce((acc, c) => acc + (c.frequency ?? 0), 0),
      });
    }
    const maxW =
      range === "3M" ? 75 : range === "6M" ? 104 : range === "1Y" ? 135 : 160;
    return {
      profile,
      candles: weekly.slice(-maxW),
      source: "SYNTHETIC_FALLBACK",
      frequencySource: "CALIBRATED_MODEL",
      lastUpdated: new Date().toISOString(),
    };
  }

  if (interval === "1H" || interval === "4H") {
    const slots =
      interval === "1H"
        ? ["09:00", "10:00", "11:00", "13:30", "14:30", "15:30"]
        : ["09:00", "13:30"];
    const recentDays = allCandles.slice(-85);
    const intraday: Candle[] = [];

    for (const day of recentDays) {
      let curOpen = day.open;
      const span = day.high - day.low;
      for (let s = 0; s < slots.length; s++) {
        const isLast = s === slots.length - 1;
        const frac = (s + 1) / slots.length;
        const targetClose = isLast
          ? day.close
          : quantizePrice(
              day.open + (day.close - day.open) * frac + (rand() - 0.5) * span * 0.25,
              profile.region
            );
        const clampedClose = Math.min(day.high, Math.max(day.low, targetClose));
        const hi = quantizePrice(
          Math.min(day.high, Math.max(curOpen, clampedClose) + span * 0.14 * rand()),
          profile.region
        );
        const lo = quantizePrice(
          Math.max(day.low, Math.min(curOpen, clampedClose) - span * 0.14 * rand()),
          profile.region
        );
        const slotVol = Math.max(
          100,
          Math.round((day.volume / slots.length) * (0.7 + rand() * 0.6))
        );
        const slotFreq = Math.max(
          10,
          Math.round(((day.frequency ?? 1200) / slots.length) * (0.75 + rand() * 0.5))
        );

        intraday.push({
          time: `${day.time} ${slots[s]}`,
          open: curOpen,
          high: Math.max(hi, curOpen, clampedClose),
          low: Math.min(lo, curOpen, clampedClose),
          close: clampedClose,
          volume: slotVol,
          frequency: slotFreq,
        });
        curOpen = clampedClose;
      }
    }

    const maxBars =
      interval === "1H"
        ? range === "3M"
          ? 130
          : range === "6M"
            ? 200
            : 280
        : range === "3M"
          ? 85
          : range === "6M"
            ? 120
            : 160;

    return {
      profile,
      candles: intraday.slice(-maxBars),
      source: "SYNTHETIC_FALLBACK",
      frequencySource: "CALIBRATED_MODEL",
      lastUpdated: new Date().toISOString(),
    };
  }

  return {
    profile,
    candles: allCandles.slice(-totalDays),
    source: "SYNTHETIC_FALLBACK",
    frequencySource: "CALIBRATED_MODEL",
    lastUpdated: new Date().toISOString(),
  };
}
