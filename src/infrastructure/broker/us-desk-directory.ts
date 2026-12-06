import type { BrokerMetadata } from "@/core/types/broker";

/**
 * Direktori Institutional Prime Desks, Electronic Market Makers / Dark Pool ATS,
 * dan Retail Execution Wholesalers di Pasar Ekuitas Amerika Serikat (Wall Street).
 */
export const US_INSTITUTIONAL_DESKS: readonly BrokerMetadata[] = [
  // Global Sovereign / Cross-Border Institutional Prime Desks
  { code: "UBSS", name: "UBS Securities Prime Desk", category: "FOREIGN_INSTITUTION" },
  { code: "DBAB", name: "Deutsche Bank Global Markets", category: "FOREIGN_INSTITUTION" },
  { code: "BARC", name: "Barclays Capital Institutional", category: "FOREIGN_INSTITUTION" },
  { code: "BNPP", name: "BNP Paribas Prime Brokerage", category: "FOREIGN_INSTITUTION" },
  { code: "HSBC", name: "HSBC Global Markets Desk", category: "FOREIGN_INSTITUTION" },

  // Domestic US Bulge-Bracket & Institutional Market Makers / Dark Pools
  { code: "GSCO", name: "Goldman Sachs & Co. Execution", category: "LOCAL_INSTITUTION" },
  { code: "MSCO", name: "Morgan Stanley Institutional", category: "LOCAL_INSTITUTION" },
  { code: "JPMS", name: "J.P. Morgan Securities LLC", category: "LOCAL_INSTITUTION" },
  { code: "BAML", name: "BofA Securities Block Desk", category: "LOCAL_INSTITUTION" },
  { code: "CTDL", name: "Citadel Securities Institutional", category: "LOCAL_INSTITUTION" },
  { code: "VIRT", name: "Virtu Americas Liquidity", category: "LOCAL_INSTITUTION" },

  // US Retail Broker-Dealers
  { code: "HOOD", name: "Robinhood Financial Retail", category: "RETAIL" },
  { code: "SCHW", name: "Charles Schwab Retail Flow", category: "RETAIL" },
  { code: "IBKR", name: "Interactive Brokers Retail", category: "RETAIL" },
  { code: "FIDO", name: "Fidelity Retail Brokerage", category: "RETAIL" },
  { code: "ETRD", name: "E*TRADE Retail Securities", category: "RETAIL" },
  { code: "WBUL", name: "Webull Financial Retail", category: "RETAIL" },
];
