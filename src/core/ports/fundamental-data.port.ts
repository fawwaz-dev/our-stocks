import type { RawFundamentalSnapshot } from "../types/fundamental";
import type { StockProfile } from "../types/market";

/**
 * Hexagonal Port: Penyedia Data Laporan Keuangan & Statistik Valuasi Emiten (IDX & US).
 */
export interface IFundamentalDataPort {
  getFundamentalSnapshot(
    profile: StockProfile,
    currentPrice: number
  ): Promise<RawFundamentalSnapshot>;
}
