import type {
  LiquidityTier,
  ListingBoard,
  MarketRegion,
  StockProfile,
} from "@/core/types/market";
import { US_POPULAR_STOCKS, US_SCREENER_UNIVERSE } from "./us-directory";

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
  { code: "IDX80", label: "IDX80 (80 Saham Likuid)" },
  { code: "IDX30", label: "IDX30 (Bluechip Inti)" },
  { code: "KOMPAS100", label: "KOMPAS100" },
  { code: "ISSI", label: "ISSI (Saham Syariah)" },
  { code: "JII", label: "JII (Jakarta Islamic Index 30)" },
  { code: "IDXHIDIV20", label: "IDX High Dividend 20" },
  { code: "IDXBUMN20", label: "IDX BUMN20" },
];

type IdxTuple = readonly [
  ticker: string,
  name: string,
  sectorCode: string,
  board: ListingBoard,
  isSyariah: boolean,
  indices: readonly string[],
  tier: LiquidityTier,
  priceHint: number,
  isCore?: boolean,
];

const IDX_SECTOR_MAP: Readonly<Record<string, string>> = Object.fromEntries(
  IDX_SECTORS.map((s) => [s.code, s.name])
);

/**
 * 116 Emiten Aktif Bursa Efek Indonesia (BEI) Lintas 10 Sektor:
 * Mencakup LQ45, IDX80, KOMPAS100, JII, ISSI Likuid, High Dividend, & Lapis Dua Populer.
 */
const IDX_TUPLE_DATA: readonly IdxTuple[] = [
  // 1. Financials (IDXFIN)
  ["BBCA", "Bank Central Asia Tbk.", "IDXFIN", "UTAMA", false, ["LQ45", "IDX80", "IDX30", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 9650, true],
  ["BBRI", "Bank Rakyat Indonesia (Persero) Tbk.", "IDXFIN", "UTAMA", false, ["LQ45", "IDX80", "IDX30", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 4380, true],
  ["BMRI", "Bank Mandiri (Persero) Tbk.", "IDXFIN", "UTAMA", false, ["LQ45", "IDX80", "IDX30", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 6150, true],
  ["BBNI", "Bank Negara Indonesia (Persero) Tbk.", "IDXFIN", "UTAMA", false, ["LQ45", "IDX80", "IDX30", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 4720, true],
  ["BRIS", "Bank Syariah Indonesia Tbk.", "IDXFIN", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2850, true],
  ["BBTN", "Bank Tabungan Negara (Persero) Tbk.", "IDXFIN", "UTAMA", false, ["LQ45", "IDX80", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1240],
  ["BDMN", "Bank Danamon Indonesia Tbk.", "IDXFIN", "UTAMA", false, ["IDX80", "KOMPAS100"], "TIER_2_MIDCAP", 2580],
  ["BNGA", "Bank CIMB Niaga Tbk.", "IDXFIN", "UTAMA", false, ["IDX80", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1820],
  ["NISP", "Bank OCBC NISP Tbk.", "IDXFIN", "UTAMA", false, ["IDX80", "KOMPAS100"], "TIER_2_MIDCAP", 1310],
  ["BTPS", "Bank BTPN Syariah Tbk.", "IDXFIN", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 1080],
  ["ARTO", "Bank Jago Tbk.", "IDXFIN", "UTAMA", false, ["LQ45", "IDX80", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2480],
  ["BFIN", "BFI Finance Indonesia Tbk.", "IDXFIN", "UTAMA", false, ["IDX80", "KOMPAS100"], "TIER_2_MIDCAP", 940],
  ["ADMF", "Adira Dinamika Multi Finance Tbk.", "IDXFIN", "UTAMA", false, ["IDXHIDIV20"], "TIER_2_MIDCAP", 10850],
  ["TUGU", "Asuransi Tugu Pratama Indonesia Tbk.", "IDXFIN", "UTAMA", false, ["KOMPAS100"], "TIER_2_MIDCAP", 1120],
  ["PNLF", "Panin Financial Tbk.", "IDXFIN", "UTAMA", false, ["IDX80", "KOMPAS100"], "TIER_2_MIDCAP", 412],
  ["BJBR", "BPD Jawa Barat dan Banten Tbk.", "IDXFIN", "UTAMA", false, ["IDXHIDIV20", "KOMPAS100"], "TIER_2_MIDCAP", 965],
  ["BJTM", "BPD Jawa Timur Tbk.", "IDXFIN", "UTAMA", false, ["IDXHIDIV20", "KOMPAS100"], "TIER_2_MIDCAP", 565],

  // 2. Energy (IDXENERGY)
  ["ADRO", "Alamtri Resources Indonesia Tbk.", "IDXENERGY", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2560, true],
  ["PGAS", "Perusahaan Gas Negara Tbk.", "IDXENERGY", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1580, true],
  ["PTBA", "Bukit Asam Tbk.", "IDXENERGY", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2740, true],
  ["MEDC", "Medco Energi Internasional Tbk.", "IDXENERGY", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1290, true],
  ["ITMG", "Indo Tambangraya Megah Tbk.", "IDXENERGY", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 26800],
  ["AKRA", "AKR Corporindo Tbk.", "IDXENERGY", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1360],
  ["HRUM", "Harum Energy Tbk.", "IDXENERGY", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1180],
  ["INDY", "Indika Energy Tbk.", "IDXENERGY", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 1490],
  ["BUMI", "Bumi Resources Tbk.", "IDXENERGY", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 138],
  ["ELSA", "Elnusa Tbk.", "IDXENERGY", "UTAMA", true, ["IDX80", "ISSI", "IDXBUMN20", "KOMPAS100"], "TIER_2_MIDCAP", 468],
  ["ENRG", "Energi Mega Persada Tbk.", "IDXENERGY", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 264],
  ["RAJA", "Rukun Raharja Tbk.", "IDXENERGY", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 2180],
  ["DOID", "Delta Dunia Makmur Tbk.", "IDXENERGY", "UTAMA", false, ["KOMPAS100"], "TIER_2_MIDCAP", 620],
  ["TOBA", "TBS Energi Utama Tbk.", "IDXENERGY", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 510],
  ["DEWA", "Darma Henwa Tbk.", "IDXENERGY", "UTAMA", true, ["ISSI"], "TIER_2_MIDCAP", 114],

  // 3. Basic Materials (IDXBASIC)
  ["AMMN", "Amman Mineral Internasional Tbk.", "IDXBASIC", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 8800, true],
  ["ANTM", "Aneka Tambang Tbk.", "IDXBASIC", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1620, true],
  ["MDKA", "Merdeka Copper Gold Tbk.", "IDXBASIC", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2150, true],
  ["INCO", "Vale Indonesia Tbk.", "IDXBASIC", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 3780, true],
  ["MBMA", "Merdeka Battery Materials Tbk.", "IDXBASIC", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 535],
  ["NCKL", "Trimegah Bangun Persada Tbk.", "IDXBASIC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 865],
  ["TINS", "Timah Tbk.", "IDXBASIC", "UTAMA", true, ["IDX80", "ISSI", "IDXBUMN20", "KOMPAS100"], "TIER_2_MIDCAP", 1190],
  ["BRPT", "Barito Pacific Tbk.", "IDXBASIC", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 960],
  ["TPIA", "Chandra Asri Pacific Tbk.", "IDXBASIC", "UTAMA", true, ["ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 7450],
  ["SMGR", "Semen Indonesia (Persero) Tbk.", "IDXBASIC", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 3420],
  ["INTP", "Indocement Tunggal Prakarsa Tbk.", "IDXBASIC", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 6850],
  ["INKP", "Indah Kiat Pulp & Paper Tbk.", "IDXBASIC", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 7125],
  ["TKIM", "Pabrik Kertas Tjiwi Kimia Tbk.", "IDXBASIC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 6350],
  ["ESSA", "ESSA Industries Indonesia Tbk.", "IDXBASIC", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 830],
  ["AVIA", "Avia Avian Tbk.", "IDXBASIC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 486],
  ["BRMS", "Bumi Resources Minerals Tbk.", "IDXBASIC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 384],
  ["PSAB", "J Resources Asia Pasifik Tbk.", "IDXBASIC", "UTAMA", true, ["ISSI"], "TIER_2_MIDCAP", 296],

  // 4. Infrastructures (IDXINFRA)
  ["TLKM", "Telkom Indonesia (Persero) Tbk.", "IDXINFRA", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXHIDIV20", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2780, true],
  ["BREN", "Barito Renewables Energy Tbk.", "IDXINFRA", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 7400, true],
  ["PGEO", "Pertamina Geothermal Energy Tbk.", "IDXINFRA", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1120, true],
  ["ISAT", "Indosat Tbk.", "IDXINFRA", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2360, true],
  ["EXCL", "XL Axiata Tbk.", "IDXINFRA", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2240],
  ["MTEL", "Dayamitra Telekomunikasi Tbk.", "IDXINFRA", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 645],
  ["TOWR", "Sarana Menara Nusantara Tbk.", "IDXINFRA", "UTAMA", false, ["LQ45", "IDX80", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 725],
  ["TBIG", "Tower Bersama Infrastructure Tbk.", "IDXINFRA", "UTAMA", false, ["IDX80", "KOMPAS100"], "TIER_2_MIDCAP", 1940],
  ["JSMR", "Jasa Marga (Persero) Tbk.", "IDXINFRA", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "IDXBUMN20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 4580],
  ["ADHI", "Adhi Karya (Persero) Tbk.", "IDXINFRA", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 272],
  ["PTPP", "PP (Persero) Tbk.", "IDXINFRA", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 386],
  ["TOTL", "Total Bangun Persada Tbk.", "IDXINFRA", "UTAMA", true, ["ISSI"], "TIER_2_MIDCAP", 685],

  // 5. Consumer Non-Cyclicals (IDXNONCYC)
  ["ICBP", "Indofood CBP Sukses Makmur Tbk.", "IDXNONCYC", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 11400, true],
  ["CPIN", "Charoen Pokphand Indonesia Tbk.", "IDXNONCYC", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 4820, true],
  ["INDF", "Indofood Sukses Makmur Tbk.", "IDXNONCYC", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 7650],
  ["AMRT", "Sumber Alfaria Trijaya Tbk.", "IDXNONCYC", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2940],
  ["MYOR", "Mayora Indah Tbk.", "IDXNONCYC", "UTAMA", true, ["IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2680],
  ["UNVR", "Unilever Indonesia Tbk.", "IDXNONCYC", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1890],
  ["JPFA", "Japfa Comfeed Indonesia Tbk.", "IDXNONCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1780],
  ["SIDO", "Industri Jamu dan Farmasi Sido Muncul Tbk.", "IDXNONCYC", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 595],
  ["CMRY", "Cisarua Mountain Dairy Tbk.", "IDXNONCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 5250],
  ["ULTJ", "Ultra Jaya Milk Industry Tbk.", "IDXNONCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 1760],
  ["MIDI", "Midi Utama Indonesia Tbk.", "IDXNONCYC", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 436],
  ["CLEO", "Sariguna Primatirta Tbk.", "IDXNONCYC", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 1320],
  ["TAPG", "Triputra Agro Persada Tbk.", "IDXNONCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 895],
  ["LSIP", "PP London Sumatra Indonesia Tbk.", "IDXNONCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 1085],
  ["AALI", "Astra Agro Lestari Tbk.", "IDXNONCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 6250],
  ["DSNG", "Dharma Satya Nusantara Tbk.", "IDXNONCYC", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 1040],
  ["HMSP", "HM Sampoerna Tbk.", "IDXNONCYC", "UTAMA", false, ["IDX80", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 675],
  ["GGRM", "Gudang Garam Tbk.", "IDXNONCYC", "UTAMA", false, ["IDX80", "KOMPAS100"], "TIER_2_MIDCAP", 13400],

  // 6. Consumer Cyclicals (IDXCYC)
  ["MAPI", "Mitra Adiperkasa Tbk.", "IDXCYC", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1460, true],
  ["ACES", "Aspirasi Hidup Indonesia Tbk.", "IDXCYC", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 815, true],
  ["MAPA", "Map Aktif Adiperkasa Tbk.", "IDXCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 920],
  ["ERAA", "Erajaya Swasembada Tbk.", "IDXCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 434],
  ["AUTO", "Astra Otoparts Tbk.", "IDXCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 2320],
  ["DRMA", "Dharma Polimetal Tbk.", "IDXCYC", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 1045],
  ["SMSM", "Selamat Sempurna Tbk.", "IDXCYC", "UTAMA", true, ["ISSI", "IDXHIDIV20"], "TIER_2_MIDCAP", 1920],
  ["SCMA", "Surya Citra Media Tbk.", "IDXCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 148],
  ["MNCN", "Media Nusantara Citra Tbk.", "IDXCYC", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 316],
  ["LPPF", "Matahari Department Store Tbk.", "IDXCYC", "UTAMA", true, ["ISSI", "IDXHIDIV20"], "TIER_2_MIDCAP", 1540],

  // 7. Healthcare (IDXHEALTH)
  ["KLBF", "Kalbe Farma Tbk.", "IDXHEALTH", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1410, true],
  ["MIKA", "Mitra Keluarga Karyasehat Tbk.", "IDXHEALTH", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 2680],
  ["SILO", "Siloam International Hospitals Tbk.", "IDXHEALTH", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 3020],
  ["HEAL", "Medikaloka Hermina Tbk.", "IDXHEALTH", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 1480],
  ["TSPC", "Tempo Scan Pacific Tbk.", "IDXHEALTH", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 2560],
  ["PRDA", "Prodia Widyahusada Tbk.", "IDXHEALTH", "UTAMA", true, ["ISSI"], "TIER_2_MIDCAP", 2890],

  // 8. Properties & Real Estate (IDXPROP)
  ["CTRA", "Ciputra Development Tbk.", "IDXPROP", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "JII", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1140, true],
  ["BSDE", "Bumi Serpong Damai Tbk.", "IDXPROP", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 1035],
  ["SMRA", "Summarecon Agung Tbk.", "IDXPROP", "UTAMA", true, ["LQ45", "IDX80", "ISSI", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 560],
  ["PWON", "Pakuwon Jati Tbk.", "IDXPROP", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 426],
  ["PANI", "Pantai Indah Kapuk Dua Tbk.", "IDXPROP", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 14600],
  ["DMAS", "Puradelta Lestari Tbk.", "IDXPROP", "UTAMA", true, ["ISSI", "IDXHIDIV20", "KOMPAS100"], "TIER_2_MIDCAP", 161],
  ["SSIA", "Surya Semesta Internusa Tbk.", "IDXPROP", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 1160],
  ["ASRI", "Alam Sutera Realty Tbk.", "IDXPROP", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 158],

  // 9. Industrials (IDXINDUST)
  ["ASII", "Astra International Tbk.", "IDXINDUST", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 4950, true],
  ["UNTR", "United Tractors Tbk.", "IDXINDUST", "UTAMA", true, ["LQ45", "IDX80", "IDX30", "ISSI", "JII", "IDXHIDIV20", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 26500, true],
  ["BIRD", "Blue Bird Tbk.", "IDXINDUST", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 1920],
  ["ASSA", "Adi Sarana Armada Tbk.", "IDXINDUST", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 745],
  ["SMDR", "Samudera Indonesia Tbk.", "IDXINDUST", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 326],
  ["TMAS", "Temas Tbk.", "IDXINDUST", "UTAMA", true, ["ISSI"], "TIER_2_MIDCAP", 152],
  ["HEXA", "Hexindo Adiperkasa Tbk.", "IDXINDUST", "UTAMA", true, ["ISSI", "IDXHIDIV20"], "TIER_2_MIDCAP", 5650],
  ["ARNA", "Arwana Citramulia Tbk.", "IDXINDUST", "UTAMA", true, ["ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 715],

  // 10. Technology (IDXTECH)
  ["GOTO", "GoTo Gojek Tokopedia Tbk.", "IDXTECH", "EKONOMI_BARU", false, ["LQ45", "IDX80", "IDX30", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 76, true],
  ["BUKA", "Bukalapak.com Tbk.", "IDXTECH", "EKONOMI_BARU", false, ["LQ45", "IDX80", "KOMPAS100"], "TIER_1_INSTITUTIONAL", 124],
  ["EMTK", "Elang Mahkota Teknologi Tbk.", "IDXTECH", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 492],
  ["MTDL", "Metrodata Electronics Tbk.", "IDXTECH", "UTAMA", true, ["IDX80", "ISSI", "KOMPAS100"], "TIER_2_MIDCAP", 635],
  ["WIFI", "Solusi Sinergi Digital Tbk.", "IDXTECH", "PENGEMBANGAN", true, ["ISSI"], "TIER_2_MIDCAP", 418],
  ["MLPT", "Multipolar Technology Tbk.", "IDXTECH", "UTAMA", true, ["ISSI"], "TIER_2_MIDCAP", 1850],
];

export const IDX_SCREENER_UNIVERSE: readonly StockProfile[] =
  IDX_TUPLE_DATA.map(
    ([ticker, name, sectorCode, board, isSyariah, indices, liquidityTier]) => ({
      ticker,
      name,
      region: "IDX",
      currency: "IDR",
      sector: IDX_SECTOR_MAP[sectorCode] ?? "Industrials",
      sectorCode,
      isSyariah,
      board,
      indices,
      lotSize: 100,
      liquidityTier,
    })
  );

export const IDX_POPULAR_STOCKS: readonly StockProfile[] =
  IDX_TUPLE_DATA.filter((row) => Boolean(row[8])).map(
    ([ticker, name, sectorCode, board, isSyariah, indices, liquidityTier]) => ({
      ticker,
      name,
      region: "IDX",
      currency: "IDR",
      sector: IDX_SECTOR_MAP[sectorCode] ?? "Industrials",
      sectorCode,
      isSyariah,
      board,
      indices,
      lotSize: 100,
      liquidityTier,
    })
  );

export const IDX_BASE_PRICE_HINTS: Record<string, number> = {
  IHSG: 7280,
  ...Object.fromEntries(IDX_TUPLE_DATA.map((row) => [row[0], row[7]])),
};

const IDX_LOOKUP = new Map(IDX_SCREENER_UNIVERSE.map((s) => [s.ticker, s]));
const US_LOOKUP = new Map(US_SCREENER_UNIVERSE.map((s) => [s.ticker, s]));

/**
 * Resolusi cerdas profil saham lintas bursa (IDX Indonesia & US Wall Street):
 * Mencari di seluruh 205+ emiten direktori penuh (IDX_SCREENER_UNIVERSE & US_SCREENER_UNIVERSE),
 * serta tetap mendukung custom ticker apa pun di luar direktori!
 */
export function resolveGlobalStockProfile(
  rawTicker: string,
  preferredRegion: MarketRegion = "IDX"
): StockProfile {
  const trimmed = rawTicker.trim().toUpperCase();
  const forcedIdx = /\.JK$/i.test(trimmed);
  const clean = trimmed.replace(/\.JK$/i, "");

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

  if (
    clean === "SPX" ||
    clean === "^GSPC" ||
    clean === "GSPC" ||
    clean === "SP500"
  ) {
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
      const usMatch = US_LOOKUP.get(clean) ?? US_POPULAR_STOCKS.find((s) => s.ticker === clean);
      if (usMatch) return usMatch;
      const idxMatch = IDX_LOOKUP.get(clean);
      if (idxMatch) return idxMatch;
    } else {
      const idxMatch = IDX_LOOKUP.get(clean);
      if (idxMatch) return idxMatch;
      const usMatch = US_LOOKUP.get(clean);
      if (usMatch) return usMatch;
    }
  } else {
    const idxMatch = IDX_LOOKUP.get(clean);
    if (idxMatch) return idxMatch;
  }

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
      liquidityTier: "TIER_2_MIDCAP",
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
    liquidityTier: "TIER_2_MIDCAP",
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
