import { describe, expect, it } from "vitest";
import type { DailyBrokerActivity } from "@/core/types/broker";
import type { Candle } from "@/core/types/market";
import { analyzeBrokerFlow } from "./broker-flow";
import { computeConfluenceVerdict } from "./confluence";
import { detectDivergences } from "./divergence";
import { analyzeElliottWave } from "./elliott-wave";
import { analyzeFrequency } from "./frequency";
import { analyzeFairValueGaps } from "./fvg";
import { analyzeFundamentals, computePiotroskiFScore } from "./fundamental";
import { analyzeHarmonicPatterns } from "./harmonic";
import { computeAllIndicators } from "./indicators";
import { analyzeMarketPhase } from "./market-phase";
import {
  buildSectorCompositeCandles,
  computeRrgEntityLine,
  summarizeRrgConclusion,
} from "./rrg";
import { backtestHistoricalSignals } from "./signal-backtest";
import {
  generateTradingIdea,
  quantizeOrderBookPrice,
} from "./trading-idea";
import { analyzeVpvr } from "./vpvr";
import { IDX_BROKERS } from "@/infrastructure/broker/idx-broker-directory";
import { US_INSTITUTIONAL_DESKS } from "@/infrastructure/broker/us-desk-directory";
import { CalibratedFundamentalAdapter } from "@/infrastructure/fundamental/yahoo-fundamental.adapter";
import {
  IDX_SCREENER_UNIVERSE,
  resolveGlobalStockProfile,
} from "@/infrastructure/market/idx-directory";
import { buildSyntheticIdxDataset } from "@/infrastructure/market/synthetic-idx.adapter";
import { US_SCREENER_UNIVERSE } from "@/infrastructure/market/us-directory";

function makeDate(dayIndex: number): string {
  const d = new Date("2026-01-01T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + dayIndex);
  return d.toISOString().slice(0, 10);
}

describe("Pure Domain Quant & Broker Engines (Low Coupling, High Cohesion)", () => {
  it("menghitung indikator teknikal (SMA, RSI-14, ATR-14, MACD) secara akurat", () => {
    const dataset = buildSyntheticIdxDataset("BBCA", "1Y");
    const aligned = computeAllIndicators(dataset.candles);

    expect(aligned.snapshot.sma20.length).toBeGreaterThan(200);
    expect(aligned.snapshot.sma50.length).toBeGreaterThan(180);
    expect(aligned.snapshot.rsi14.length).toBeGreaterThan(200);
    expect(aligned.snapshot.macd.length).toBeGreaterThan(180);

    for (const pt of aligned.snapshot.rsi14) {
      expect(pt.value).toBeGreaterThanOrEqual(0);
      expect(pt.value).toBeLessThanOrEqual(100);
    }
  });

  it("mendeteksi Regular Bullish Divergence saat harga Lower Low namun RSI Higher Low", () => {
    // Bangun skenario harga yang membentuk 2 lembah (Price LL: 1000 -> 940), tetapi tekanan turun melambat (RSI HL)
    const prices = [
      1250, 1220, 1180, 1130, 1080, 1030, 1000, // Lembah 1 tajam di idx 6 (1000)
      1050, 1090, 1120, 1100, 1080, 1060, 1045, 1030,
      1015, 1005, 995, 985, 975, 965, 955, 948, 940, // Lembah 2 melandai di idx 23 (940)
      970, 1000, 1035, 1060, 1080, 1100, 1115, 1130,
    ];

    const candles: Candle[] = prices.map((p, i) => ({
      time: makeDate(i),
      open: p + 5,
      high: p + 15,
      low: p,
      close: p + 5,
      volume: 10_000_000,
    }));

    // Simulasikan RSI di mana Lembah 1 = 24 (oversold dalam) dan Lembah 2 = 34 (Higher Low)
    const rsiMock: (number | null)[] = prices.map((_, i) => {
      if (i === 6) return 24;
      if (i === 23) return 34;
      return 45;
    });
    const macdMock: (number | null)[] = prices.map(() => -5);

    const signals = detectDivergences(candles, rsiMock, macdMock);
    const bullDiv = signals.find((s) => s.type === "REGULAR_BULLISH");

    expect(bullDiv).toBeDefined();
    expect(bullDiv?.startPrice).toBe(1000);
    expect(bullDiv?.endPrice).toBe(940);
  });

  it("memvalidasi struktur Elliott Wave dan Market Phase tanpa ketergantungan eksternal", () => {
    const dataset = buildSyntheticIdxDataset("BMRI", "1Y");
    const aligned = computeAllIndicators(dataset.candles);

    const wave = analyzeElliottWave(dataset.candles, aligned.atr14Aligned);
    const phase = analyzeMarketPhase(dataset.candles, aligned);

    expect(wave.confidence).toBeGreaterThan(0);
    expect(wave.points.length).toBeGreaterThanOrEqual(2);
    expect(["ACCUMULATION", "MARKUP", "DISTRIBUTION", "MARKDOWN"]).toContain(
      phase.phase
    );
    expect(phase.resistanceLevel).toBeGreaterThanOrEqual(phase.supportLevel);
  });

  it("menghitung Broker Summary, Bandar Accumulation, dan Kurva Barang Tiap Broker", () => {
    const candles: Candle[] = Array.from({ length: 10 }, (_, i) => ({
      time: makeDate(i),
      open: 5000 + i * 25,
      high: 5050 + i * 25,
      low: 4975 + i * 25,
      close: 5025 + i * 25,
      volume: 20_000_000,
    }));

    // AK akumulasi konsisten, YP & XL (ritel) jualan tersebar
    const activities: DailyBrokerActivity[] = [];
    for (const c of candles) {
      activities.push(
        {
          date: c.time,
          brokerCode: "AK",
          buyLot: 10_000,
          buyValue: 10_000 * 100 * 5050,
          sellLot: 1_000,
          sellValue: 1_000 * 100 * 5050,
        },
        {
          date: c.time,
          brokerCode: "YP",
          buyLot: 2_000,
          buyValue: 2_000 * 100 * 5050,
          sellLot: 6_500,
          sellValue: 6_500 * 100 * 5050,
        },
        {
          date: c.time,
          brokerCode: "XL",
          buyLot: 2_000,
          buyValue: 2_000 * 100 * 5050,
          sellLot: 6_500,
          sellValue: 6_500 * 100 * 5050,
        }
      );
    }

    const result = analyzeBrokerFlow(candles, activities, IDX_BROKERS, "1W");

    expect(result.topBuyers[0]?.broker.code).toBe("AK");
    expect(result.topBuyers[0]?.netLot).toBe(45_000); // 5 hari terakhir * +9.000 lot/hari
    expect(result.bandarScore).toBeGreaterThan(20);
    expect(["ACCUMULATION", "BIG_ACCUMULATION"]).toContain(result.status);

    const akCurve = result.inventoryCurves.find((c) => c.broker.code === "AK");
    expect(akCurve).toBeDefined();
    expect(akCurve?.currentHoldingLot).toBe(45_000);
    expect(akCurve?.estimatedAvgPrice).toBe(5050);

    // Uji Confluence Verdict menggabungkan fase + gelombang + aliran broker
    const dataset = buildSyntheticIdxDataset("BBCA", "6M");
    const aligned = computeAllIndicators(dataset.candles);
    const verdict = computeConfluenceVerdict({
      close: 5250,
      marketPhase: analyzeMarketPhase(dataset.candles, aligned),
      elliottWave: analyzeElliottWave(dataset.candles, aligned.atr14Aligned),
      divergences: [],
      brokerFlow: result,
    });
    expect(verdict.convictionScore).toBeGreaterThanOrEqual(8);
    expect(verdict.convictionScore).toBeLessThanOrEqual(96);
    expect(verdict.pillars.length).toBeGreaterThanOrEqual(3);
  });

  it("mendeteksi Bullish Fair Value Gap (FVG) FRESH dan PARTIAL secara akurat", () => {
    const candles: Candle[] = [
      { time: makeDate(0), open: 1000, high: 1020, low: 990, close: 1015, volume: 1_000_000 },
      // Candle 1 (c1): High = 1030
      { time: makeDate(1), open: 1015, high: 1030, low: 1010, close: 1025, volume: 1_500_000 },
      // Candle 2 (displacement kuat ke atas)
      { time: makeDate(2), open: 1030, high: 1120, low: 1028, close: 1115, volume: 5_000_000 },
      // Candle 3 (c3): Low = 1080 -> Celah Bullish FVG [1030, 1080], CE = 1055
      { time: makeDate(3), open: 1110, high: 1140, low: 1080, close: 1130, volume: 2_500_000 },
      // Candle 4: Harga bertahan di atas 1080 -> FVG tetap FRESH
      { time: makeDate(4), open: 1130, high: 1150, low: 1095, close: 1140, volume: 2_000_000 },
    ];

    const atrMock = candles.map(() => 25);
    const fvgFresh = analyzeFairValueGaps(candles, atrMock);

    expect(fvgFresh.nearestBullish).not.toBeNull();
    expect(fvgFresh.nearestBullish?.bottom).toBe(1030);
    expect(fvgFresh.nearestBullish?.top).toBe(1080);
    expect(fvgFresh.nearestBullish?.midpoint).toBe(1055);
    expect(fvgFresh.nearestBullish?.status).toBe("FRESH");

    // Tambahkan candle retest sebagian ke 1055 -> status berubah jadi PARTIAL (~50%)
    const retestCandles: Candle[] = [
      ...candles,
      { time: makeDate(5), open: 1140, high: 1145, low: 1055, close: 1110, volume: 2_000_000 },
    ];
    const fvgPartial = analyzeFairValueGaps(
      retestCandles,
      retestCandles.map(() => 25)
    );
    expect(fvgPartial.nearestBullish?.status).toBe("PARTIAL");
    expect(fvgPartial.nearestBullish?.mitigatedPercent).toBe(50);
  });

  it("mengenali geometri Bullish Gartley Harmonic Pattern (X-A-B-C-D) beserta zona PRZ", () => {
    // Bangun kurva harga halus yang melewati titik X(1000) -> A(2000) -> B(1382) -> C(1764) -> D(1214)
    const waypoints = [1300, 1000, 2000, 1382, 1764, 1214, 1280];
    const interpolated: number[] = [];
    const stepsPerLeg = 7;

    for (let w = 0; w < waypoints.length - 1; w++) {
      const start = waypoints[w];
      const end = waypoints[w + 1];
      for (let s = 0; s < stepsPerLeg; s++) {
        interpolated.push(Math.round(start + ((end - start) * s) / stepsPerLeg));
      }
    }
    interpolated.push(waypoints[waypoints.length - 1]);

    const candles: Candle[] = interpolated.map((p, idx) => ({
      time: makeDate(idx),
      open: p,
      high: p + 5,
      low: p - 5,
      close: p,
      volume: 3_000_000,
    }));

    const atrMock = candles.map(() => 35);
    const harmonic = analyzeHarmonicPatterns(candles, atrMock);

    expect(harmonic.primaryPattern).not.toBeNull();
    expect(harmonic.primaryPattern?.name).toBe("GARTLEY");
    expect(harmonic.primaryPattern?.direction).toBe("BULLISH");
    expect(harmonic.primaryPattern?.tp2).toBeGreaterThan(
      harmonic.primaryPattern?.tp1 ?? 0
    );
  });

  it("mendeteksi Frequency Spike (Split-Order) dan Institutional Block (Lot/Tx besar)", () => {
    const baseCandles: Candle[] = Array.from({ length: 20 }, (_, i) => ({
      time: makeDate(i),
      open: 3000,
      high: 3040,
      low: 2980,
      close: 3010,
      volume: 10_000_000, // 100.000 Lot
      frequency: 2_500, // Normal: 40 Lot/Tx
    }));

    // Skenario A: Hari ke-21 Frequency meledak 3x (7.500x) dengan volume ikut naik proporsional -> BANDAR_SPLIT_SPIKE
    const spikeCandles: Candle[] = [
      ...baseCandles,
      {
        time: makeDate(20),
        open: 3010,
        high: 3080,
        low: 3000,
        close: 3070,
        volume: 28_000_000, // 280.000 Lot -> ~37.3 Lot/Tx
        frequency: 7_500,
      },
    ];
    const spikeRes = analyzeFrequency(spikeCandles, 15);
    expect(spikeRes.footprint).toBe("BANDAR_SPLIT_SPIKE");
    expect(spikeRes.latestSpikeRatio).toBeGreaterThan(2.0);

    // Skenario B: Hari ke-21 Volume besar (220.000 Lot) tetapi Frequency tetap tenang (2.500x -> 88 Lot/Tx) -> INSTITUTIONAL_BLOCK
    const blockCandles: Candle[] = [
      ...baseCandles,
      {
        time: makeDate(20),
        open: 3010,
        high: 3060,
        low: 3000,
        close: 3050,
        volume: 22_000_000,
        frequency: 2_500,
      },
    ];
    const blockRes = analyzeFrequency(blockCandles, 15);
    expect(blockRes.footprint).toBe("INSTITUTIONAL_BLOCK");
    expect(blockRes.latestAvgLotPerTx).toBeGreaterThan(70);

    // Pembuktian Invarian Zero Look-Ahead Bias: Menambah lonjakan ekstrem di masa depan TIDAK mengubah skor masa lalu
    const futureExtremeCandles: Candle[] = [
      ...spikeCandles,
      {
        time: makeDate(21),
        open: 3070,
        high: 3200,
        low: 3050,
        close: 3180,
        volume: 50_000_000,
        frequency: 950_000,
      },
    ];
    const withFutureRes = analyzeFrequency(futureExtremeCandles, 15);
    expect(withFutureRes.series[20]?.analyzerScore).toBe(
      spikeRes.series[20]?.analyzerScore
    );
  });

  it("membuktikan akurasi akuntansi posisi Weighted Average Cost (WAC) saat jual sebagian lalu beli lagi", () => {
    const candles: Candle[] = [
      { time: makeDate(0), open: 5000, high: 5050, low: 4950, close: 5000, volume: 5_000_000 },
      { time: makeDate(1), open: 5500, high: 5550, low: 5450, close: 5500, volume: 5_000_000 },
      { time: makeDate(2), open: 6000, high: 6050, low: 5950, close: 6000, volume: 5_000_000 },
      { time: makeDate(3), open: 6000, high: 6050, low: 5950, close: 6000, volume: 5_000_000 },
      { time: makeDate(4), open: 6000, high: 6050, low: 5950, close: 6000, volume: 5_000_000 },
    ];

    // Hari 0: AK beli +10.000 lot @ 5.000 -> stok 10.000 @ WAC 5.000
    // Hari 1: AK jual -5.000 lot @ 5.500 -> sisa stok 5.000 tetap @ WAC 5.000
    // Hari 2: AK beli +5.000 lot @ 6.000 -> stok baru 10.000 wajib @ WAC = (5000*5000 + 5000*6000)/10000 = 5.500!
    const activities: DailyBrokerActivity[] = [
      {
        date: makeDate(0),
        brokerCode: "AK",
        buyLot: 10_000,
        buyValue: 10_000 * 100 * 5000,
        sellLot: 0,
        sellValue: 0,
      },
      {
        date: makeDate(1),
        brokerCode: "AK",
        buyLot: 0,
        buyValue: 0,
        sellLot: 5_000,
        sellValue: 5_000 * 100 * 5500,
      },
      {
        date: makeDate(2),
        brokerCode: "AK",
        buyLot: 5_000,
        buyValue: 5_000 * 100 * 6000,
        sellLot: 0,
        sellValue: 0,
      },
    ];

    const flow = analyzeBrokerFlow(candles, activities, IDX_BROKERS, "1W");
    const ak = flow.inventoryCurves.find((c) => c.broker.code === "AK");

    expect(ak?.currentHoldingLot).toBe(10_000);
    expect(ak?.estimatedAvgPrice).toBe(5500);
  });

  it("menghitung VPVR Steidlmayer 70% Value Area (VAL <= POC <= VAH) secara presisi", () => {
    const candles: Candle[] = Array.from({ length: 40 }, (_, i) => {
      // Konsentrasi volume besar di sekitar harga 5000 (POC magnet)
      const isCluster = i >= 10 && i <= 30;
      const center = isCluster ? 5000 : 4600 + i * 25;
      return {
        time: makeDate(i),
        open: center - 20,
        high: center + 40,
        low: center - 40,
        close: center + 10,
        volume: isCluster ? 50_000_000 : 5_000_000,
      };
    });

    const vpvr = analyzeVpvr(candles, 20);
    expect(vpvr.valPrice).toBeLessThanOrEqual(vpvr.pocPrice);
    expect(vpvr.vahPrice).toBeGreaterThanOrEqual(vpvr.pocPrice);
    expect(vpvr.valueAreaVolumePercent).toBeGreaterThanOrEqual(70);
    // POC wajib berada dekat klaster volume utama ~5000
    expect(Math.abs(vpvr.pocPrice - 5000)).toBeLessThanOrEqual(120);
  });

  it("memetakan Relative Rotation Graph (JdK RS-Ratio & RS-Momentum) ke kuadran LEADING saat outperform IHSG", () => {
    const benchmark: Candle[] = Array.from({ length: 50 }, (_, i) => ({
      time: makeDate(i),
      open: 7000,
      high: 7020,
      low: 6980,
      close: 7000 + i * 2, // IHSG naik tipis
      volume: 100_000_000,
    }));

    // Saham awalnya datar lalu berakselerasi kuat mengalahkan IHSG
    const leaderAsset: Candle[] = Array.from({ length: 50 }, (_, i) => {
      const accel = i > 30 ? (i - 30) * (i - 30) * 6 : i * 2;
      const p = 2000 + accel;
      return {
        time: makeDate(i),
        open: p,
        high: p + 15,
        low: p - 15,
        close: p,
        volume: 25_000_000,
      };
    });

    const rrgLine = computeRrgEntityLine({
      id: "ADRO",
      name: "Alamtri Resources",
      group: "Energy",
      isSyariah: true,
      assetCandles: leaderAsset,
      benchmarkCandles: benchmark,
      lookbackWindow: 15,
      tailPoints: 6,
      tailStepBars: 2,
    });

    expect(rrgLine).not.toBeNull();
    expect(rrgLine?.currentQuadrant).toBe("LEADING");
    expect(rrgLine?.rsRatio).toBeGreaterThan(100);
    expect(rrgLine?.rsMomentum).toBeGreaterThan(100);
    expect(rrgLine?.trail).toHaveLength(6);

    const sectorComp = buildSectorCompositeCandles([leaderAsset, benchmark]);
    expect(sectorComp[0]?.close).toBe(1000);
    expect(sectorComp.length).toBe(50);

    if (rrgLine) {
      const conc = summarizeRrgConclusion([rrgLine], "Saham");
      expect(conc.leadingItems).toContain("ADRO");
      expect(conc.headline.length).toBeGreaterThan(15);
    }
  });

  it("mendukung saham Amerika Serikat (NYSE/NASDAQ) dengan presisi 2 desimal USD dan satuan Shares (lotSize = 1)", () => {
    const nvdaProfile = resolveGlobalStockProfile("NVDA", "US");
    expect(nvdaProfile.region).toBe("US");
    expect(nvdaProfile.currency).toBe("USD");
    expect(nvdaProfile.lotSize).toBe(1);
    expect(nvdaProfile.isSyariah).toBe(true);

    const usDataset = buildSyntheticIdxDataset("NVDA", "6M", "US");
    expect(usDataset.candles.length).toBeGreaterThan(100);

    const vpvrUs = analyzeVpvr(usDataset.candles, 20, 1);
    expect(vpvrUs.valPrice).toBeLessThanOrEqual(vpvrUs.pocPrice);
    expect(vpvrUs.vahPrice).toBeGreaterThanOrEqual(vpvrUs.pocPrice);

    // Uji WAC USD desimal sen ($142.50 & $147.50 -> WAC = $145.00)
    const usCandles: Candle[] = Array.from({ length: 5 }, (_, i) => ({
      time: makeDate(i),
      open: 142.5,
      high: 148.25,
      low: 141.75,
      close: 146.5,
      volume: 10_000_000,
    }));
    const usActivities: DailyBrokerActivity[] = [
      {
        date: makeDate(0),
        brokerCode: "GSCO",
        buyLot: 1_000,
        buyValue: 1_000 * 142.5,
        sellLot: 0,
        sellValue: 0,
      },
      {
        date: makeDate(1),
        brokerCode: "GSCO",
        buyLot: 1_000,
        buyValue: 1_000 * 147.5,
        sellLot: 0,
        sellValue: 0,
      },
    ];

    const usFlow = analyzeBrokerFlow(
      usCandles,
      usActivities,
      US_INSTITUTIONAL_DESKS,
      "1W",
      1
    );
    const gsco = usFlow.inventoryCurves.find((c) => c.broker.code === "GSCO");
    expect(gsco?.currentHoldingLot).toBe(2_000);
    expect(gsco?.estimatedAvgPrice).toBe(145);
  });

  it("menjamin 100% aturan kardinal Elliott Wave: tidak ada gelombang koreksi (W2/W4/WB) yang melebihi gelombang sebelumnya", () => {
    // 1. Skenario Jebakan Undercut: 1200 -> 1380 -> jeblok ke 1020 -> naik ke 1260 -> koreksi ke 1140
    // Algoritma naif akan melabeli 1200=(0), 1380=(1), 1020=(2) [koreksi > 100%!].
    // Mesin quant profesional WAJIB menolak 1200 sebagai pangkal dan mengunci (0) di 1020!
    const trapWaypoints = [
      { bar: 0, price: 1200 },
      { bar: 12, price: 1380 },
      { bar: 24, price: 1020 }, // Ekstremum terendah baru (undercut 1200)
      { bar: 38, price: 1280 }, // Wave (1) baru
      { bar: 46, price: 1140 }, // Wave (2) sehat (< 100% dari 1020->1280)
      { bar: 55, price: 1360 }, // Sedang membangun Wave (3?)
    ];

    const trapCandles: Candle[] = Array.from({ length: 56 }, (_, idx) => {
      let segIdx = 0;
      while (
        segIdx < trapWaypoints.length - 2 &&
        idx > trapWaypoints[segIdx + 1].bar
      ) {
        segIdx++;
      }
      const a = trapWaypoints[segIdx];
      const b = trapWaypoints[segIdx + 1];
      const t = (idx - a.bar) / Math.max(1, b.bar - a.bar);
      const mid = Math.round(a.price + (b.price - a.price) * t);
      const isPivotLow = idx === 0 || idx === 24 || idx === 46;
      const isPivotHigh = idx === 12 || idx === 38 || idx === 55;
      return {
        time: makeDate(idx),
        open: mid,
        high: isPivotHigh ? mid : mid + 8,
        low: isPivotLow ? mid : mid - 8,
        close: mid,
        volume: 15_000_000,
      };
    });

    const trapInd = computeAllIndicators(trapCandles);
    const trapEw = analyzeElliottWave(trapCandles, trapInd.atr14Aligned);

    expect(trapEw.points[0]?.price).toBeLessThanOrEqual(1020);
    if (trapEw.points.length >= 3) {
      const [p0, p1, p2] = trapEw.points;
      const w1 = Math.abs(p1.price - p0.price);
      const w2 = Math.abs(p2.price - p1.price);
      expect(w2).toBeLessThan(w1); // Koreksi W2 dilarang melebihi W1
      expect(p2.price).toBeGreaterThan(p0.price);
    }

    // 2. Uji Properti Lintas Banyak Saham (IDX & US) dan Multi-Horizon
    const sampleTickers: Array<{ ticker: string; region: "IDX" | "US" }> = [
      { ticker: "BBCA", region: "IDX" },
      { ticker: "BBRI", region: "IDX" },
      { ticker: "BMRI", region: "IDX" },
      { ticker: "BREN", region: "IDX" },
      { ticker: "GOTO", region: "IDX" },
      { ticker: "ANTM", region: "IDX" },
      { ticker: "NVDA", region: "US" },
      { ticker: "AAPL", region: "US" },
      { ticker: "TSLA", region: "US" },
      { ticker: "JPM", region: "US" },
    ];

    for (const item of sampleTickers) {
      for (const range of ["3M", "6M", "1Y"] as const) {
        const ds = buildSyntheticIdxDataset(item.ticker, range, item.region);
        const ind = computeAllIndicators(ds.candles);
        const ew = analyzeElliottWave(ds.candles, ind.atr14Aligned);

        expect(ew.points.length).toBeGreaterThanOrEqual(2);
        const pts = ew.points;

        if (ew.trend === "BULLISH_IMPULSE") {
          const p0 = pts[0];
          const p1 = pts[1];
          const p2 = pts[2];
          expect(p1.price).toBeGreaterThan(p0.price);
          expect(p2.price).toBeGreaterThan(p0.price); // W2 > W0 mutlak
          expect(p1.price - p2.price).toBeLessThan(p1.price - p0.price);

          if (pts.length >= 4) {
            const p3 = pts[3];
            expect(p3.price).toBeGreaterThan(p1.price);
          }
          if (pts.length >= 5) {
            const p3 = pts[3];
            const p4 = pts[4];
            expect(p4.price).toBeGreaterThan(p1.price); // W4 > W1 (No overlap)
            expect(p3.price - p4.price).toBeLessThan(p3.price - p2.price);
          }
        } else if (ew.trend === "BEARISH_IMPULSE") {
          const p0 = pts[0];
          const p1 = pts[1];
          const p2 = pts[2];
          expect(p1.price).toBeLessThan(p0.price);
          expect(p2.price).toBeLessThan(p0.price); // W2 < W0 mutlak
          expect(p2.price - p1.price).toBeLessThan(p0.price - p1.price);

          if (pts.length >= 5) {
            const p4 = pts[4];
            expect(p4.price).toBeLessThan(p1.price); // W4 < Low W1
          }
        } else if (ew.trend === "CORRECTION_ABC") {
          const p0 = pts[0];
          const pA = pts[1];
          const pB = pts[2];
          expect(pB.price).toBeLessThan(p0.price); // Wave B < Origin 0 mutlak
          expect(pB.price - pA.price).toBeLessThan(p0.price - pA.price);
        }

        // Jika ada segmen gelombang berjalan (projectedPath), pastikan juga tidak melanggar pangkal!
        if (ew.projectedPath && ew.projectedPath.length >= 2) {
          const lastProj = ew.projectedPath[ew.projectedPath.length - 1];
          if (lastProj.label === "2?") {
            expect(lastProj.price).toBeGreaterThan(pts[0].price);
          } else if (lastProj.label === "4?" && ew.trend === "BULLISH_IMPULSE") {
            expect(lastProj.price).toBeGreaterThan(pts[1].price);
          } else if (lastProj.label === "B?") {
            expect(lastProj.price).toBeLessThan(pts[0].price);
          }
        }
      }
    }
  });

  it("mendukung multi-timeframe (1H, 4H, 1D, 1W) serta menghitung MA Volume (20) dan RSI Signal SMA(14)", () => {
    for (const iv of ["1H", "4H", "1D", "1W"] as const) {
      const ds = buildSyntheticIdxDataset("BBCA", "6M", "IDX", iv);
      expect(ds.candles.length).toBeGreaterThanOrEqual(65);
      if (iv === "1H" || iv === "4H") {
        expect(ds.candles[0]?.time.length).toBeGreaterThan(10); // "YYYY-MM-DD HH:mm"
      } else {
        expect(ds.candles[0]?.time.length).toBe(10); // "YYYY-MM-DD"
      }

      const ind = computeAllIndicators(ds.candles);
      expect(ind.snapshot.volumeSma20.length).toBe(ds.candles.length - 19);
      expect(ind.snapshot.rsi14.length).toBeGreaterThan(40);
      expect(ind.snapshot.rsiSma14.length).toBeGreaterThan(25);

      const ew = analyzeElliottWave(ds.candles, ind.atr14Aligned);
      expect(ew.points.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("menegakkan standar quant CMT pada Bullish & Bearish Divergence (Non-Crossing Ray, Close-Confirm, Elder Zero-Line & Post-Pivot Integrity)", () => {
    // A. Valid Regular Bearish Divergence (Wilder Failure Swing > 60 + Non-Crossing Upper Ray)
    const bearHighs = [
      1000, 1030, 1060, 1100, 1150, 1180, 1210, // Puncak 1 di idx 6 (1210)
      1170, 1140, 1110, 1125, 1145, 1165, 1185,
      1205, 1220, 1235, 1250, 1265, // Puncak 2 lebih tinggi di idx 18 (1265)
      1230, 1205, 1185, 1170, 1160, 1150, 1145, 1140, 1135, 1130, 1125,
    ];
    const bearCandles: Candle[] = bearHighs.map((h, i) => ({
      time: makeDate(i),
      open: h - 12,
      high: h,
      low: h - 25,
      close: h - 5,
      volume: 12_000_000,
    }));
    const rsiBear: (number | null)[] = bearHighs.map((_, i) => {
      if (i === 6) return 74; // Overbought kuat
      if (i === 9) return 52; // Failure swing pullback >= 4.5 poin
      if (i === 18) return 64; // Lower High pada RSI saat harga Higher High
      return 55;
    });
    const macdBear: (number | null)[] = bearHighs.map((_, i) => {
      if (i === 6) return 14;
      if (i >= 9 && i <= 11) return -2; // Elder Zero-Line Crossover ("breaks back of bull")
      if (i === 18) return 6;
      return 3;
    });

    const validBearSignals = detectDivergences(bearCandles, rsiBear, macdBear);
    expect(
      validBearSignals.some(
        (s) => s.type === "REGULAR_BEARISH" && s.indicator === "RSI_14"
      )
    ).toBe(true);
    expect(
      validBearSignals.some(
        (s) => s.type === "REGULAR_BEARISH" && s.indicator === "MACD"
      )
    ).toBe(true);

    // B. Tolak Palsu #1: Pelanggaran Non-Crossing Ray (ada puncak tengah di idx 12 menembus garis atas!)
    const crossedCandles = bearCandles.map((c, i) =>
      i === 12
        ? { ...c, high: 1290, close: 1285 } // Menembus garis ray 1210 -> 1265!
        : c
    );
    const crossedSignals = detectDivergences(crossedCandles, rsiBear, macdBear);
    expect(crossedSignals.length).toBe(0);

    // C. Tolak Palsu #2: Divergensi Sudah Gagal / Jebol Pasca-Pivot (bar 24 breakout ke 1310!)
    const invalidatedCandles = bearCandles.map((c, i) =>
      i === 24 ? { ...c, high: 1310, close: 1305 } : c
    );
    const invalidatedSignals = detectDivergences(
      invalidatedCandles,
      rsiBear,
      macdBear
    );
    expect(invalidatedSignals.length).toBe(0);

    // D. Tolak Palsu #3: Fake Wick-Only Divergence (Low menembus tipis 995 < 1000 tapi Close justru NAIK 1040 > 1005!)
    const wickPrices = [
      1200, 1160, 1120, 1080, 1040, 1020, 1000, // Lembah 1 di idx 6: low=1000, close=1005
      1040, 1080, 1110, 1090, 1070, 1055, 1045,
      1035, 1030, 1025, 1020, 995, // Lembah 2 di idx 18: hanya jarum low=995, tapi close kita set 1040!
      1050, 1065, 1080, 1095, 1105, 1115, 1120, 1125, 1130, 1135, 1140,
    ];
    const fakeWickCandles: Candle[] = wickPrices.map((p, i) => ({
      time: makeDate(i),
      open: i === 18 ? 1042 : p + 8,
      high: i === 18 ? 1050 : p + 18,
      low: p,
      close: i === 18 ? 1040 : p + 5, // Close idx 18 (1040) > Close idx 6 (1005)!
      volume: 10_000_000,
    }));
    const rsiFakeWick: (number | null)[] = wickPrices.map((_, i) => {
      if (i === 6) return 26;
      if (i === 9) return 48;
      if (i === 18) return 35;
      return 44;
    });
    const fakeWickSignals = detectDivergences(
      fakeWickCandles,
      rsiFakeWick,
      wickPrices.map(() => -2)
    );
    expect(
      fakeWickSignals.filter((s) => s.type === "REGULAR_BULLISH").length
    ).toBe(0);
  });

  it("memvalidasi mesin Fundamental & Valuasi Institusional (DCF, Gordon ROE-PBV, Piotroski F-Score, Altman Z'') dan universe 200+ emiten", async () => {
    // 1. Universe Screener wajib mencakup > 110 emiten IDX dan >= 85 emiten US (> 200 total!)
    expect(IDX_SCREENER_UNIVERSE.length).toBeGreaterThanOrEqual(110);
    expect(US_SCREENER_UNIVERSE.length).toBeGreaterThanOrEqual(85);
    expect(
      IDX_SCREENER_UNIVERSE.length + US_SCREENER_UNIVERSE.length
    ).toBeGreaterThanOrEqual(200);

    const fundAdapter = new CalibratedFundamentalAdapter();

    // 2. Uji Valuasi Bank (Gordon ROE-PBV Model) pada BBRI vs Deep Value Energi pada ADRO vs US Compounder pada MSFT
    const bbriProf = resolveGlobalStockProfile("BBRI", "IDX");
    const bbriRaw = await fundAdapter.getFundamentalSnapshot(bbriProf, 4380);
    const bbriFund = analyzeFundamentals(bbriProf, 4380, bbriRaw);
    expect(bbriFund.valuationMethod).toBe("GORDON_ROE_PBV_BANK");
    expect(bbriFund.fairValue).toBeGreaterThan(2000);
    expect(bbriFund.piotroski.totalScore).toBeGreaterThanOrEqual(0);
    expect(bbriFund.piotroski.totalScore).toBeLessThanOrEqual(9);

    const adroProf = resolveGlobalStockProfile("ADRO", "IDX");
    const adroRaw = await fundAdapter.getFundamentalSnapshot(adroProf, 2560);
    const adroFund = analyzeFundamentals(adroProf, 2560, adroRaw);
    expect(adroFund.valuationMethod).toBe("BLENDED_DCF_GRAHAM_MULTIPLES");
    expect(adroFund.peTtm).toBeGreaterThan(0);
    expect(adroFund.peTtm).toBeLessThan(10);
    expect(adroFund.marginOfSafetyPct).toBeGreaterThan(10); // Deep value cashcow!

    const msftProf = resolveGlobalStockProfile("MSFT", "US");
    const msftRaw = await fundAdapter.getFundamentalSnapshot(msftProf, 428.2);
    const msftFund = analyzeFundamentals(msftProf, 428.2, msftRaw);
    expect(msftFund.factors.qualityScore).toBeGreaterThanOrEqual(75);
    expect(msftFund.altmanZone).toBe("SAFE");

    // 3. Pastikan saham pra-laba (EPS negatif mis. GOTO) tetap aman bebas NaN/negatif pada Fair Value
    const gotoProf = resolveGlobalStockProfile("GOTO", "IDX");
    const gotoRaw = await fundAdapter.getFundamentalSnapshot(gotoProf, 76);
    const gotoFund = analyzeFundamentals(gotoProf, 76, gotoRaw);
    expect(Number.isFinite(gotoFund.fairValue)).toBe(true);
    expect(gotoFund.fairValue).toBeGreaterThan(0);

    const fCheck = computePiotroskiFScore(msftRaw);
    expect(fCheck.details).toHaveLength(9);
  });

  it("membuktikan secara kausal indikator pemicu kenaikan historis per saham tanpa look-ahead bias", () => {
    // Bangun saham sintetis 120 bar di mana setiap kali terjadi Volume Breakout (>2x MA20),
    // harga reli konsisten +8% selama 7 bar ke depan, sedangkan hari biasa cenderung datar/turun tipis.
    const breakoutBars = new Set([28, 46, 64, 82, 100, 118]);
    const candles: Candle[] = [];
    let p = 1000;

    for (let i = 0; i < 120; i++) {
      // Apakah berada dalam 7 bar pasca salah satu breakout?
      let inPostBreakoutRally = false;
      for (const bIdx of breakoutBars) {
        if (i > bIdx && i <= bIdx + 7) {
          inPostBreakoutRally = true;
          break;
        }
      }

      const isBreakoutTrigger = breakoutBars.has(i);
      const open = p;
      const close = isBreakoutTrigger
        ? Math.round(p * 1.028)
        : inPostBreakoutRally
          ? Math.round(p * 1.012)
          : Math.round(p * 0.997);

      candles.push({
        time: makeDate(i),
        open,
        high: Math.max(open, close) + 6,
        low: Math.min(open, close) - 4,
        close,
        volume: isBreakoutTrigger ? 45_000_000 : 10_000_000,
        frequency: isBreakoutTrigger ? 4500 : 1200,
      });
      p = close;
    }

    const aligned = computeAllIndicators(candles);
    const attribution = backtestHistoricalSignals({
      ticker: "TEST",
      candles,
      aligned,
      horizon: "SHORT_SWING",
    });

    expect(attribution.evaluatedBarsCount).toBeGreaterThan(60);
    expect(attribution.rankedSignals.length).toBeGreaterThan(0);

    const volBreakoutStat = attribution.rankedSignals.find(
      (s) => s.id === "VOLUME_BREAKOUT_MA20"
    );
    expect(volBreakoutStat).toBeDefined();
    expect(volBreakoutStat?.sampleCount).toBeGreaterThanOrEqual(4);
    expect(volBreakoutStat?.winRatePct).toBe(100);
    expect(volBreakoutStat?.alphaVsBaselinePct).toBeGreaterThan(2);
    expect(volBreakoutStat?.isActiveNow).toBe(true); // Bar 118 berada di 3 bar terakhir!

    // Verifikasi akurasi matematis setiap sampel terealisasi
    for (const smp of volBreakoutStat?.recentSamples ?? []) {
      const expectedRet = Number(
        (((smp.exitPrice - smp.entryPrice) / smp.entryPrice) * 100).toFixed(2)
      );
      expect(smp.forwardReturnPct).toBe(expectedRet);
    }
  });

  it("menyusun rencana Trading Idea (Entry, SL, TP1, TP2 & R:R) sesuai fraksi harga bursa tanpa pelanggaran urutan level", async () => {
    // 1. Uji fraksi harga resmi BEI (Rp 1, Rp 2, Rp 5, Rp 10, Rp 25) dan sen USD ($0.01)
    expect(quantizeOrderBookPrice(143.7, "IDX", "IDR")).toBe(144);
    expect(quantizeOrderBookPrice(345, "IDX", "IDR")).toBe(346);
    expect(quantizeOrderBookPrice(1463, "IDX", "IDR")).toBe(1465);
    expect(quantizeOrderBookPrice(3486, "IDX", "IDR")).toBe(3490);
    expect(quantizeOrderBookPrice(9662, "IDX", "IDR")).toBe(9650);
    expect(quantizeOrderBookPrice(142.857, "US", "USD")).toBe(142.86);

    // 2. Uji invarian urutan level (SL < EntryLow <= EntryMid <= EntryHigh < TP1 < TP2) & R:R >= 1.5
    const fundAdapter = new CalibratedFundamentalAdapter();
    for (const sample of [
      { ticker: "BBCA", region: "IDX" as const },
      { ticker: "ADRO", region: "IDX" as const },
      { ticker: "GOTO", region: "IDX" as const },
      { ticker: "NVDA", region: "US" as const },
      { ticker: "MSFT", region: "US" as const },
    ]) {
      const prof = resolveGlobalStockProfile(sample.ticker, sample.region);
      const ds = buildSyntheticIdxDataset(sample.ticker, "1Y", sample.region);
      const aligned = computeAllIndicators(ds.candles);
      const phase = analyzeMarketPhase(ds.candles, aligned);
      const wave = analyzeElliottWave(ds.candles, aligned.atr14Aligned);
      const divs = detectDivergences(
        ds.candles,
        aligned.rsi14Aligned,
        aligned.macdLineAligned,
        aligned.macdHistAligned,
        aligned.atr14Aligned,
        aligned.sma50Aligned
      );
      const fvg = analyzeFairValueGaps(ds.candles, aligned.atr14Aligned);
      const harmonic = analyzeHarmonicPatterns(ds.candles, aligned.atr14Aligned);
      const vpvr = analyzeVpvr(ds.candles, 24, prof.lotSize);
      const flow = analyzeBrokerFlow(
        ds.candles,
        [],
        sample.region === "US" ? US_INSTITUTIONAL_DESKS : IDX_BROKERS,
        "1M",
        prof.lotSize
      );
      const close = ds.candles[ds.candles.length - 1].close;
      const rawFund = await fundAdapter.getFundamentalSnapshot(prof, close);
      const fundamentals = analyzeFundamentals(prof, close, rawFund);

      const plan = generateTradingIdea({
        profile: prof,
        horizon: "MEDIUM_SWING",
        currentPrice: close,
        indicators: aligned.snapshot,
        marketPhase: phase,
        elliottWave: wave,
        divergences: divs,
        fvg,
        harmonic,
        vpvr,
        brokerFlow: flow,
        fundamentals,
      });

      expect(plan.stopLoss).toBeLessThan(plan.entryLow);
      expect(plan.entryLow).toBeLessThanOrEqual(plan.entryMid);
      expect(plan.entryMid).toBeLessThanOrEqual(plan.entryHigh);
      expect(plan.tp1).toBeGreaterThan(plan.entryHigh);
      expect(plan.tp2).toBeGreaterThan(plan.tp1);
      expect(plan.stopLossPct).toBeLessThan(0);
      expect(plan.tp1Pct).toBeGreaterThan(0);
      expect(plan.tp2Pct).toBeGreaterThan(plan.tp1Pct);
      expect(plan.rrTp1).toBeGreaterThanOrEqual(1.5);
      expect(plan.rrTp2).toBeGreaterThan(plan.rrTp1);
      expect(plan.suggestedAllocationPct).toBeGreaterThanOrEqual(4);
      expect(plan.suggestedAllocationPct).toBeLessThanOrEqual(25);
    }
  });

  it("menghitung Stochastic RSI Chande & Kroll (14, 14, 3, 3) secara presisi dalam rentang [0, 100] dan aman dari pembagian nol", () => {
    const ds = buildSyntheticIdxDataset("BBCA", "6M", "IDX");
    const aligned = computeAllIndicators(ds.candles);

    // Panjang eksak: N candle -> RSI(14) = N - 14 -> Raw Stoch(14) = N - 27 -> %K SMA(3) = N - 29 -> %D SMA(3) = N - 31
    expect(aligned.snapshot.stochRsi.length).toBe(ds.candles.length - 31);
    for (const pt of aligned.snapshot.stochRsi) {
      expect(Number.isFinite(pt.k)).toBe(true);
      expect(Number.isFinite(pt.d)).toBe(true);
      expect(pt.k).toBeGreaterThanOrEqual(0);
      expect(pt.k).toBeLessThanOrEqual(100);
      expect(pt.d).toBeGreaterThanOrEqual(0);
      expect(pt.d).toBeLessThanOrEqual(100);
    }

    // Uji seri harga datar sempurna (Highest RSI - Lowest RSI == 0) wajib bebas NaN dan bernilai netral 50
    const flatCandles: Candle[] = Array.from({ length: 45 }, (_, i) => ({
      time: makeDate(i),
      open: 1000,
      high: 1005,
      low: 995,
      close: 1000,
      volume: 5_000_000,
    }));
    const flatInd = computeAllIndicators(flatCandles);
    expect(flatInd.snapshot.stochRsi.length).toBe(45 - 31);
    for (const pt of flatInd.snapshot.stochRsi) {
      expect(pt.k).toBe(50);
      expect(pt.d).toBe(50);
    }

    // Uji integrasi parameter StochRSI Bullish Cross pada Confluence Verdict
    const phase = analyzeMarketPhase(ds.candles, aligned);
    const wave = analyzeElliottWave(ds.candles, aligned.atr14Aligned);
    const flow = analyzeBrokerFlow(ds.candles, [], IDX_BROKERS, "1M", 100);
    const verdict = computeConfluenceVerdict({
      close: ds.candles[ds.candles.length - 1].close,
      marketPhase: phase,
      elliottWave: wave,
      divergences: [],
      stochRsi: [
        { time: "2026-01-01", k: 18, d: 21 },
        { time: "2026-01-02", k: 27, d: 22 },
      ],
      brokerFlow: flow,
    });
    expect(verdict.pillars.some((p) => p.name === "StochRSI")).toBe(true);
  });
});
