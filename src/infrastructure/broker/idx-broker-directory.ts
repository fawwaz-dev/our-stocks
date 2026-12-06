import type { BrokerMetadata } from "@/core/types/broker";

/**
 * Direktori Broker Resmi Bursa Efek Indonesia (BEI) yang paling aktif
 * dikelompokkan berdasarkan karakteristik aliran dana (Asing, Institusi Lokal, Ritel).
 */
export const IDX_BROKERS: readonly BrokerMetadata[] = [
  // Foreign Institutional Brokers ("Smart Money Asing")
  { code: "AK", name: "UBS Sekuritas Indonesia", category: "FOREIGN_INSTITUTION" },
  { code: "BK", name: "J.P. Morgan Sekuritas Indonesia", category: "FOREIGN_INSTITUTION" },
  { code: "ZP", name: "Maybank Sekuritas Indonesia", category: "FOREIGN_INSTITUTION" },
  { code: "KZ", name: "CLSA Sekuritas Indonesia", category: "FOREIGN_INSTITUTION" },
  { code: "RX", name: "Macquarie Sekuritas Indonesia", category: "FOREIGN_INSTITUTION" },
  { code: "YU", name: "CGS International Sekuritas", category: "FOREIGN_INSTITUTION" },

  // Local Institutional / Market Maker Brokers
  { code: "CC", name: "Mandiri Sekuritas", category: "LOCAL_INSTITUTION" },
  { code: "MG", name: "Semesta Indovest Sekuritas", category: "LOCAL_INSTITUTION" },
  { code: "OD", name: "BRI Danareksa Sekuritas", category: "LOCAL_INSTITUTION" },
  { code: "DX", name: "Bahana Sekuritas", category: "LOCAL_INSTITUTION" },
  { code: "LG", name: "Trimegah Sekuritas Indonesia", category: "LOCAL_INSTITUTION" },
  { code: "NI", name: "BNI Sekuritas", category: "LOCAL_INSTITUTION" },

  // Retail-Dominated Brokers
  { code: "YP", name: "Mirae Asset Sekuritas Indonesia", category: "RETAIL" },
  { code: "PD", name: "Indo Premier Sekuritas", category: "RETAIL" },
  { code: "XL", name: "Stockbit Sekuritas Digital", category: "RETAIL" },
  { code: "XC", name: "Ajaib Sekuritas Asia", category: "RETAIL" },
  { code: "SQ", name: "BCA Sekuritas", category: "RETAIL" },
  { code: "KK", name: "Phillip Sekuritas Indonesia", category: "RETAIL" },
];

export const IDX_BROKER_MAP: ReadonlyMap<string, BrokerMetadata> = new Map(
  IDX_BROKERS.map((b) => [b.code, b])
);
