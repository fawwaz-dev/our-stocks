import type {
  BandarStatus,
  BrokerFlowAnalysis,
  BrokerInventoryPoint,
  BrokerInventorySeries,
  BrokerMetadata,
  BrokerPeriod,
  BrokerSummaryRow,
  DailyBrokerActivity,
} from "@/core/types/broker";
import type { Candle } from "@/core/types/market";

function periodToTradingDays(period: BrokerPeriod): number {
  switch (period) {
    case "1W":
      return 5;
    case "1M":
      return 22;
    case "3M":
      return 65;
    case "6M":
      return 130;
  }
}

/**
 * Menghitung Herfindahl-Hirschman Index (HHI) konsentrasi pangsa (0.0 s/d 1.0):
 * HHI = sum(s_i^2), standar ekonometrika & mikrostruktur pasar untuk mengukur
 * apakah pembelian/penjualan terkonsentrasi pada segelintir institusi atau tersebar di banyak broker.
 */
function computeHHI(absValues: readonly number[]): number {
  const total = absValues.reduce((acc, v) => acc + v, 0);
  if (total <= 0) return 0;
  let hhi = 0;
  for (const v of absValues) {
    const share = v / total;
    hhi += share * share;
  }
  return hhi;
}

/**
 * Mesin Analisis Aliran Dana Institusional & Inventori Broker:
 * 1. Harga eksekusi dihitung dengan exact Volume-Weighted Average Price (VWAP — Berkowitz et al., 1988).
 * 2. Konsentrasi Akumulasi vs Distribusi diukur menggunakan asimetri Herfindahl-Hirschman Index (HHI_buy - HHI_sell),
 *    rasio penyerapan Top 1/3/5, serta Order Flow Imbalance (Chordia, Roll, & Subrahmanyam, 2002).
 * 3. Modal rata-rata kurva kepemilikan ("Barang Tiap Broker") dihitung dengan standar akuntansi posisi
 *    Weighted Average Cost (WAC) murni yang melacak pengurangan posisi & pembalikan arah (position flip).
 */
export function analyzeBrokerFlow(
  candles: readonly Candle[],
  activities: readonly DailyBrokerActivity[],
  brokers: readonly BrokerMetadata[],
  period: BrokerPeriod,
  lotSize = 100
): BrokerFlowAnalysis {
  const unitShares = Math.max(1, lotSize);
  const useCents =
    unitShares === 1 ||
    candles.some((c) => Math.abs(c.close - Math.round(c.close)) > 1e-4);
  const fmtPrice = (v: number) =>
    useCents ? Number(v.toFixed(2)) : Math.round(v);

  const brokerMap = new Map<string, BrokerMetadata>(brokers.map((b) => [b.code, b]));
  const tradingDays = periodToTradingDays(period);
  const slicedCandles = candles.slice(-tradingDays);

  if (slicedCandles.length === 0) {
    return {
      period,
      startDate: "-",
      endDate: "-",
      status: "NEUTRAL",
      bandarScore: 0,
      top1ConcentrationPercent: 0,
      top3ConcentrationPercent: 0,
      top5ConcentrationPercent: 0,
      foreignNetValue: 0,
      retailNetValue: 0,
      topBuyers: [],
      topSellers: [],
      inventoryCurves: [],
      summary: "Belum ada data transaksi broker pada periode ini.",
    };
  }

  const startDate = slicedCandles[0].time;
  const endDate = slicedCandles[slicedCandles.length - 1].time;
  const lastClose = slicedCandles[slicedCandles.length - 1].close;
  const allowedDates = new Set(slicedCandles.map((c) => c.time));

  const filteredActivities = activities.filter((a) => allowedDates.has(a.date));

  // 1. Agregasi Broker Summary & Exact VWAP
  const aggMap = new Map<
    string,
    { buyLot: number; buyValue: number; sellLot: number; sellValue: number }
  >();

  for (const act of filteredActivities) {
    const curr = aggMap.get(act.brokerCode) ?? {
      buyLot: 0,
      buyValue: 0,
      sellLot: 0,
      sellValue: 0,
    };
    curr.buyLot += act.buyLot;
    curr.buyValue += act.buyValue;
    curr.sellLot += act.sellLot;
    curr.sellValue += act.sellValue;
    aggMap.set(act.brokerCode, curr);
  }

  const allRows: BrokerSummaryRow[] = [];
  let totalGrossBuyValue = 0;
  let foreignNetValue = 0;
  let localInstNetValue = 0;
  let retailNetValue = 0;

  for (const [code, totals] of aggMap.entries()) {
    const meta = brokerMap.get(code) ?? {
      code,
      name: `Sekuritas ${code}`,
      category: "LOCAL_INSTITUTION" as const,
    };

    // Exact VWAP per lembar (IDX: 1 Lot = 100 lembar; US: 1 Share = 1 lembar)
    const avgBuyPrice =
      totals.buyLot > 0 ? fmtPrice(totals.buyValue / (totals.buyLot * unitShares)) : 0;
    const avgSellPrice =
      totals.sellLot > 0 ? fmtPrice(totals.sellValue / (totals.sellLot * unitShares)) : 0;
    const netLot = totals.buyLot - totals.sellLot;
    const netValue = totals.buyValue - totals.sellValue;
    const netAvgPrice = netLot >= 0 ? avgBuyPrice : avgSellPrice;

    totalGrossBuyValue += totals.buyValue;
    if (meta.category === "FOREIGN_INSTITUTION") {
      foreignNetValue += netValue;
    } else if (meta.category === "LOCAL_INSTITUTION") {
      localInstNetValue += netValue;
    } else {
      retailNetValue += netValue;
    }

    allRows.push({
      broker: meta,
      buyLot: totals.buyLot,
      buyValue: totals.buyValue,
      avgBuyPrice,
      sellLot: totals.sellLot,
      sellValue: totals.sellValue,
      avgSellPrice,
      netLot,
      netValue,
      netAvgPrice,
    });
  }

  const topBuyers = allRows
    .filter((r) => r.netLot > 0)
    .sort((a, b) => b.netValue - a.netValue);

  const topSellers = allRows
    .filter((r) => r.netLot < 0)
    .sort((a, b) => a.netValue - b.netValue);

  // 2. Konsentrasi Penyerapan Top-K & Asimetri Herfindahl-Hirschman Index (HHI)
  const sumAbsNetVal = (rows: readonly BrokerSummaryRow[], count: number) =>
    rows.slice(0, count).reduce((acc, r) => acc + Math.abs(r.netValue), 0);

  const denom = Math.max(1, totalGrossBuyValue);
  const top1Diff = sumAbsNetVal(topBuyers, 1) - sumAbsNetVal(topSellers, 1);
  const top3Diff = sumAbsNetVal(topBuyers, 3) - sumAbsNetVal(topSellers, 3);
  const top5Diff = sumAbsNetVal(topBuyers, 5) - sumAbsNetVal(topSellers, 5);

  const top1ConcentrationPercent = Number(((top1Diff / denom) * 100).toFixed(2));
  const top3ConcentrationPercent = Number(((top3Diff / denom) * 100).toFixed(2));
  const top5ConcentrationPercent = Number(((top5Diff / denom) * 100).toFixed(2));

  const hhiBuy = computeHHI(topBuyers.map((r) => r.netValue));
  const hhiSell = computeHHI(topSellers.map((r) => Math.abs(r.netValue)));
  const hhiAsymmetry = hhiBuy - hhiSell; // Positif = sisi beli jauh lebih terpusat pada segelintir broker besar

  // Institutional Order Imbalance (Asing + Institusi Lokal vs Ritel) terhadap total turnover
  const institutionalOib = (foreignNetValue + localInstNetValue - retailNetValue) / (2 * denom);

  // Pemetaan bounded [-100, +100] menggunakan fungsi hiperbolik tanh agar bebas saturasi linear kasar
  const compositeSignal =
    hhiAsymmetry * 3.2 +
    (top3ConcentrationPercent / 10) * 1.15 +
    institutionalOib * 4.0;
  const bandarScore = Math.round(Math.tanh(compositeSignal) * 100);

  let status: BandarStatus;
  if (bandarScore >= 32) status = "BIG_ACCUMULATION";
  else if (bandarScore >= 12) status = "ACCUMULATION";
  else if (bandarScore <= -32) status = "BIG_DISTRIBUTION";
  else if (bandarScore <= -12) status = "DISTRIBUTION";
  else status = "NEUTRAL";

  // 3. Akuntansi Posisi Weighted Average Cost (WAC) untuk Kurva "Barang Tiap Broker"
  const trackedCodes: string[] = [];
  for (const row of [...topBuyers.slice(0, 4), ...topSellers.slice(0, 4)]) {
    if (!trackedCodes.includes(row.broker.code)) {
      trackedCodes.push(row.broker.code);
    }
  }

  const byBrokerDate = new Map<string, DailyBrokerActivity>();
  for (const act of filteredActivities) {
    byBrokerDate.set(`${act.brokerCode}:${act.date}`, act);
  }

  const inventoryCurves: BrokerInventorySeries[] = trackedCodes.map((code) => {
    const meta = brokerMap.get(code) ?? {
      code,
      name: `Sekuritas ${code}`,
      category: "LOCAL_INSTITUTION" as const,
    };

    let openLot = 0; // Posisi bersih berjalan (+ = net long, - = net short/distribusi)
    let wacPrice = slicedCandles[0].close; // Weighted Average Cost per lembar atas openLot

    const points: BrokerInventoryPoint[] = [];

    for (const c of slicedCandles) {
      const act = byBrokerDate.get(`${code}:${c.time}`);
      if (act) {
        const dayNetLot = act.buyLot - act.sellLot;
        const dayBuyVwap =
          act.buyLot > 0 ? act.buyValue / (act.buyLot * unitShares) : c.close;
        const daySellVwap =
          act.sellLot > 0 ? act.sellValue / (act.sellLot * unitShares) : c.close;

        if (dayNetLot > 0) {
          if (openLot >= 0) {
            // Menambah inventori beli -> rata-rata tertimbang (WAC) dengan stok tersisa
            const totalCost = openLot * wacPrice + dayNetLot * dayBuyVwap;
            openLot += dayNetLot;
            wacPrice = openLot > 0 ? totalCost / openLot : dayBuyVwap;
          } else {
            // Menutup sebagian atau berbalik arah dari net distribusi ke net akumulasi
            const nextLot = openLot + dayNetLot;
            if (nextLot > 0) {
              // Position flip menjadi net long pada harga beli hari ini
              wacPrice = dayBuyVwap;
            }
            // Jika masih <= 0, wacPrice jual sebelumnya tetap berlaku untuk sisa distribusi
            openLot = nextLot;
          }
        } else if (dayNetLot < 0) {
          const absSold = Math.abs(dayNetLot);
          if (openLot <= 0) {
            // Menambah posisi distribusi bersih -> WAC harga jual
            const prevAbs = Math.abs(openLot);
            const totalProceeds = prevAbs * wacPrice + absSold * daySellVwap;
            openLot += dayNetLot;
            wacPrice = Math.abs(openLot) > 0 ? totalProceeds / Math.abs(openLot) : daySellVwap;
          } else {
            // Melepas sebagian inventori long: WAC sisa barang TIDAK berubah kecuali posisi flip < 0
            const nextLot = openLot + dayNetLot;
            if (nextLot < 0) {
              wacPrice = daySellVwap;
            }
            openLot = nextLot;
          }
        }
      }

      points.push({
        time: c.time,
        cumulativeNetLot: openLot,
        runningAvgCost: fmtPrice(wacPrice),
      });
    }

    const row = allRows.find((r) => r.broker.code === code);
    const finalAvgPrice =
      openLot !== 0
        ? fmtPrice(wacPrice)
        : row?.netAvgPrice || lastClose;

    const floatingPnLPercent =
      finalAvgPrice > 0
        ? Number((((lastClose - finalAvgPrice) / finalAvgPrice) * 100).toFixed(2))
        : 0;

    return {
      broker: meta,
      currentHoldingLot: openLot,
      estimatedAvgPrice: finalAvgPrice,
      floatingPnLPercent,
      points,
    };
  });

  const topBuyerLabel = topBuyers[0]
    ? `${topBuyers[0].broker.code} (VWAP Rp ${topBuyers[0].avgBuyPrice.toLocaleString("id-ID")})`
    : "-";
  const topSellerLabel = topSellers[0]
    ? `${topSellers[0].broker.code} (VWAP Rp ${topSellers[0].avgSellPrice.toLocaleString("id-ID")})`
    : "-";

  const hhiInfo = `HHI Buy ${(hhiBuy * 100).toFixed(0)}% vs Sell ${(hhiSell * 100).toFixed(0)}%`;

  const summary =
    bandarScore >= 12
      ? `Akumulasi terkonsentrasi (${hhiInfo}, Skor +${bandarScore}) dipimpin ${topBuyerLabel} yang menyerap suplai tersebar dari ${topSellerLabel}.`
      : bandarScore <= -12
        ? `Distribusi terkonsentrasi (${hhiInfo}, Skor ${bandarScore}) di mana ${topSellerLabel} melepas posisi secara dominan dibanding tampungan ${topBuyerLabel}.`
        : `Konsentrasi aliran beli ${topBuyerLabel} dan jual ${topSellerLabel} relatif seimbang (${hhiInfo}).`;

  return {
    period,
    startDate,
    endDate,
    status,
    bandarScore,
    top1ConcentrationPercent,
    top3ConcentrationPercent,
    top5ConcentrationPercent,
    foreignNetValue,
    retailNetValue,
    topBuyers: topBuyers.slice(0, 8),
    topSellers: topSellers.slice(0, 8),
    inventoryCurves,
    summary,
  };
}
