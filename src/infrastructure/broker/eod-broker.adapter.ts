import type { IBrokerDataPort } from "@/core/ports/broker-data.port";
import type { BrokerMetadata, DailyBrokerActivity } from "@/core/types/broker";
import type { Candle, MarketRegion } from "@/core/types/market";
import { IDX_BROKERS } from "./idx-broker-directory";
import { US_INSTITUTIONAL_DESKS } from "./us-desk-directory";

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRandom(seed: number): () => number {
  let s = seed || 987654321;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Adapter Data Aliran Partisipan Pasar (Multi-Region):
 * - Region IDX: Menggunakan kode broker 2-huruf BEI dengan satuan Lot (100 lembar).
 * - Region US: Menggunakan kode Institutional Prime / Market Maker / Retail Desks dengan satuan Shares (1 lembar).
 */
export class EodBrokerDataAdapter implements IBrokerDataPort {
  listBrokers(region: MarketRegion = "IDX"): readonly BrokerMetadata[] {
    return region === "US" ? US_INSTITUTIONAL_DESKS : IDX_BROKERS;
  }

  async getDailyBrokerActivities(
    ticker: string,
    candles: readonly Candle[],
    region: MarketRegion = "IDX"
  ): Promise<{
    readonly source: "EXTERNAL_API" | "SIMULATED_EOD";
    readonly activities: readonly DailyBrokerActivity[];
  }> {
    const apiUrl = process.env.IDX_BROKER_API_URL;
    const apiKey = process.env.IDX_BROKER_API_KEY;

    if (region === "IDX" && apiUrl && apiKey && candles.length > 0) {
      try {
        const from = candles[0].time;
        const to = candles[candles.length - 1].time;
        const res = await fetch(
          `${apiUrl}?ticker=${encodeURIComponent(ticker)}&from=${from}&to=${to}`,
          {
            headers: { Authorization: `Bearer ${apiKey}` },
            next: { revalidate: 1800 },
          }
        );
        if (res.ok) {
          const payload = (await res.json()) as { activities?: DailyBrokerActivity[] };
          if (Array.isArray(payload.activities) && payload.activities.length > 0) {
            return {
              source: "EXTERNAL_API",
              activities: payload.activities,
            };
          }
        }
      } catch {
        // Lanjut ke simulasi aliran EOD terkalibrasi
      }
    }

    return {
      source: "SIMULATED_EOD",
      activities: this.simulateBalancedActivities(ticker, candles, region),
    };
  }

  private simulateBalancedActivities(
    ticker: string,
    candles: readonly Candle[],
    region: MarketRegion
  ): DailyBrokerActivity[] {
    const desks = this.listBrokers(region);
    const unitMultiplier = region === "US" ? 1 : 100; // US = 1 share, IDX = 100 lembar/lot
    const cleanTicker = ticker.toUpperCase().replace(/\.JK$/i, "");
    const rand = createSeededRandom(hashString(`FLOW:${region}:${cleanTicker}`));

    const instDesks = desks.filter((b) => b.category !== "RETAIL");
    const leadIndexA = hashString(`${cleanTicker}:A`) % instDesks.length;
    const leadIndexB = (leadIndexA + 3) % instDesks.length;
    const leadCodes = new Set([instDesks[leadIndexA].code, instDesks[leadIndexB].code]);

    const activities: DailyBrokerActivity[] = [];

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const prevClose = i > 0 ? candles[i - 1].close : c.open;
      const returnPct = prevClose > 0 ? (c.close - prevClose) / prevClose : 0;
      const bodyRatio =
        c.high > c.low ? (c.close - c.low) / (c.high - c.low) : 0.5;

      const totalDailyUnit = Math.max(1_000, Math.round(c.volume / unitMultiplier));
      const typicalPrice = (c.high + c.low + c.close * 2) / 4;

      const smartMoneyBias =
        (bodyRatio - 0.47) * 1.4 + Math.tanh(returnPct * 28) * 0.55 + (rand() - 0.48) * 0.45;

      const buyWeights: number[] = [];
      const sellWeights: number[] = [];

      for (const broker of desks) {
        const baseActivity =
          broker.category === "RETAIL"
            ? 1.15 + rand() * 0.9
            : broker.category === "FOREIGN_INSTITUTION"
              ? 0.95 + rand() * 1.1
              : 0.85 + rand() * 0.95;

        const isLead = leadCodes.has(broker.code);
        let bWeight = baseActivity;
        let sWeight = baseActivity;

        if (smartMoneyBias >= 0) {
          if (isLead) {
            bWeight *= 1.85 + smartMoneyBias * 1.5;
            sWeight *= 0.45;
          } else if (broker.category !== "RETAIL") {
            bWeight *= 1.18 + smartMoneyBias * 0.5;
            sWeight *= 0.85;
          } else {
            bWeight *= 0.78;
            sWeight *= 1.28 + smartMoneyBias * 0.55;
          }
        } else {
          const distMag = Math.abs(smartMoneyBias);
          if (isLead) {
            bWeight *= 0.48;
            sWeight *= 1.8 + distMag * 1.4;
          } else if (broker.category !== "RETAIL") {
            bWeight *= 0.82;
            sWeight *= 1.22 + distMag * 0.45;
          } else {
            bWeight *= 1.35 + distMag * 0.65;
            sWeight *= 0.72;
          }
        }

        buyWeights.push(Math.max(0.05, bWeight));
        sellWeights.push(Math.max(0.05, sWeight));
      }

      const sumBuyW = buyWeights.reduce((acc, v) => acc + v, 0);
      const sumSellW = sellWeights.reduce((acc, v) => acc + v, 0);

      let allocatedBuy = 0;
      let allocatedSell = 0;
      const dayRows: { buyLot: number; sellLot: number }[] = [];

      for (let bIdx = 0; bIdx < desks.length; bIdx++) {
        if (bIdx === desks.length - 1) {
          dayRows.push({
            buyLot: Math.max(0, totalDailyUnit - allocatedBuy),
            sellLot: Math.max(0, totalDailyUnit - allocatedSell),
          });
        } else {
          const bLot = Math.round((buyWeights[bIdx] / sumBuyW) * totalDailyUnit);
          const sLot = Math.round((sellWeights[bIdx] / sumSellW) * totalDailyUnit);
          allocatedBuy += bLot;
          allocatedSell += sLot;
          dayRows.push({ buyLot: bLot, sellLot: sLot });
        }
      }

      const spreadRange = Math.max(0.01, c.high - c.low);
      for (let bIdx = 0; bIdx < desks.length; bIdx++) {
        const broker = desks[bIdx];
        const { buyLot, sellLot } = dayRows[bIdx];
        const rawBuyP = typicalPrice + (rand() - 0.5) * spreadRange * 0.35;
        const rawSellP = typicalPrice + (rand() - 0.5) * spreadRange * 0.35;

        const buyExecPrice =
          region === "US"
            ? Number(Math.min(c.high, Math.max(c.low, rawBuyP)).toFixed(2))
            : Math.min(c.high, Math.max(c.low, Math.round(rawBuyP)));
        const sellExecPrice =
          region === "US"
            ? Number(Math.min(c.high, Math.max(c.low, rawSellP)).toFixed(2))
            : Math.min(c.high, Math.max(c.low, Math.round(rawSellP)));

        activities.push({
          date: c.time,
          brokerCode: broker.code,
          buyLot,
          buyValue: buyLot * unitMultiplier * buyExecPrice,
          sellLot,
          sellValue: sellLot * unitMultiplier * sellExecPrice,
        });
      }
    }

    return activities;
  }
}
