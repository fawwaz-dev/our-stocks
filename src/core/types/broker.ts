/**
 * Pure Domain Types: Bandarmologi, Broker Summary & Broker Inventory ("Barang Tiap Broker")
 * Zero external dependencies.
 */

export type BrokerCategory = "FOREIGN_INSTITUTION" | "LOCAL_INSTITUTION" | "RETAIL";

export interface BrokerMetadata {
  /** Kode broker 2 huruf resmi BEI, misal AK, ZP, BK, YP, CC, PD, MG, XL */
  readonly code: string;
  readonly name: string;
  readonly category: BrokerCategory;
}

export interface DailyBrokerActivity {
  readonly date: string;
  readonly brokerCode: string;
  /** Volume beli dalam LOT (1 lot = 100 lembar) */
  readonly buyLot: number;
  /** Nilai beli dalam Rupiah */
  readonly buyValue: number;
  /** Volume jual dalam LOT */
  readonly sellLot: number;
  /** Nilai jual dalam Rupiah */
  readonly sellValue: number;
}

export interface BrokerSummaryRow {
  readonly broker: BrokerMetadata;
  readonly buyLot: number;
  readonly buyValue: number;
  readonly avgBuyPrice: number;
  readonly sellLot: number;
  readonly sellValue: number;
  readonly avgSellPrice: number;
  /** buyLot - sellLot */
  readonly netLot: number;
  /** buyValue - sellValue */
  readonly netValue: number;
  /** Harga rata-rata bersih untuk posisi net buy/sell */
  readonly netAvgPrice: number;
}

export type BandarStatus =
  | "BIG_ACCUMULATION"
  | "ACCUMULATION"
  | "NEUTRAL"
  | "DISTRIBUTION"
  | "BIG_DISTRIBUTION";

export interface BrokerInventoryPoint {
  readonly time: string;
  /** Kepemilikan kumulatif bersih (dalam Lot) sejak awal periode analisis */
  readonly cumulativeNetLot: number;
  /** Estimasi harga rata-rata pegangan broker sampai tanggal tersebut */
  readonly runningAvgCost: number;
}

export interface BrokerInventorySeries {
  readonly broker: BrokerMetadata;
  readonly currentHoldingLot: number;
  readonly estimatedAvgPrice: number;
  /** Selisih persentase harga penutupan terakhir terhadap rata-rata harga pegangan broker */
  readonly floatingPnLPercent: number;
  readonly points: readonly BrokerInventoryPoint[];
}

export type BrokerPeriod = "1W" | "1M" | "3M" | "6M";

export interface BrokerFlowAnalysis {
  readonly period: BrokerPeriod;
  readonly startDate: string;
  readonly endDate: string;
  readonly status: BandarStatus;
  /** Skor -100 (Distribusi Masif) sampai +100 (Akumulasi Masif) */
  readonly bandarScore: number;
  readonly top1ConcentrationPercent: number;
  readonly top3ConcentrationPercent: number;
  readonly top5ConcentrationPercent: number;
  readonly foreignNetValue: number;
  readonly retailNetValue: number;
  readonly topBuyers: readonly BrokerSummaryRow[];
  readonly topSellers: readonly BrokerSummaryRow[];
  /** Kurva "barang tiap broker" sepanjang periode */
  readonly inventoryCurves: readonly BrokerInventorySeries[];
  readonly summary: string;
}
