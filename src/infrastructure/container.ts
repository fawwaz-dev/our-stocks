import { AnalyzeRotationUseCase } from "@/application/analyze-rotation.usecase";
import { AnalyzeStockUseCase } from "@/application/analyze-stock.usecase";
import { GetMarketPulseUseCase } from "@/application/get-market-pulse.usecase";
import { ScreenStocksUseCase } from "@/application/screen-stocks.usecase";
import { EodBrokerDataAdapter } from "./broker/eod-broker.adapter";
import { YahooIdxMarketAdapter } from "./market/yahoo-idx.adapter";
import { IdxMarketNewsAdapter } from "./news/idx-news.adapter";

const marketDataAdapter = new YahooIdxMarketAdapter();
const brokerDataAdapter = new EodBrokerDataAdapter();
const marketNewsAdapter = new IdxMarketNewsAdapter();

export const analyzeStockUseCase = new AnalyzeStockUseCase(
  marketDataAdapter,
  brokerDataAdapter
);

export const screenStocksUseCase = new ScreenStocksUseCase(
  marketDataAdapter,
  brokerDataAdapter
);

export const analyzeRotationUseCase = new AnalyzeRotationUseCase(
  marketDataAdapter
);

export const getMarketPulseUseCase = new GetMarketPulseUseCase(
  marketDataAdapter,
  brokerDataAdapter,
  marketNewsAdapter
);
