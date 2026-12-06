import type { BrokerMetadata, DailyBrokerActivity } from "../types/broker";
import type { Candle, MarketRegion } from "../types/market";

/**
 * Hexagonal Port: Sumber Data Aliran Broker (IDX EOD) & Institutional Desk Flow (US).
 */
export interface IBrokerDataPort {
  listBrokers(region?: MarketRegion): readonly BrokerMetadata[];
  getDailyBrokerActivities(
    ticker: string,
    candles: readonly Candle[],
    region?: MarketRegion
  ): Promise<{
    readonly source: "EXTERNAL_API" | "SIMULATED_EOD";
    readonly activities: readonly DailyBrokerActivity[];
  }>;
}
