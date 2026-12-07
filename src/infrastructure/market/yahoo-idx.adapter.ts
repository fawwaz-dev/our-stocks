import type { IMarketDataPort } from "@/core/ports/market-data.port";
import {
  roundMarketPrice,
  type Candle,
  type CandleInterval,
  type MarketDataset,
  type MarketRegion,
  type StockProfile,
  type TimeRange,
} from "@/core/types/market";
import { calibrateIdxDailyFrequency } from "./frequency-calibrator";
import {
  IDX_POPULAR_STOCKS,
  IDX_SCREENER_UNIVERSE,
  resolveGlobalStockProfile,
} from "./idx-directory";
import { buildSyntheticIdxDataset } from "./synthetic-idx.adapter";
import { US_POPULAR_STOCKS, US_SCREENER_UNIVERSE } from "./us-directory";

interface CacheEntry {
  readonly expiresAt: number;
  readonly dataset: MarketDataset;
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
  };
}

function mapYahooParams(
  range: TimeRange,
  interval: CandleInterval
): { readonly yfInterval: string; readonly yfRange: string; readonly maxBars: number } {
  if (interval === "1H") {
    const maxBars =
      range === "3M" ? 130 : range === "6M" ? 200 : range === "1Y" ? 280 : 360;
    return { yfInterval: "60m", yfRange: "60d", maxBars };
  }
  if (interval === "4H") {
    const maxBars =
      range === "3M" ? 85 : range === "6M" ? 120 : range === "1Y" ? 155 : 190;
    return { yfInterval: "60m", yfRange: "60d", maxBars };
  }
  if (interval === "1W") {
    const maxBars =
      range === "3M" ? 75 : range === "6M" ? 104 : range === "1Y" ? 156 : 260;
    return { yfInterval: "1wk", yfRange: "5y", maxBars };
  }
  switch (range) {
    case "3M":
      return { yfInterval: "1d", yfRange: "6mo", maxBars: 70 };
    case "6M":
      return { yfInterval: "1d", yfRange: "1y", maxBars: 135 };
    case "1Y":
      return { yfInterval: "1d", yfRange: "2y", maxBars: 250 };
    case "2Y":
      return { yfInterval: "1d", yfRange: "5y", maxBars: 500 };
  }
}

function aggregateHourlyTo4H(
  hourly: readonly Omit<Candle, "frequency">[]
): Omit<Candle, "frequency">[] {
  const out: Omit<Candle, "frequency">[] = [];
  for (let i = 0; i < hourly.length; i += 4) {
    const chunk = hourly.slice(i, i + 4);
    if (chunk.length === 0) continue;
    out.push({
      time: chunk[0].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((acc, c) => acc + c.volume, 0),
    });
  }
  return out;
}

function toYahooSymbol(profile: StockProfile): string {
  if (profile.ticker === "IHSG") return "^JKSE";
  if (profile.ticker === "SPX") return "^GSPC";
  return profile.region === "US" ? profile.ticker : `${profile.ticker}.JK`;
}

/**
 * Adapter Pasar Global (IDX Indonesia & US Wall Street) via Yahoo Finance v8 Chart API
 * dengan pelestarian 2 desimal USD, fraksi bulat IDR, TTL Cache, dan Fallback deterministik.
 */
export class YahooIdxMarketAdapter implements IMarketDataPort {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly ttlMs = 5 * 60 * 1000;

  async listSupportedStocks(region: MarketRegion = "IDX"): Promise<readonly StockProfile[]> {
    return region === "US" ? US_POPULAR_STOCKS : IDX_POPULAR_STOCKS;
  }

  async listScreenerStocks(region: MarketRegion = "IDX"): Promise<readonly StockProfile[]> {
    return region === "US" ? US_SCREENER_UNIVERSE : IDX_SCREENER_UNIVERSE;
  }

  getBenchmarkSymbol(region: MarketRegion): string {
    return region === "US" ? "SPX" : "IHSG";
  }

  async getStockProfile(
    ticker: string,
    preferredRegion: MarketRegion = "IDX"
  ): Promise<StockProfile> {
    return resolveGlobalStockProfile(ticker, preferredRegion);
  }

  private async fetchExternalFrequencyMap(
    ticker: string,
    from: string,
    to: string,
    region: MarketRegion
  ): Promise<ReadonlyMap<string, number> | null> {
    if (region !== "IDX") return null;
    const summaryUrl = process.env.IDX_STOCK_SUMMARY_API_URL;
    const summaryKey = process.env.IDX_STOCK_SUMMARY_API_KEY;
    if (!summaryUrl || !summaryKey) return null;

    try {
      const res = await fetch(
        `${summaryUrl}?ticker=${encodeURIComponent(ticker)}&from=${from}&to=${to}`,
        {
          headers: { Authorization: `Bearer ${summaryKey}` },
          next: { revalidate: 1800 },
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        rows?: Array<{ date: string; frequency: number }>;
      };
      if (!Array.isArray(data.rows) || data.rows.length === 0) return null;
      return new Map(data.rows.map((r) => [r.date, r.frequency]));
    } catch {
      return null;
    }
  }

  async getHistoricalCandles(
    ticker: string,
    range: TimeRange,
    preferredRegion: MarketRegion = "IDX",
    interval: CandleInterval = "1D",
    options?: { readonly preferCacheOrFast?: boolean }
  ): Promise<MarketDataset> {
    const profile = resolveGlobalStockProfile(ticker, preferredRegion);
    const cacheKey = `${profile.region}:${profile.ticker}:${range}:${interval}`;
    const cached = this.cache.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      return cached.dataset;
    }

    // Mode cepat untuk cold-start Screener ratusan saham: gunakan model terkalibrasi instan tanpa memicu rate-limit HTTP 429,
    // sementara worker batch progresif mengisi cache Yahoo Finance secara bertahap di belakang layar!
    if (options?.preferCacheOrFast) {
      return buildSyntheticIdxDataset(
        profile.ticker,
        range,
        profile.region,
        interval
      );
    }

    try {
      const symbol = toYahooSymbol(profile);
      const { yfInterval, yfRange, maxBars } = mapYahooParams(range, interval);
      const isIntraday = interval === "1H" || interval === "4H";
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
        symbol
      )}?interval=${yfInterval}&range=${yfRange}`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);

      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; OurStocksGlobal/2.0)",
          Accept: "application/json",
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const json = (await res.json()) as YahooChartResponse;
        const result = json.chart?.result?.[0];
        const timestamps = result?.timestamp ?? [];
        const quote = result?.indicators?.quote?.[0];

        if (quote && timestamps.length > 0) {
          const rawCandles: Omit<Candle, "frequency">[] = [];
          const seenDates = new Set<string>();

          for (let i = 0; i < timestamps.length; i++) {
            const o = quote.open?.[i];
            const h = quote.high?.[i];
            const l = quote.low?.[i];
            const c = quote.close?.[i];
            const v = quote.volume?.[i];

            if (o == null || h == null || l == null || c == null || c <= 0) {
              continue;
            }
            const iso = new Date(timestamps[i] * 1000).toISOString();
            const dateStr = isIntraday
              ? iso.slice(0, 16).replace("T", " ")
              : iso.slice(0, 10);
            if (seenDates.has(dateStr)) continue;
            seenDates.add(dateStr);

            rawCandles.push({
              time: dateStr,
              open: roundMarketPrice(o, profile.currency),
              high: roundMarketPrice(h, profile.currency),
              low: roundMarketPrice(l, profile.currency),
              close: roundMarketPrice(c, profile.currency),
              volume: Math.round(v ?? 0),
            });
          }

          rawCandles.sort((a, b) => a.time.localeCompare(b.time));
          const seriesBase =
            interval === "4H" ? aggregateHourlyTo4H(rawCandles) : rawCandles;
          const trimmed = seriesBase.slice(-maxBars);

          if (trimmed.length >= 35) {
            const extFreqMap =
              interval === "1D"
                ? await this.fetchExternalFrequencyMap(
                    profile.ticker,
                    trimmed[0].time,
                    trimmed[trimmed.length - 1].time,
                    profile.region
                  )
                : null;

            const candles: Candle[] = trimmed.map((c, idx) => ({
              ...c,
              frequency:
                extFreqMap?.get(c.time) ??
                calibrateIdxDailyFrequency(profile.ticker, c, idx),
            }));

            const dataset: MarketDataset = {
              profile,
              candles,
              source: "YAHOO_FINANCE",
              frequencySource: extFreqMap ? "EXTERNAL_IDX" : "CALIBRATED_MODEL",
              lastUpdated: new Date().toISOString(),
            };
            this.cache.set(cacheKey, { expiresAt: Date.now() + this.ttlMs, dataset });
            return dataset;
          }
        }
      }
    } catch {
      // Fallback mulus ke generator deterministik sesuai region & interval
    }

    const fallback = buildSyntheticIdxDataset(
      profile.ticker,
      range,
      profile.region,
      interval
    );
    this.cache.set(cacheKey, { expiresAt: Date.now() + this.ttlMs, dataset: fallback });
    return fallback;
  }
}
