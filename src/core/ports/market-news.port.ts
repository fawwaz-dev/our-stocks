import type { MarketRegion } from "../types/market";

export interface MarketNewsItem {
  readonly id: string;
  readonly title: string;
  readonly source: string;
  readonly publishedAt: string;
  readonly url: string | null;
  readonly category: string;
  readonly sentiment: "BULLISH" | "BEARISH" | "NEUTRAL";
  readonly relatedTickers: readonly string[];
  readonly summary: string;
}

export interface IMarketNewsPort {
  getLatestMarketNews(region: MarketRegion): Promise<{
    readonly feedSource: "LIVE_RSS" | "CURATED_FALLBACK";
    readonly items: readonly MarketNewsItem[];
  }>;
}
