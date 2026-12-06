import type { MarketRegion, StockProfile } from "@/core/types/market";
import { US_POPULAR_STOCKS } from "./us-directory";

export interface IdxSectorInfo {
  readonly code: string;
  readonly name: string;
}

export const IDX_SECTORS: readonly IdxSectorInfo[] = [
  { code: "IDXFIN", name: "Financials" },
  { code: "IDXENERGY", name: "Energy" },
  { code: "IDXBASIC", name: "Basic Materials" },
  { code: "IDXINFRA", name: "Infrastructures" },
  { code: "IDXNONCYC", name: "Consumer Non-Cyclicals" },
  { code: "IDXCYC", name: "Consumer Cyclicals" },
  { code: "IDXHEALTH", name: "Healthcare" },
  { code: "IDXPROP", name: "Properties & Real Estate" },
  { code: "IDXINDUST", name: "Industrials" },
  { code: "IDXTECH", name: "Technology" },
];

export const IDX_MAJOR_INDICES: readonly {
  readonly code: string;
  readonly label: string;
}[] = [
  { code: "LQ45", label: "LQ45 (Likuid Utama)" },
  { code: "IDX30", label: "IDX30 (Bluechip Inti)" },
  { code: "ISSI", label: "ISSI (Saham Syariah)" },
  { code: "JII", label: "JII (Jakarta Islamic Index 30)" },
  { code: "IDXHIDIV20", label: "IDX High Dividend 20" },
  { code: "IDXBUMN20", label: "IDX BUMN20" },
  { code: "KOMPAS100", label: "KOMPAS100" },
];

const RAW_IDX_STOCKS: readonly Omit<StockProfile, "region" | "currency">[] = [
  {
    ticker: "BBCA",
    name: "Bank Central Asia Tbk.",
    sector: "Financials",
    sectorCode: "IDXFIN",
    isSyariah: false,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "IDXHIDIV20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "BBRI",
    name: "Bank Rakyat Indonesia (Persero) Tbk.",
    sector: "Financials",
    sectorCode: "IDXFIN",
    isSyariah: false,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "BMRI",
    name: "Bank Mandiri (Persero) Tbk.",
    sector: "Financials",
    sectorCode: "IDXFIN",
    isSyariah: false,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "BBNI",
    name: "Bank Negara Indonesia (Persero) Tbk.",
    sector: "Financials",
    sectorCode: "IDXFIN",
    isSyariah: false,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "BRIS",
    name: "Bank Syariah Indonesia Tbk.",
    sector: "Financials",
    sectorCode: "IDXFIN",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "ISSI", "JII", "IDXBUMN20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "ADRO",
    name: "Alamtri Resources Indonesia Tbk.",
    sector: "Energy",
    sectorCode: "IDXENERGY",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "PGAS",
    name: "Perusahaan Gas Negara Tbk.",
    sector: "Energy",
    sectorCode: "IDXENERGY",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "PTBA",
    name: "Bukit Asam Tbk.",
    sector: "Energy",
    sectorCode: "IDXENERGY",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "MEDC",
    name: "Medco Energi Internasional Tbk.",
    sector: "Energy",
    sectorCode: "IDXENERGY",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "ISSI", "JII", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "AMMN",
    name: "Amman Mineral Internasional Tbk.",
    sector: "Basic Materials",
    sectorCode: "IDXBASIC",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "ANTM",
    name: "Aneka Tambang Tbk.",
    sector: "Basic Materials",
    sectorCode: "IDXBASIC",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "ISSI", "JII", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "MDKA",
    name: "Merdeka Copper Gold Tbk.",
    sector: "Basic Materials",
    sectorCode: "IDXBASIC",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "INCO",
    name: "Vale Indonesia Tbk.",
    sector: "Basic Materials",
    sectorCode: "IDXBASIC",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "ISSI", "JII", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "TLKM",
    name: "Telkom Indonesia (Persero) Tbk.",
    sector: "Infrastructures",
    sectorCode: "IDXINFRA",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "BREN",
    name: "Barito Renewables Energy Tbk.",
    sector: "Infrastructures",
    sectorCode: "IDXINFRA",
    isSyariah: true,
    board: "UTAMA",
    indices: ["ISSI", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "PGEO",
    name: "Pertamina Geothermal Energy Tbk.",
    sector: "Infrastructures",
    sectorCode: "IDXINFRA",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "ISSI", "JII", "IDXBUMN20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "ISAT",
    name: "Indosat Tbk.",
    sector: "Infrastructures",
    sectorCode: "IDXINFRA",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "ICBP",
    name: "Indofood CBP Sukses Makmur Tbk.",
    sector: "Consumer Non-Cyclicals",
    sectorCode: "IDXNONCYC",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "CPIN",
    name: "Charoen Pokphand Indonesia Tbk.",
    sector: "Consumer Non-Cyclicals",
    sectorCode: "IDXNONCYC",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "MAPI",
    name: "Mitra Adiperkasa Tbk.",
    sector: "Consumer Cyclicals",
    sectorCode: "IDXCYC",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "ISSI", "JII", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "ACES",
    name: "Aspirasi Hidup Indonesia Tbk.",
    sector: "Consumer Cyclicals",
    sectorCode: "IDXCYC",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "KLBF",
    name: "Kalbe Farma Tbk.",
    sector: "Healthcare",
    sectorCode: "IDXHEALTH",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "CTRA",
    name: "Ciputra Development Tbk.",
    sector: "Properties & Real Estate",
    sectorCode: "IDXPROP",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "ISSI", "JII", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "ASII",
    name: "Astra International Tbk.",
    sector: "Industrials",
    sectorCode: "IDXINDUST",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "UNTR",
    name: "United Tractors Tbk.",
    sector: "Industrials",
    sectorCode: "IDXINDUST",
    isSyariah: true,
    board: "UTAMA",
    indices: ["LQ45", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"],
    lotSize: 100,
  },
  {
    ticker: "GOTO",
    name: "GoTo Gojek Tokopedia Tbk.",
    sector: "Technology",
    sectorCode: "IDXTECH",
    isSyariah: false,
    board: "EKONOMI_BARU",
    indices: ["LQ45", "IDX30", "KOMPAS100"],
    lotSize: 100,
  },
];

export const IDX_POPULAR_STOCKS: readonly StockProfile[] = RAW_IDX_STOCKS.map(
  (s) => ({
    ...s,
    region: "IDX",
    currency: "IDR",
  })
);

/**
 * Resolusi cerdas profil saham lintas bursa (IDX Indonesia & US Wall Street):
 * - Jika berakhiran .JK -> pasti IDX
 * - Jika ditemukan di direktori populer IDX atau US -> gunakan pasar yang cocok
 * - Jika ticker baru (custom), ikuti `preferredRegion` pengguna
 */
export function resolveGlobalStockProfile(
  rawTicker: string,
  preferredRegion: MarketRegion = "IDX"
): StockProfile {
  const trimmed = rawTicker.trim().toUpperCase();
  const forcedIdx = /\.JK$/i.test(trimmed);
  const clean = trimmed.replace(/\.JK$/i, "");

  // Benchmark Indices
  if (clean === "IHSG" || clean === "^JKSE" || clean === "JKSE") {
    return {
      ticker: "IHSG",
      name: "IDX Composite (IHSG)",
      region: "IDX",
      currency: "IDR",
      sector: "Benchmark",
      sectorCode: "IHSG",
      isSyariah: false,
      board: "UTAMA",
      indices: [],
      lotSize: 100,
    };
  }

  if (clean === "SPX" || clean === "^GSPC" || clean === "GSPC" || clean === "SP500") {
    return {
      ticker: "SPX",
      name: "S&P 500 Index",
      region: "US",
      currency: "USD",
      sector: "Benchmark",
      sectorCode: "SPX",
      isSyariah: false,
      board: "NYSE",
      indices: [],
      lotSize: 1,
    };
  }

  if (!forcedIdx) {
    if (preferredRegion === "US") {
      const usMatch = US_POPULAR_STOCKS.find((s) => s.ticker === clean);
      if (usMatch) return usMatch;
      const idxMatch = IDX_POPULAR_STOCKS.find((s) => s.ticker === clean);
      if (idxMatch) return idxMatch;
    } else {
      const idxMatch = IDX_POPULAR_STOCKS.find((s) => s.ticker === clean);
      if (idxMatch) return idxMatch;
      const usMatch = US_POPULAR_STOCKS.find((s) => s.ticker === clean);
      if (usMatch) return usMatch;
    }
  } else {
    const idxMatch = IDX_POPULAR_STOCKS.find((s) => s.ticker === clean);
    if (idxMatch) return idxMatch;
  }

  // Fallback untuk custom ticker di luar daftar direktori bawaan
  if (!forcedIdx && preferredRegion === "US") {
    return {
      ticker: clean,
      name: `${clean} Corp. (US Equity)`,
      region: "US",
      currency: "USD",
      sector: "Information Technology",
      sectorCode: "XLK",
      isSyariah: true,
      board: "NASDAQ",
      indices: ["SP500"],
      lotSize: 1,
    };
  }

  const isConventionalBank =
    /^BB|^BM|^BN|^BJ|^BD|^PNBN|^NISP|^MAYA/.test(clean) && clean !== "BRIS";
  return {
    ticker: clean,
    name: `${clean} Tbk.`,
    region: "IDX",
    currency: "IDR",
    sector: "Industrials",
    sectorCode: "IDXINDUST",
    isSyariah: !isConventionalBank,
    board: "UTAMA",
    indices: !isConventionalBank ? ["ISSI"] : [],
    lotSize: 100,
  };
}

export function roundToIdxTick(price: number): number {
  const safe = Math.max(50, price);
  if (safe < 200) return Math.round(safe);
  if (safe < 500) return Math.round(safe / 2) * 2;
  if (safe < 2000) return Math.round(safe / 5) * 5;
  if (safe < 5000) return Math.round(safe / 10) * 10;
  return Math.round(safe / 25) * 25;
}
