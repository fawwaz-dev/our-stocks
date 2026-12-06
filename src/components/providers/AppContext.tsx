"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import type { InvestmentHorizon, MarketRegion } from "@/core/types/market";

interface AppContextValue {
  readonly region: MarketRegion;
  readonly setRegion: (r: MarketRegion) => void;
  readonly horizon: InvestmentHorizon;
  readonly setHorizon: (h: InvestmentHorizon) => void;
  readonly activeTicker: string;
  readonly activeSector: string;
  readonly recordViewedStock: (
    region: MarketRegion,
    ticker: string,
    sector: string
  ) => void;
  readonly defaultTickerForRegion: (r: MarketRegion) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { readonly children: ReactNode }) {
  const [region, setRegion] = useState<MarketRegion>("IDX");
  const [horizon, setHorizon] = useState<InvestmentHorizon>("MEDIUM_SWING");

  // Ingat ticker & sektor terakhir per masing-masing negara agar perpindahan IDX <-> US mulus
  const [lastIdxTicker, setLastIdxTicker] = useState("BBCA");
  const [lastIdxSector, setLastIdxSector] = useState("Financials");
  const [lastUsTicker, setLastUsTicker] = useState("NVDA");
  const [lastUsSector, setLastUsSector] = useState("Information Technology");

  const recordViewedStock = useCallback(
    (stockRegion: MarketRegion, ticker: string, sector: string) => {
      setRegion(stockRegion);
      if (stockRegion === "US") {
        setLastUsTicker(ticker);
        setLastUsSector(sector);
      } else {
        setLastIdxTicker(ticker);
        setLastIdxSector(sector);
      }
    },
    []
  );

  const defaultTickerForRegion = useCallback(
    (r: MarketRegion) => (r === "US" ? lastUsTicker : lastIdxTicker),
    [lastUsTicker, lastIdxTicker]
  );

  const activeTicker = region === "US" ? lastUsTicker : lastIdxTicker;
  const activeSector = region === "US" ? lastUsSector : lastIdxSector;

  return (
    <AppContext.Provider
      value={{
        region,
        setRegion,
        horizon,
        setHorizon,
        activeTicker,
        activeSector,
        recordViewedStock,
        defaultTickerForRegion,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppContext must be used inside AppProvider");
  }
  return ctx;
}
