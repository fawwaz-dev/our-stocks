import { AnalyzeRotationUseCase } from "@/application/analyze-rotation.usecase";
import { AnalyzeStockUseCase } from "@/application/analyze-stock.usecase";
import { GenerateTradingIdeasUseCase } from "@/application/generate-trading-ideas.usecase";
import { GetMarketPulseUseCase } from "@/application/get-market-pulse.usecase";
import { ScreenStocksUseCase } from "@/application/screen-stocks.usecase";
import { EodBrokerDataAdapter } from "./broker/eod-broker.adapter";
import { CalibratedFundamentalAdapter } from "./fundamental/yahoo-fundamental.adapter";
import { YahooIdxMarketAdapter } from "./market/yahoo-idx.adapter";
import { IdxMarketNewsAdapter } from "./news/idx-news.adapter";
import { ScreenerSnapshotStore } from "./screener/screener-snapshot.store";

const marketDataAdapter = new YahooIdxMarketAdapter();
const brokerDataAdapter = new EodBrokerDataAdapter();
const fundamentalDataAdapter = new CalibratedFundamentalAdapter();
const marketNewsAdapter = new IdxMarketNewsAdapter();
const screenerSnapshotStore = new ScreenerSnapshotStore();

export const analyzeStockUseCase = new AnalyzeStockUseCase(
  marketDataAdapter,
  brokerDataAdapter,
  fundamentalDataAdapter
);

export const screenStocksUseCase = new ScreenStocksUseCase(
  marketDataAdapter,
  brokerDataAdapter,
  fundamentalDataAdapter,
  screenerSnapshotStore
);

export const generateTradingIdeasUseCase = new GenerateTradingIdeasUseCase(
  marketDataAdapter,
  brokerDataAdapter,
  fundamentalDataAdapter
);

export const analyzeRotationUseCase = new AnalyzeRotationUseCase(
  marketDataAdapter
);

export const getMarketPulseUseCase = new GetMarketPulseUseCase(
  marketDataAdapter,
  brokerDataAdapter,
  marketNewsAdapter,
  fundamentalDataAdapter
);
