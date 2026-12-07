import type { LiquidityTier, StockProfile } from "@/core/types/market";

export interface SectorInfo {
  readonly code: string;
  readonly name: string;
}

export const US_SECTORS: readonly SectorInfo[] = [
  { code: "XLK", name: "Information Technology" },
  { code: "XLC", name: "Communication Services" },
  { code: "XLY", name: "Consumer Discretionary" },
  { code: "XLF", name: "Financials" },
  { code: "XLV", name: "Health Care" },
  { code: "XLI", name: "Industrials" },
  { code: "XLE", name: "Energy" },
  { code: "XLP", name: "Consumer Staples" },
  { code: "XLB", name: "Materials" },
  { code: "XLRE", name: "Real Estate" },
];

export const US_MAJOR_INDICES: readonly {
  readonly code: string;
  readonly label: string;
}[] = [
  { code: "SP500", label: "S&P 500" },
  { code: "NDX100", label: "NASDAQ-100" },
  { code: "DOW30", label: "Dow Jones 30" },
  { code: "SPSH", label: "S&P 500 Shariah (Halal)" },
  { code: "R1000", label: "Russell 1000 Growth/Mid" },
];

type UsTuple = readonly [
  ticker: string,
  name: string,
  sectorCode: string,
  board: "NASDAQ" | "NYSE",
  isSyariah: boolean,
  indices: readonly string[],
  tier: LiquidityTier,
  priceHint: number,
  isCore?: boolean,
];

const SECTOR_NAME_MAP: Readonly<Record<string, string>> = Object.fromEntries(
  US_SECTORS.map((s) => [s.code, s.name])
);

/**
 * 90 Emiten Unggulan & Mid-Cap Wall Street (NYSE & NASDAQ) Lintas 10 Sektor GICS.
 */
const US_TUPLE_DATA: readonly UsTuple[] = [
  // 1. Information Technology (XLK)
  ["NVDA", "NVIDIA Corporation", "XLK", "NASDAQ", true, ["SP500", "NDX100", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 142.8, true],
  ["AAPL", "Apple Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 234.5, true],
  ["MSFT", "Microsoft Corporation", "XLK", "NASDAQ", true, ["SP500", "NDX100", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 428.2, true],
  ["AVGO", "Broadcom Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 178.4, true],
  ["AMD", "Advanced Micro Devices, Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 146.9, true],
  ["ORCL", "Oracle Corporation", "XLK", "NYSE", false, ["SP500", "R1000"], "TIER_1_INSTITUTIONAL", 182.5],
  ["CRM", "Salesforce, Inc.", "XLK", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 332.0],
  ["ADBE", "Adobe Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 514.2],
  ["CSCO", "Cisco Systems, Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 58.6],
  ["IBM", "International Business Machines", "XLK", "NYSE", false, ["SP500", "DOW30", "R1000"], "TIER_1_INSTITUTIONAL", 224.0],
  ["QCOM", "QUALCOMM Incorporated", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 164.5],
  ["TXN", "Texas Instruments Incorporated", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 198.4],
  ["AMAT", "Applied Materials, Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 176.8],
  ["MU", "Micron Technology, Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 104.2],
  ["LRCX", "Lam Research Corporation", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_2_MIDCAP", 78.5],
  ["NOW", "ServiceNow, Inc.", "XLK", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 1025.0],
  ["INTU", "Intuit Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 648.0],
  ["PANW", "Palo Alto Networks, Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_2_MIDCAP", 196.4],
  ["CRWD", "CrowdStrike Holdings, Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_2_MIDCAP", 358.2],
  ["PLTR", "Palantir Technologies Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_2_MIDCAP", 68.4],
  ["INTC", "Intel Corporation", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_2_MIDCAP", 24.2],
  ["SNPS", "Synopsys, Inc.", "XLK", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_2_MIDCAP", 545.0],

  // 2. Communication Services (XLC)
  ["GOOGL", "Alphabet Inc.", "XLC", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 184.6, true],
  ["META", "Meta Platforms, Inc.", "XLC", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 612.3, true],
  ["NFLX", "Netflix, Inc.", "XLC", "NASDAQ", false, ["SP500", "NDX100", "R1000"], "TIER_1_INSTITUTIONAL", 895.4, true],
  ["DIS", "The Walt Disney Company", "XLC", "NYSE", false, ["SP500", "DOW30", "R1000"], "TIER_1_INSTITUTIONAL", 114.5],
  ["TMUS", "T-Mobile US, Inc.", "XLC", "NASDAQ", false, ["SP500", "NDX100", "R1000"], "TIER_1_INSTITUTIONAL", 236.0],
  ["VZ", "Verizon Communications Inc.", "XLC", "NYSE", false, ["SP500", "DOW30", "R1000"], "TIER_1_INSTITUTIONAL", 43.2],
  ["T", "AT&T Inc.", "XLC", "NYSE", false, ["SP500", "R1000"], "TIER_1_INSTITUTIONAL", 23.1],
  ["SPOT", "Spotify Technology S.A.", "XLC", "NYSE", false, ["R1000"], "TIER_2_MIDCAP", 472.0],

  // 3. Consumer Discretionary (XLY)
  ["AMZN", "Amazon.com, Inc.", "XLY", "NASDAQ", false, ["SP500", "NDX100", "DOW30", "R1000"], "TIER_1_INSTITUTIONAL", 214.7, true],
  ["TSLA", "Tesla, Inc.", "XLY", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 345.2, true],
  ["HD", "The Home Depot, Inc.", "XLY", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 412.6, true],
  ["MCD", "McDonald's Corporation", "XLY", "NYSE", false, ["SP500", "DOW30", "R1000"], "TIER_1_INSTITUTIONAL", 296.4],
  ["NKE", "NIKE, Inc.", "XLY", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 78.5],
  ["SBUX", "Starbucks Corporation", "XLY", "NASDAQ", false, ["SP500", "NDX100", "R1000"], "TIER_1_INSTITUTIONAL", 99.8],
  ["LOW", "Lowe's Companies, Inc.", "XLY", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 268.0],
  ["BKNG", "Booking Holdings Inc.", "XLY", "NASDAQ", false, ["SP500", "NDX100", "R1000"], "TIER_1_INSTITUTIONAL", 5120.0],
  ["TJX", "The TJX Companies, Inc.", "XLY", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_2_MIDCAP", 124.5],
  ["CMG", "Chipotle Mexican Grill, Inc.", "XLY", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_2_MIDCAP", 62.4],
  ["ABNB", "Airbnb, Inc.", "XLY", "NASDAQ", false, ["SP500", "NDX100", "R1000"], "TIER_2_MIDCAP", 136.8],

  // 4. Financials (XLF)
  ["JPM", "JPMorgan Chase & Co.", "XLF", "NYSE", false, ["SP500", "DOW30", "R1000"], "TIER_1_INSTITUTIONAL", 244.8, true],
  ["V", "Visa Inc.", "XLF", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 312.4, true],
  ["GS", "The Goldman Sachs Group, Inc.", "XLF", "NYSE", false, ["SP500", "DOW30", "R1000"], "TIER_1_INSTITUTIONAL", 588.5, true],
  ["MA", "Mastercard Incorporated", "XLF", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 524.0],
  ["BAC", "Bank of America Corporation", "XLF", "NYSE", false, ["SP500", "R1000"], "TIER_1_INSTITUTIONAL", 46.5],
  ["WFC", "Wells Fargo & Company", "XLF", "NYSE", false, ["SP500", "R1000"], "TIER_1_INSTITUTIONAL", 74.2],
  ["MS", "Morgan Stanley", "XLF", "NYSE", false, ["SP500", "R1000"], "TIER_1_INSTITUTIONAL", 131.6],
  ["BLK", "BlackRock, Inc.", "XLF", "NYSE", false, ["SP500", "R1000"], "TIER_1_INSTITUTIONAL", 1028.0],
  ["SPGI", "S&P Global Inc.", "XLF", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_2_MIDCAP", 512.0],
  ["AXP", "American Express Company", "XLF", "NYSE", false, ["SP500", "DOW30", "R1000"], "TIER_1_INSTITUTIONAL", 298.5],
  ["PYPL", "PayPal Holdings, Inc.", "XLF", "NASDAQ", false, ["SP500", "NDX100", "R1000"], "TIER_2_MIDCAP", 86.4],

  // 5. Health Care (XLV)
  ["LLY", "Eli Lilly and Company", "XLV", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 815.0, true],
  ["JNJ", "Johnson & Johnson", "XLV", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 154.2, true],
  ["UNH", "UnitedHealth Group Incorporated", "XLV", "NYSE", false, ["SP500", "DOW30", "R1000"], "TIER_1_INSTITUTIONAL", 562.3, true],
  ["ABBV", "AbbVie Inc.", "XLV", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 178.5],
  ["MRK", "Merck & Co., Inc.", "XLV", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 102.4],
  ["TMO", "Thermo Fisher Scientific Inc.", "XLV", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 538.0],
  ["ABT", "Abbott Laboratories", "XLV", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 116.8],
  ["ISRG", "Intuitive Surgical, Inc.", "XLV", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_2_MIDCAP", 542.0],
  ["PFE", "Pfizer Inc.", "XLV", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 26.4],
  ["AMGN", "Amgen Inc.", "XLV", "NASDAQ", true, ["SP500", "NDX100", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 282.5],

  // 6. Industrials (XLI)
  ["CAT", "Caterpillar Inc.", "XLI", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 392.1, true],
  ["GE", "GE Aerospace", "XLI", "NYSE", false, ["SP500", "R1000"], "TIER_1_INSTITUTIONAL", 182.4, true],
  ["UBER", "Uber Technologies, Inc.", "XLI", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 71.8],
  ["RTX", "RTX Corporation", "XLI", "NYSE", false, ["SP500", "R1000"], "TIER_1_INSTITUTIONAL", 121.5],
  ["HON", "Honeywell International Inc.", "XLI", "NASDAQ", false, ["SP500", "NDX100", "DOW30", "R1000"], "TIER_1_INSTITUTIONAL", 228.4],
  ["UNP", "Union Pacific Corporation", "XLI", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 242.0],
  ["DE", "Deere & Company", "XLI", "NYSE", false, ["SP500", "R1000"], "TIER_2_MIDCAP", 446.0],
  ["LMT", "Lockheed Martin Corporation", "XLI", "NYSE", false, ["SP500", "R1000"], "TIER_1_INSTITUTIONAL", 518.0],
  ["ETN", "Eaton Corporation plc", "XLI", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_2_MIDCAP", 364.5],
  ["BA", "The Boeing Company", "XLI", "NYSE", false, ["SP500", "DOW30", "R1000"], "TIER_2_MIDCAP", 158.2],

  // 7. Energy (XLE)
  ["XOM", "Exxon Mobil Corporation", "XLE", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 118.6, true],
  ["CVX", "Chevron Corporation", "XLE", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 161.2, true],
  ["COP", "ConocoPhillips", "XLE", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 106.4],
  ["SLB", "Schlumberger Limited", "XLE", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_2_MIDCAP", 42.8],
  ["EOG", "EOG Resources, Inc.", "XLE", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_2_MIDCAP", 129.5],

  // 8. Consumer Staples (XLP)
  ["PG", "The Procter & Gamble Company", "XLP", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 172.8, true],
  ["COST", "Costco Wholesale Corporation", "XLP", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 964.5, true],
  ["WMT", "Walmart Inc.", "XLP", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 92.4],
  ["KO", "The Coca-Cola Company", "XLP", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 63.8],
  ["PEP", "PepsiCo, Inc.", "XLP", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 161.5],
  ["CL", "Colgate-Palmolive Company", "XLP", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_2_MIDCAP", 94.2],

  // 9. Materials (XLB)
  ["LIN", "Linde plc", "XLB", "NASDAQ", true, ["SP500", "NDX100", "SPSH", "R1000"], "TIER_1_INSTITUTIONAL", 458.0, true],
  ["SHW", "The Sherwin-Williams Company", "XLB", "NYSE", true, ["SP500", "DOW30", "SPSH", "R1000"], "TIER_2_MIDCAP", 384.0],
  ["FCX", "Freeport-McMoRan Inc.", "XLB", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_2_MIDCAP", 43.6],
  ["NEM", "Newmont Corporation", "XLB", "NYSE", true, ["SP500", "SPSH", "R1000"], "TIER_2_MIDCAP", 42.1],

  // 10. Real Estate (XLRE)
  ["PLD", "Prologis, Inc.", "XLRE", "NYSE", false, ["SP500", "R1000"], "TIER_1_INSTITUTIONAL", 116.8, true],
  ["AMT", "American Tower Corporation", "XLRE", "NYSE", false, ["SP500", "R1000"], "TIER_2_MIDCAP", 204.5],
  ["EQIX", "Equinix, Inc.", "XLRE", "NASDAQ", false, ["SP500", "R1000"], "TIER_2_MIDCAP", 942.0],
];

export const US_SCREENER_UNIVERSE: readonly StockProfile[] = US_TUPLE_DATA.map(
  ([ticker, name, sectorCode, board, isSyariah, indices, liquidityTier]) => ({
    ticker,
    name,
    region: "US",
    currency: "USD",
    sector: SECTOR_NAME_MAP[sectorCode] ?? "Information Technology",
    sectorCode,
    isSyariah,
    board,
    indices,
    lotSize: 1,
    liquidityTier,
  })
);

export const US_POPULAR_STOCKS: readonly StockProfile[] = US_TUPLE_DATA.filter(
  (row) => Boolean(row[8])
).map(
  ([ticker, name, sectorCode, board, isSyariah, indices, liquidityTier]) => ({
    ticker,
    name,
    region: "US",
    currency: "USD",
    sector: SECTOR_NAME_MAP[sectorCode] ?? "Information Technology",
    sectorCode,
    isSyariah,
    board,
    indices,
    lotSize: 1,
    liquidityTier,
  })
);

export const US_BASE_PRICE_HINTS: Record<string, number> = {
  SPX: 5980.5,
  ...Object.fromEntries(US_TUPLE_DATA.map((row) => [row[0], row[7]])),
};
