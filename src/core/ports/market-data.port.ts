import type {
  CandleInterval,
  MarketDataset,
  MarketRegion,
  StockProfile,
  TimeRange,
} from "../types/market";

/**
 * Hexagonal Port: Sumber Data Pasar Multi-Negara (IDX Indonesia & US Wall Street).
 */
export interface IMarketDataPort {
  /** Daftar emiten inti likuid per sektor (untuk kecepatan Market Pulse & Sector RRG) */
  listSupportedStocks(region: MarketRegion): Promise<readonly StockProfile[]>;
  /** Universe emiten lengkap (110+ IDX & 90+ US) untuk Screener & Pencarian */
  listScreenerStocks(region: MarketRegion): Promise<readonly StockProfile[]>;
  getBenchmarkSymbol(region: MarketRegion): string;
  getStockProfile(ticker: string, preferredRegion?: MarketRegion): Promise<StockProfile>;
  getHistoricalCandles(
    ticker: string,
    range: TimeRange,
    preferredRegion?: MarketRegion,
    interval?: CandleInterval,
    options?: { readonly preferCacheOrFast?: boolean }
  ): Promise<MarketDataset>;
}
