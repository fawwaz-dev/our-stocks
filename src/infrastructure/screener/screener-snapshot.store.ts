import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ScreenerRowDTO } from "@/application/screen-stocks.usecase";
import type { InvestmentHorizon, MarketRegion } from "@/core/types/market";

export interface ScreenerSnapshotRecord {
  readonly region: MarketRegion;
  readonly horizon: InvestmentHorizon;
  readonly generatedAt: string;
  readonly liveSyncedCount: number;
  readonly totalCount: number;
  readonly isBatchSyncing: boolean;
  readonly availableIndices: readonly { code: string; label: string }[];
  readonly availableSectors: readonly { code: string; name: string }[];
  readonly stocks: readonly ScreenerRowDTO[];
}

/**
 * Penyimpanan Snapshot Screener Dua-Lapis (In-Memory + Local Disk JSON `.cache/screener-snapshots`):
 * Menjamin pembacaan Screener 200+ emiten selesai dalam < 15 milidetik tanpa membebani API eksternal,
 * serta tetap aman apabila sistem file bersifat read-only.
 */
export class ScreenerSnapshotStore {
  private readonly memory = new Map<string, ScreenerSnapshotRecord>();
  private readonly snapshotDir = path.join(
    process.cwd(),
    ".cache",
    "screener-snapshots"
  );
  private readonly ttlMs = 15 * 60 * 1000; // 15 menit kesegaran snapshot

  private keyOf(region: MarketRegion, horizon: InvestmentHorizon): string {
    return `${region}:${horizon}`;
  }

  private fileOf(region: MarketRegion, horizon: InvestmentHorizon): string {
    return path.join(this.snapshotDir, `${region}-${horizon}.json`);
  }

  async getValidSnapshot(
    region: MarketRegion,
    horizon: InvestmentHorizon
  ): Promise<ScreenerSnapshotRecord | null> {
    const key = this.keyOf(region, horizon);
    const mem = this.memory.get(key);
    if (mem && Date.now() - Date.parse(mem.generatedAt) < this.ttlMs) {
      return mem;
    }

    try {
      const raw = await readFile(this.fileOf(region, horizon), "utf8");
      const parsed = JSON.parse(raw) as ScreenerSnapshotRecord;
      if (
        parsed &&
        Array.isArray(parsed.stocks) &&
        Date.now() - Date.parse(parsed.generatedAt) < this.ttlMs
      ) {
        this.memory.set(key, parsed);
        return parsed;
      }
    } catch {
      // Abaikan jika file snapshot belum dibuat
    }

    return null;
  }

  async saveSnapshot(record: ScreenerSnapshotRecord): Promise<void> {
    const key = this.keyOf(record.region, record.horizon);
    this.memory.set(key, record);

    try {
      await mkdir(this.snapshotDir, { recursive: true });
      await writeFile(
        this.fileOf(record.region, record.horizon),
        JSON.stringify(record),
        "utf8"
      );
    } catch {
      // Fallback murni ke In-Memory apabila lingkungan membatasi penulisan disk
    }
  }
}
