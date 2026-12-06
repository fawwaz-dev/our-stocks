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
  listSupportedStocks(region: MarketRegion): Promise<readonly StockProfile[]>;
  getBenchmarkSymbol(region: MarketRegion): string;
  getStockProfile(ticker: string, preferredRegion?: MarketRegion): Promise<StockProfile>;
  getHistoricalCandles(
    ticker: string,
    range: TimeRange,
    preferredRegion?: MarketRegion,
    interval?: CandleInterval
  ): Promise<MarketDataset>;
}
