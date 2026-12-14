"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import {
  CANDLE_INTERVAL_META,
  type Candle,
  type CandleInterval,
  type CurrencyCode,
  type MarketRegion,
  type TimeRange,
} from "@/core/types/market";
import {
  formatCompactVolumeUnit,
  formatPlainPrice,
  volumeUnitShort,
} from "@/lib/format";
import type {
  DivergenceSignal,
  ElliottWaveAnalysis,
  FrequencyAnalysis,
  FvgAnalysis,
  HarmonicAnalysis,
  IndicatorSnapshot,
  MarketPhaseAnalysis,
  VpvrAnalysis,
} from "@/core/types/technical";
import type { TradingIdeaPlan } from "@/core/types/trading-idea";
import { DrawingToolbar } from "./drawing/DrawingToolbar";
import { renderAllDrawings } from "./drawing/drawing.renderer";
import {
  loadTickerDrawings,
  saveTickerDrawings,
} from "./drawing/drawing.storage";
import {
  TOOL_DEFAULT_COLORS,
  TOOL_REQUIRED_POINTS,
  type ChartAnchorPoint,
  type DrawingToolType,
  type UserDrawing,
} from "./drawing/drawing.types";

interface StockTechnicalChartProps {
  readonly ticker: string;
  readonly region?: MarketRegion;
  readonly currency?: CurrencyCode;
  readonly lotSize?: number;
  readonly interval?: CandleInterval;
  readonly onChangeInterval?: (interval: CandleInterval) => void;
  readonly range: TimeRange;
  readonly onChangeRange: (range: TimeRange) => void;
  readonly candles: readonly Candle[];
  readonly indicators: IndicatorSnapshot;
  readonly elliottWave: ElliottWaveAnalysis;
  readonly divergences: readonly DivergenceSignal[];
  readonly fvg: FvgAnalysis;
  readonly harmonic: HarmonicAnalysis;
  readonly frequency: FrequencyAnalysis;
  readonly vpvr: VpvrAnalysis;
  readonly marketPhase: MarketPhaseAnalysis;
  readonly tradingIdea?: TradingIdeaPlan;
}

const CHART_FONT =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace';

/**
 * Konversi waktu string domain ("YYYY-MM-DD" atau "YYYY-MM-DD HH:mm") ke tipe Time Lightweight Charts
 * agar mendukung penuh baik candle Harian/Mingguan maupun Intraday (1H/4H).
 */
function toChartTime(t: string): Time {
  if (t.length === 10) return t as Time;
  const iso = t.includes("T") ? t : `${t.replace(" ", "T")}:00Z`;
  return Math.floor(Date.parse(iso) / 1000) as Time;
}

export function StockTechnicalChart({
  ticker,
  region = "IDX",
  currency = "IDR",
  lotSize = 100,
  interval = "1D",
  onChangeInterval,
  range,
  onChangeRange,
  candles,
  indicators,
  elliottWave,
  divergences,
  fvg,
  harmonic,
  frequency,
  vpvr,
  marketPhase,
  tradingIdea,
}: StockTechnicalChartProps) {
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const vpvrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick", Time> | null>(null);
  const pane0HeightRef = useRef<number>(400);
  const canvasWidthRef = useRef<number>(600);

  // Toggles Overlay Algoritmik: Default hanya indikator inti yang aktif agar chart bersih (sisanya dapat diaktifkan sesuai kebutuhan)
  const [showTradePlan, setShowTradePlan] = useState(true);
  const [showMA, setShowMA] = useState(true);
  const [showVpvr, setShowVpvr] = useState(false);
  const [showWave, setShowWave] = useState(false);
  const [showHarmonic, setShowHarmonic] = useState(false);
  const [showFvg, setShowFvg] = useState(false);
  const [showDivergence, setShowDivergence] = useState(false);
  const [showSR, setShowSR] = useState(false);

  const [showRsiPane, setShowRsiPane] = useState(true);
  const [showStochRsiPane, setShowStochRsiPane] = useState(false);
  const [showFreqPane, setShowFreqPane] = useState(false);

  // State Interactive Manual Drawing Suite
  const [activeTool, setActiveTool] = useState<DrawingToolType>("CURSOR");
  const [magnetEnabled, setMagnetEnabled] = useState(true);
  const [drawings, setDrawings] = useState<UserDrawing[]>([]);
  const [draftPoints, setDraftPoints] = useState<ChartAnchorPoint[]>([]);
  const [hoverAnchor, setHoverAnchor] = useState<ChartAnchorPoint | null>(null);

  const storageKey = interval === "1D" ? ticker : `${ticker}:${interval}`;

  // Muat gambar tersimpan tiap kali pindah kode saham atau timeframe candle
  useEffect(() => {
    setDrawings(loadTickerDrawings(storageKey));
    setDraftPoints([]);
    setHoverAnchor(null);
  }, [storageKey]);

  // Tombol ESC membatalkan proses menggambar & kembali ke mode Kursor
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDraftPoints([]);
        setHoverAnchor(null);
        setActiveTool("CURSOR");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Fungsi merender ulang kanvas gambar manual (dipanggil saat zoom/pan maupun saat menggambar)
  const redrawManualCanvas = useCallback(() => {
    const canvas = drawingCanvasRef.current;
    const chart = chartRef.current;
    const series = candleSeriesRef.current;
    if (!canvas || !chart || !series) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rightScaleWidth = chart.priceScale("right", 0).width() || 60;
    const containerW = chartContainerRef.current?.clientWidth ?? 600;
    const cssWidth = Math.max(0, containerW - rightScaleWidth);
    const cssHeight = pane0HeightRef.current;

    canvasWidthRef.current = cssWidth;
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    if (
      canvas.width !== Math.round(cssWidth * dpr) ||
      canvas.height !== Math.round(cssHeight * dpr)
    ) {
      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(cssHeight * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const draft: UserDrawing | null =
      activeTool !== "CURSOR" && draftPoints.length > 0
        ? {
            id: "DRAFT",
            tool: activeTool,
            color: TOOL_DEFAULT_COLORS[activeTool],
            points: hoverAnchor ? [...draftPoints, hoverAnchor] : draftPoints,
          }
        : null;

    renderAllDrawings({
      ctx,
      width: cssWidth,
      height: cssHeight,
      drawings,
      draft,
      currency,
      project: (anchor) => {
        const x = chart.timeScale().timeToCoordinate(toChartTime(anchor.time));
        const y = series.priceToCoordinate(anchor.price);
        if (x === null || y === null) return null;
        return { x, y };
      },
    });
  }, [activeTool, currency, draftPoints, drawings, hoverAnchor]);

  const redrawRef = useRef(redrawManualCanvas);
  useEffect(() => {
    redrawRef.current = redrawManualCanvas;
    redrawManualCanvas();
  }, [redrawManualCanvas]);

  const lotDivisor = Math.max(1, lotSize);

  // =========================================================================
  // EFFECT UTAMA: INISIALISASI MULTI-PANE LIGHTWEIGHT CHARTS + VPVR OVERLAY
  // =========================================================================
  useEffect(() => {
    const container = chartContainerRef.current;
    const vpvrCanvas = vpvrCanvasRef.current;
    if (!container || candles.length === 0) return;

    const isIntraday = interval === "1H" || interval === "4H";
    const activeSubPanes =
      (showFreqPane ? 1 : 0) +
      (showRsiPane ? 1 : 0) +
      (showStochRsiPane ? 1 : 0);
    const totalHeight =
      activeSubPanes === 3
        ? 760
        : activeSubPanes === 2
          ? 650
          : activeSubPanes === 1
            ? 540
            : 430;

    const chart = createChart(container, {
      width: container.clientWidth,
      height: totalHeight,
      layout: {
        background: { type: ColorType.Solid, color: "#070a12" },
        textColor: "#64748b",
        fontFamily: CHART_FONT,
        fontSize: 11,
        panes: {
          enableResize: true,
          separatorColor: "rgba(255, 255, 255, 0.08)",
          separatorHoverColor: "rgba(16, 185, 129, 0.3)",
        },
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.03)" },
        horzLines: { color: "rgba(255, 255, 255, 0.03)" },
      },
      rightPriceScale: {
        borderColor: "rgba(255, 255, 255, 0.07)",
      },
      timeScale: {
        borderColor: "rgba(255, 255, 255, 0.07)",
        timeVisible: isIntraday,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(
      CandlestickSeries,
      {
        upColor: "#10b981",
        downColor: "#f43f5e",
        borderUpColor: "#10b981",
        borderDownColor: "#f43f5e",
        wickUpColor: "#10b981",
        wickDownColor: "#f43f5e",
      },
      0
    );

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;

    candleSeries.setData(
      candles.map((c) => ({
        time: toChartTime(c.time),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    const volumeSeries = chart.addSeries(
      HistogramSeries,
      {
        priceFormat: { type: "volume" },
        priceScaleId: "volume",
        priceLineVisible: false,
        lastValueVisible: false,
      },
      0
    );
    chart.priceScale("volume", 0).applyOptions({
      scaleMargins: { top: 0.83, bottom: 0 },
    });
    volumeSeries.setData(
      candles.map((c) => ({
        time: toChartTime(c.time),
        value: Math.round(c.volume / lotDivisor),
        color:
          c.close >= c.open
            ? "rgba(16, 185, 129, 0.16)"
            : "rgba(244, 63, 94, 0.16)",
      }))
    );

    // Garis MA Volume (20) langsung di atas histogram volume bawah
    if (showMA && indicators.volumeSma20.length > 0) {
      const volMa20Series = chart.addSeries(
        LineSeries,
        {
          color: "rgba(245, 158, 11, 0.72)",
          lineWidth: 1,
          priceScaleId: "volume",
          priceLineVisible: false,
          lastValueVisible: false,
        },
        0
      );
      volMa20Series.setData(
        indicators.volumeSma20.map((p) => ({
          time: toChartTime(p.time),
          value: Math.round(p.value / lotDivisor),
        }))
      );
    }

    if (showVpvr && vpvr.bins.length > 0) {
      candleSeries.createPriceLine({
        price: vpvr.pocPrice,
        color: "rgba(245, 158, 11, 0.85)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "POC",
      });
      candleSeries.createPriceLine({
        price: vpvr.vahPrice,
        color: "rgba(56, 189, 248, 0.5)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "VAH",
      });
      candleSeries.createPriceLine({
        price: vpvr.valPrice,
        color: "rgba(56, 189, 248, 0.5)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "VAL",
      });
    }

    if (showMA) {
      const ma20Series = chart.addSeries(
        LineSeries,
        {
          color: "rgba(148, 163, 184, 0.55)",
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
        },
        0
      );
      ma20Series.setData(
        indicators.sma20.map((p) => ({
          time: toChartTime(p.time),
          value: p.value,
        }))
      );

      const ma50Series = chart.addSeries(
        LineSeries,
        {
          color: "rgba(245, 158, 11, 0.7)",
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
        },
        0
      );
      ma50Series.setData(
        indicators.sma50.map((p) => ({
          time: toChartTime(p.time),
          value: p.value,
        }))
      );
    }

    if (showTradePlan && tradingIdea) {
      candleSeries.createPriceLine({
        price: tradingIdea.tp2,
        color: "rgba(45, 212, 191, 0.85)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: `TP2 (+${tradingIdea.tp2Pct}%)`,
      });
      candleSeries.createPriceLine({
        price: tradingIdea.tp1,
        color: "rgba(16, 185, 129, 0.9)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `TP1 (+${tradingIdea.tp1Pct}%)`,
      });
      candleSeries.createPriceLine({
        price: tradingIdea.entryMid,
        color: "rgba(56, 189, 248, 0.8)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "ENTRY",
      });
      candleSeries.createPriceLine({
        price: tradingIdea.stopLoss,
        color: "rgba(244, 63, 94, 0.92)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `SL (${tradingIdea.stopLossPct}%)`,
      });
    }

    if (showSR) {
      candleSeries.createPriceLine({
        price: marketPhase.resistanceLevel,
        color: "rgba(244, 63, 94, 0.5)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "RES",
      });
      candleSeries.createPriceLine({
        price: marketPhase.supportLevel,
        color: "rgba(16, 185, 129, 0.5)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "SUP",
      });
    }

    const markers: SeriesMarker<Time>[] = [];

    if (showFvg) {
      const zonesToDraw = [fvg.nearestBullish, fvg.nearestBearish].filter(
        (z): z is NonNullable<typeof z> => z !== null && z.time < z.endTime
      );

      for (const zone of zonesToDraw) {
        const isBull = zone.direction === "BULLISH";
        const edgeColor = isBull
          ? "rgba(16, 185, 129, 0.6)"
          : "rgba(244, 63, 94, 0.6)";
        const ceColor = isBull
          ? "rgba(16, 185, 129, 0.3)"
          : "rgba(244, 63, 94, 0.3)";

        const topSeries = chart.addSeries(
          LineSeries,
          {
            color: edgeColor,
            lineWidth: 1,
            lineStyle: LineStyle.Solid,
            priceLineVisible: false,
            lastValueVisible: true,
            title: isBull ? "Bull FVG" : "Bear FVG",
          },
          0
        );
        topSeries.setData([
          { time: toChartTime(zone.time), value: zone.top },
          { time: toChartTime(zone.endTime), value: zone.top },
        ]);

        const botSeries = chart.addSeries(
          LineSeries,
          {
            color: edgeColor,
            lineWidth: 1,
            lineStyle: LineStyle.Solid,
            priceLineVisible: false,
            lastValueVisible: false,
          },
          0
        );
        botSeries.setData([
          { time: toChartTime(zone.time), value: zone.bottom },
          { time: toChartTime(zone.endTime), value: zone.bottom },
        ]);

        const midSeries = chart.addSeries(
          LineSeries,
          {
            color: ceColor,
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            priceLineVisible: false,
            lastValueVisible: false,
          },
          0
        );
        midSeries.setData([
          { time: toChartTime(zone.time), value: zone.midpoint },
          { time: toChartTime(zone.endTime), value: zone.midpoint },
        ]);
      }
    }

    if (showWave && elliottWave.points.length >= 2) {
      const pts = elliottWave.points;
      const lastPt = pts[pts.length - 1];
      const hasDevelopingTailPoint = Boolean(lastPt?.isDeveloping);

      const confirmedPts = hasDevelopingTailPoint ? pts.slice(0, -1) : pts;

      if (confirmedPts.length >= 2) {
        const waveLine = chart.addSeries(
          LineSeries,
          {
            color: "#a78bfa",
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            priceLineVisible: false,
            lastValueVisible: false,
          },
          0
        );

        const dedupConfirmed = new Map<string, number>();
        for (const pt of confirmedPts) {
          dedupConfirmed.set(pt.time, pt.price);
        }
        const sortedConfirmed = Array.from(dedupConfirmed.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([time, value]) => ({ time: toChartTime(time), value }));

        if (sortedConfirmed.length >= 2) {
          waveLine.setData(sortedConfirmed);
        }
      }

      // Segmen gelombang aktif / belum selesai digambar putus-putus agar terpisah jelas dari gelombang historis
      const devSegment = hasDevelopingTailPoint
        ? [
            {
              label: pts[pts.length - 2].label,
              time: pts[pts.length - 2].time,
              price: pts[pts.length - 2].price,
            },
            {
              label: `${lastPt.label}?`,
              time: lastPt.time,
              price: lastPt.price,
            },
          ]
        : elliottWave.projectedPath && elliottWave.projectedPath.length >= 2
          ? elliottWave.projectedPath
          : [];

      if (
        devSegment.length >= 2 &&
        devSegment[0].time < devSegment[devSegment.length - 1].time
      ) {
        const devWaveLine = chart.addSeries(
          LineSeries,
          {
            color: "#e879f9",
            lineWidth: 2,
            lineStyle: LineStyle.Dashed,
            priceLineVisible: false,
            lastValueVisible: false,
          },
          0
        );

        const dedupDev = new Map<string, number>();
        for (const pt of devSegment) {
          dedupDev.set(pt.time, pt.price);
        }
        const sortedDev = Array.from(dedupDev.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([time, value]) => ({ time: toChartTime(time), value }));

        if (sortedDev.length >= 2) {
          devWaveLine.setData(sortedDev);
        }
      }

      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const prev = i > 0 ? pts[i - 1] : pts[1] ?? null;
        const isPeak =
          i === 0 && pts[1]
            ? pt.price > pts[1].price
            : prev
              ? pt.price >= prev.price
              : false;
        markers.push({
          time: toChartTime(pt.time),
          position: isPeak ? "aboveBar" : "belowBar",
          color: pt.isDeveloping ? "#f0abfc" : "#c4b5fd",
          shape: "circle",
          text: pt.isDeveloping ? `(${pt.label}?)` : `(${pt.label})`,
        });
      }

      if (
        !hasDevelopingTailPoint &&
        elliottWave.projectedPath &&
        elliottWave.projectedPath.length >= 2
      ) {
        const pStart = elliottWave.projectedPath[0];
        const pEnd =
          elliottWave.projectedPath[elliottWave.projectedPath.length - 1];
        if (pEnd.time > pStart.time) {
          markers.push({
            time: toChartTime(pEnd.time),
            position: pEnd.price >= pStart.price ? "aboveBar" : "belowBar",
            color: "#f0abfc",
            shape: "circle",
            text: `(${pEnd.label})`,
          });
        }
      }

      if (elliottWave.invalidationLevel !== null) {
        candleSeries.createPriceLine({
          price: elliottWave.invalidationLevel,
          color: "rgba(244, 63, 94, 0.45)",
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: "EW Inv",
        });
      }
    }

    if (showHarmonic && harmonic.primaryPattern) {
      const hp = harmonic.primaryPattern;
      const harmonicColor = "#f59e0b";

      const dedupHarmonic = new Map<string, number>();
      for (const pt of hp.points) {
        dedupHarmonic.set(pt.time, pt.price);
      }
      const sortedHpData = Array.from(dedupHarmonic.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([time, value]) => ({ time: toChartTime(time), value }));

      if (sortedHpData.length >= 2) {
        const hpLine = chart.addSeries(
          LineSeries,
          {
            color: harmonicColor,
            lineWidth: 2,
            lineStyle:
              hp.status === "FORMING_PRZ" ? LineStyle.Dashed : LineStyle.Solid,
            priceLineVisible: false,
            lastValueVisible: false,
          },
          0
        );
        hpLine.setData(sortedHpData);
      }

      for (let i = 0; i < hp.points.length; i++) {
        const pt = hp.points[i];
        const prev = i > 0 ? hp.points[i - 1] : null;
        const isPeak = prev ? pt.price >= prev.price : false;
        markers.push({
          time: toChartTime(pt.time),
          position: isPeak ? "aboveBar" : "belowBar",
          color: harmonicColor,
          shape: pt.leg === "D" ? "square" : "circle",
          text: pt.leg === "D" ? `D (${hp.name})` : pt.leg,
        });
      }
    }

    if (showDivergence && divergences.length > 0) {
      for (const div of divergences.slice(0, 2)) {
        const isBull = div.type.includes("BULLISH");
        const divColor = isBull ? "#10b981" : "#f43f5e";
        if (div.startTime < div.endTime) {
          const divSeries = chart.addSeries(
            LineSeries,
            {
              color: divColor,
              lineWidth: 2,
              lineStyle: LineStyle.Dashed,
              priceLineVisible: false,
              lastValueVisible: false,
            },
            0
          );
          divSeries.setData([
            { time: toChartTime(div.startTime), value: div.startPrice },
            { time: toChartTime(div.endTime), value: div.endPrice },
          ]);
        }
        markers.push({
          time: toChartTime(div.endTime),
          position: isBull ? "belowBar" : "aboveBar",
          color: divColor,
          shape: isBull ? "arrowUp" : "arrowDown",
          text: isBull ? "BULL DIV" : "BEAR DIV",
        });
      }
    }

    if (markers.length > 0) {
      markers.sort((a, b) =>
        typeof a.time === "number" && typeof b.time === "number"
          ? a.time - b.time
          : String(a.time).localeCompare(String(b.time))
      );
      createSeriesMarkers(candleSeries, markers);
    }

    let nextPaneIndex = 1;

    if (showFreqPane) {
      const freqPaneIdx = nextPaneIndex++;
      const freqHist = chart.addSeries(
        HistogramSeries,
        {
          priceLineVisible: false,
          lastValueVisible: true,
          title: "Freq Z",
        },
        freqPaneIdx
      );
      freqHist.setData(
        frequency.series.map((pt) => ({
          time: toChartTime(pt.time),
          value: pt.analyzerScore,
          color:
            pt.analyzerScore >= 71
              ? "#f59e0b"
              : "rgba(148, 163, 184, 0.22)",
        }))
      );

      freqHist.createPriceLine({
        price: 71,
        color: "rgba(245, 158, 11, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "+1.8σ",
      });

      const lotPerTxLine = chart.addSeries(
        LineSeries,
        {
          color: "#10b981",
          lineWidth: 2,
          priceScaleId: "lotTx",
          priceLineVisible: false,
          lastValueVisible: false,
        },
        freqPaneIdx
      );
      chart.priceScale("lotTx", freqPaneIdx).applyOptions({
        scaleMargins: { top: 0.15, bottom: 0.15 },
      });
      lotPerTxLine.setData(
        frequency.series.map((pt) => ({
          time: toChartTime(pt.time),
          value: pt.avgLotPerTx,
        }))
      );
    }

    if (showRsiPane) {
      const rsiPaneIdx = nextPaneIndex++;
      const rsiMap = new Map(indicators.rsi14.map((p) => [p.time, p.value]));
      const rsiMaMap = new Map(
        indicators.rsiSma14.map((p) => [p.time, p.value])
      );

      const rsiSeries = chart.addSeries(
        LineSeries,
        {
          color: "#38bdf8",
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
          title: "RSI 14",
        },
        rsiPaneIdx
      );

      rsiSeries.setData(
        candles.map((c) => {
          const val = rsiMap.get(c.time);
          return val !== undefined
            ? { time: toChartTime(c.time), value: val }
            : { time: toChartTime(c.time) };
        })
      );

      if (indicators.rsiSma14.length > 0) {
        const rsiMaSeries = chart.addSeries(
          LineSeries,
          {
            color: "rgba(245, 158, 11, 0.7)",
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
          },
          rsiPaneIdx
        );
        rsiMaSeries.setData(
          candles.map((c) => {
            const val = rsiMaMap.get(c.time);
            return val !== undefined
              ? { time: toChartTime(c.time), value: val }
              : { time: toChartTime(c.time) };
          })
        );
      }

      rsiSeries.createPriceLine({
        price: 70,
        color: "rgba(244, 63, 94, 0.35)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "70",
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: "rgba(16, 185, 129, 0.35)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "30",
      });

      if (showDivergence) {
        for (const div of divergences
          .filter((d) => d.indicator === "RSI_14")
          .slice(0, 3)) {
          if (div.startTime < div.endTime) {
            const isBull = div.type.includes("BULLISH");
            const rsiDivLine = chart.addSeries(
              LineSeries,
              {
                color: isBull ? "#10b981" : "#f43f5e",
                lineWidth: 2,
                lineStyle: LineStyle.Dashed,
                priceLineVisible: false,
                lastValueVisible: false,
              },
              rsiPaneIdx
            );
            rsiDivLine.setData([
              {
                time: toChartTime(div.startTime),
                value: div.startIndicatorValue,
              },
              { time: toChartTime(div.endTime), value: div.endIndicatorValue },
            ]);
          }
        }
      }
    }

    if (showStochRsiPane) {
      const stochPaneIdx = nextPaneIndex++;
      const stochKMap = new Map(indicators.stochRsi.map((p) => [p.time, p.k]));
      const stochDMap = new Map(indicators.stochRsi.map((p) => [p.time, p.d]));

      const stochKSeries = chart.addSeries(
        LineSeries,
        {
          color: "#38bdf8",
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
          title: "Stoch %K",
        },
        stochPaneIdx
      );
      stochKSeries.setData(
        candles.map((c) => {
          const val = stochKMap.get(c.time);
          return val !== undefined
            ? { time: toChartTime(c.time), value: val }
            : { time: toChartTime(c.time) };
        })
      );

      const stochDSeries = chart.addSeries(
        LineSeries,
        {
          color: "#f59e0b",
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: true,
          title: "%D",
        },
        stochPaneIdx
      );
      stochDSeries.setData(
        candles.map((c) => {
          const val = stochDMap.get(c.time);
          return val !== undefined
            ? { time: toChartTime(c.time), value: val }
            : { time: toChartTime(c.time) };
        })
      );

      stochKSeries.createPriceLine({
        price: 80,
        color: "rgba(244, 63, 94, 0.38)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "80",
      });
      stochKSeries.createPriceLine({
        price: 20,
        color: "rgba(16, 185, 129, 0.38)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "20",
      });
    }

    const panes = chart.panes();
    if (panes.length === 4) {
      panes[0].setStretchFactor(0.52);
      panes[1].setStretchFactor(0.16);
      panes[2].setStretchFactor(0.16);
      panes[3].setStretchFactor(0.16);
    } else if (panes.length === 3) {
      panes[0].setStretchFactor(0.618);
      panes[1].setStretchFactor(0.191);
      panes[2].setStretchFactor(0.191);
    } else if (panes.length === 2) {
      panes[0].setStretchFactor(0.72);
      panes[1].setStretchFactor(0.28);
    }

    pane0HeightRef.current =
      panes.length === 4
        ? Math.round(totalHeight * 0.52)
        : panes.length === 3
          ? Math.round(totalHeight * 0.618)
          : panes.length === 2
            ? Math.round(totalHeight * 0.72)
            : totalHeight - 28;

    chart.timeScale().fitContent();

    let rafId = 0;
    const drawAllOverlays = () => {
      if (vpvrCanvas) {
        const ctx = vpvrCanvas.getContext("2d");
        if (ctx) {
          const dpr = window.devicePixelRatio || 1;
          const rightScaleWidth = chart.priceScale("right", 0).width() || 60;
          const pane0Height = pane0HeightRef.current;
          const canvasCssWidth = Math.max(
            0,
            container.clientWidth - rightScaleWidth
          );

          vpvrCanvas.style.width = `${canvasCssWidth}px`;
          vpvrCanvas.style.height = `${pane0Height}px`;
          vpvrCanvas.width = Math.round(canvasCssWidth * dpr);
          vpvrCanvas.height = Math.round(pane0Height * dpr);

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, canvasCssWidth, pane0Height);

          if (showVpvr && vpvr.bins.length > 0 && canvasCssWidth >= 140) {
            const maxBarWidth = Math.min(115, canvasCssWidth * 0.24);
            for (const bin of vpvr.bins) {
              const yTop = candleSeries.priceToCoordinate(bin.priceHigh);
              const yBot = candleSeries.priceToCoordinate(bin.priceLow);
              if (yTop === null || yBot === null) continue;

              const top = Math.min(yTop, yBot);
              const rawH = Math.abs(yBot - yTop);
              const barH = Math.max(2, rawH - 1.5);
              if (top + barH < 0 || top > pane0Height) continue;

              const totalW = Math.max(2, bin.normalizedWidth * maxBarWidth);
              const buyRatio =
                bin.totalLot > 0
                  ? bin.buyLot / Math.max(1, bin.totalLot)
                  : 0.5;
              const buyW = totalW * buyRatio;
              const sellW = totalW - buyW;

              const xRight = canvasCssWidth - 2;
              const alpha =
                bin.kind === "POC" ? 0.58 : bin.inValueArea ? 0.34 : 0.14;

              ctx.fillStyle = `rgba(244, 63, 94, ${alpha})`;
              ctx.fillRect(xRight - sellW, top, sellW, barH);

              ctx.fillStyle = `rgba(16, 185, 129, ${alpha})`;
              ctx.fillRect(xRight - totalW, top, buyW, barH);

              if (bin.kind === "POC") {
                ctx.strokeStyle = "rgba(245, 158, 11, 0.9)";
                ctx.lineWidth = 1;
                ctx.strokeRect(xRight - totalW, top, totalW, barH);
              }
            }
          }
        }
      }

      redrawRef.current();
    };

    const scheduleRedraw = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(drawAllOverlays);
    };

    scheduleRedraw();
    const timerInit = setTimeout(scheduleRedraw, 80);
    chart.timeScale().subscribeVisibleLogicalRangeChange(scheduleRedraw);
    chart.subscribeCrosshairMove(scheduleRedraw);

    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth });
        scheduleRedraw();
      }
    };

    window.addEventListener("resize", handleResize);
    return () => {
      clearTimeout(timerInit);
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      chartRef.current = null;
      candleSeriesRef.current = null;
      chart.remove();
    };
  }, [
    ticker,
    interval,
    lotDivisor,
    candles,
    indicators,
    elliottWave,
    divergences,
    fvg,
    harmonic,
    frequency,
    vpvr,
    marketPhase,
    tradingIdea,
    showTradePlan,
    showVpvr,
    showMA,
    showWave,
    showHarmonic,
    showFvg,
    showDivergence,
    showSR,
    showFreqPane,
    showRsiPane,
    showStochRsiPane,
  ]);

  // Konversi posisi klik/hover mouse ke koordinat pasar (time, price) + Magnet OHLC
  const resolveAnchorFromMouse = (
    e: React.MouseEvent<HTMLCanvasElement>
  ): ChartAnchorPoint | null => {
    const chart = chartRef.current;
    const series = candleSeriesRef.current;
    const canvas = drawingCanvasRef.current;
    if (!chart || !series || !canvas || candles.length === 0) return null;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const rawPrice = series.coordinateToPrice(y);
    if (rawPrice === null) return null;

    const logical = chart.timeScale().coordinateToLogical(x);
    const clampedIdx =
      logical !== null
        ? Math.max(0, Math.min(candles.length - 1, Math.round(logical)))
        : candles.length - 1;

    const targetCandle = candles[clampedIdx];
    let snappedPrice =
      currency === "USD" ? Number(rawPrice.toFixed(2)) : Math.round(rawPrice);

    if (magnetEnabled && activeTool !== "HORIZONTAL") {
      const yHigh = series.priceToCoordinate(targetCandle.high);
      const yLow = series.priceToCoordinate(targetCandle.low);
      if (yHigh !== null && yLow !== null) {
        const distHigh = Math.abs(y - yHigh);
        const distLow = Math.abs(y - yLow);
        if (Math.min(distHigh, distLow) <= 28) {
          snappedPrice =
            distHigh <= distLow ? targetCandle.high : targetCandle.low;
        }
      }
    }

    return {
      time: targetCandle.time,
      price: snappedPrice,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTool === "CURSOR") return;
    const anchor = resolveAnchorFromMouse(e);
    if (anchor) {
      setHoverAnchor(anchor);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTool === "CURSOR") return;
    const anchor = resolveAnchorFromMouse(e);
    if (!anchor) return;

    const required = TOOL_REQUIRED_POINTS[activeTool];
    const nextPts = [...draftPoints, anchor];

    if (nextPts.length >= required) {
      const completed: UserDrawing = {
        id: `DRW-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: activeTool,
        color: TOOL_DEFAULT_COLORS[activeTool],
        points: nextPts,
      };
      const updated = [...drawings, completed];
      setDrawings(updated);
      saveTickerDrawings(storageKey, updated);
      setDraftPoints([]);
      setHoverAnchor(null);
      setActiveTool("CURSOR");
    } else {
      setDraftPoints(nextPts);
    }
  };

  const handleUndo = () => {
    if (draftPoints.length > 0) {
      setDraftPoints((prev) => prev.slice(0, -1));
      return;
    }
    const updated = drawings.slice(0, -1);
    setDrawings(updated);
    saveTickerDrawings(storageKey, updated);
  };

  const handleClearAll = () => {
    setDraftPoints([]);
    setHoverAnchor(null);
    setDrawings([]);
    saveTickerDrawings(storageKey, []);
  };

  const lastCandle = candles.length > 0 ? candles[candles.length - 1] : null;
  const latestRsi =
    indicators.rsi14.length > 0
      ? indicators.rsi14[indicators.rsi14.length - 1].value
      : null;
  const latestStoch =
    indicators.stochRsi.length > 0
      ? indicators.stochRsi[indicators.stochRsi.length - 1]
      : null;
  const latestVolMa20 =
    indicators.volumeSma20.length > 0
      ? Math.round(
          indicators.volumeSma20[indicators.volumeSma20.length - 1].value /
            lotDivisor
        )
      : null;
  const latestVolQty = lastCandle
    ? Math.round(lastCandle.volume / lotDivisor)
    : null;
  const intervalMeta = CANDLE_INTERVAL_META[interval];

  return (
    <section className="ui-card p-[21px]">
      {/* Baris 0: Identitas Timeframe Candle Eksplisit + Pemilih Candle (1H/4H/1D/1W) & Rentang (3M/6M/1Y/2Y) */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] pb-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-num text-sm font-bold text-white">{ticker}</span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {intervalMeta.fullLabel}
          </span>
          {lastCandle && (
            <span className="font-num hidden text-[11px] text-slate-400 sm:inline">
              O{" "}
              <strong className="text-slate-200">
                {formatPlainPrice(lastCandle.open, currency)}
              </strong>{" "}
              H{" "}
              <strong className="text-emerald-400">
                {formatPlainPrice(lastCandle.high, currency)}
              </strong>{" "}
              L{" "}
              <strong className="text-rose-400">
                {formatPlainPrice(lastCandle.low, currency)}
              </strong>{" "}
              C{" "}
              <strong className="text-white">
                {formatPlainPrice(lastCandle.close, currency)}
              </strong>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Pemilih Interval Candle (1H / 4H / 1D / 1W) */}
          <div className="flex items-center gap-1 rounded-lg border border-white/[0.07] bg-[#070a12] p-0.5">
            <span className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Candle
            </span>
            {(["1H", "4H", "1D", "1W"] as CandleInterval[]).map((iv) => (
              <button
                key={iv}
                type="button"
                onClick={() => onChangeInterval?.(iv)}
                title={CANDLE_INTERVAL_META[iv].fullLabel}
                className={`font-num rounded-md px-2 py-1 text-xs font-semibold transition ${
                  interval === iv
                    ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/35"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {iv}
              </button>
            ))}
          </div>

          {/* Pemilih Rentang Historis (3M / 6M / 1Y / 2Y) */}
          <div className="flex items-center gap-1 rounded-lg border border-white/[0.07] bg-[#070a12] p-0.5">
            <span className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Rentang
            </span>
            {(["3M", "6M", "1Y", "2Y"] as TimeRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onChangeRange(r)}
                className={`font-num rounded-md px-2 py-1 text-xs font-semibold transition ${
                  range === r
                    ? "bg-white/[0.1] text-white"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Baris 1: Toggle Overlay Algoritmik (Indikator Penting Aktif Bawaan, Sisanya Opsional) */}
      <div className="mb-2 flex flex-wrap items-center gap-1">
        {[
          {
            label: "MA & VolMA",
            active: showMA,
            toggle: () => setShowMA((v) => !v),
            dot: "bg-amber-300",
          },
          {
            label: "Plan SL/TP",
            active: showTradePlan,
            toggle: () => setShowTradePlan((v) => !v),
            dot: "bg-emerald-400",
          },
          {
            label: "Pane RSI",
            active: showRsiPane,
            toggle: () => setShowRsiPane((v) => !v),
            dot: "bg-sky-400",
          },
          {
            label: "Pane StochRSI",
            active: showStochRsiPane,
            toggle: () => setShowStochRsiPane((v) => !v),
            dot: "bg-cyan-300",
          },
          {
            label: "Pane Freq",
            active: showFreqPane,
            toggle: () => setShowFreqPane((v) => !v),
            dot: "bg-amber-400",
          },
          {
            label: "VPVR",
            active: showVpvr,
            toggle: () => setShowVpvr((v) => !v),
            dot: "bg-amber-400",
          },
          {
            label: "Wave",
            active: showWave,
            toggle: () => setShowWave((v) => !v),
            dot: "bg-violet-400",
          },
          {
            label: "Harmonic",
            active: showHarmonic,
            toggle: () => setShowHarmonic((v) => !v),
            dot: "bg-amber-400",
          },
          {
            label: "FVG",
            active: showFvg,
            toggle: () => setShowFvg((v) => !v),
            dot: "bg-emerald-400",
          },
          {
            label: "Div",
            active: showDivergence,
            toggle: () => setShowDivergence((v) => !v),
            dot: "bg-emerald-400",
          },
          {
            label: "S/R",
            active: showSR,
            toggle: () => setShowSR((v) => !v),
            dot: "bg-slate-300",
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.toggle}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition ${
              item.active
                ? "border-white/[0.12] bg-white/[0.06] text-slate-100"
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                item.active ? item.dot : "bg-slate-700"
              }`}
            />
            {item.label}
          </button>
        ))}
      </div>

      {/* Baris 2: Interactive Manual Drawing Toolbar */}
      <DrawingToolbar
        activeTool={activeTool}
        magnetEnabled={magnetEnabled}
        drawingCount={drawings.length}
        draftPointCount={draftPoints.length}
        onSelectTool={(tool) => {
          setActiveTool(tool);
          setDraftPoints([]);
          setHoverAnchor(null);
        }}
        onToggleMagnet={() => setMagnetEnabled((v) => !v)}
        onUndo={handleUndo}
        onClearAll={handleClearAll}
      />

      {/* Wrapper Kanvas Multi-Pane + VPVR + Interactive Manual Drawing */}
      <div className="relative w-full overflow-hidden rounded-lg border border-white/[0.05]">
        <div ref={chartContainerRef} className="w-full" />

        {/* Layer VPVR (Pasif) */}
        <canvas
          ref={vpvrCanvasRef}
          className="pointer-events-none absolute left-0 top-0 z-10"
        />

        {/* Layer Gambar Manual (Interaktif saat alat gambar dipilih, tembus pandang saat mode Kursor) */}
        <canvas
          ref={drawingCanvasRef}
          onMouseMove={handleCanvasMouseMove}
          onClick={handleCanvasClick}
          className={`absolute left-0 top-0 z-20 ${
            activeTool === "CURSOR"
              ? "pointer-events-none"
              : "pointer-events-auto cursor-crosshair"
          }`}
        />
      </div>

      {/* Ringkasan Legend Tipis */}
      <div className="font-num mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          {showVpvr && (
            <span>
              VPVR POC{" "}
              <strong className="text-amber-300">
                {formatPlainPrice(vpvr.pocPrice, currency)}
              </strong>{" "}
              • VA 70%{" "}
              <strong className="text-slate-300">
                {formatPlainPrice(vpvr.valPrice, currency)}–
                {formatPlainPrice(vpvr.vahPrice, currency)}
              </strong>
            </span>
          )}
          {latestVolQty !== null && latestVolMa20 !== null && (
            <span>
              Vol{" "}
              <strong className="text-slate-200">
                {formatCompactVolumeUnit(latestVolQty, region)}
              </strong>{" "}
              vs MA20{" "}
              <strong className="text-amber-300">
                {formatCompactVolumeUnit(latestVolMa20, region)}
              </strong>
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {showFreqPane && (
            <span>
              Freq{" "}
              <strong className="text-amber-300">
                {frequency.latestSpikeRatio}x
              </strong>{" "}
              •{" "}
              <strong className="text-emerald-400">
                {frequency.latestAvgLotPerTx} {volumeUnitShort(region)}/Tx
              </strong>
            </span>
          )}
          {showRsiPane && latestRsi !== null && (
            <span>
              RSI(14){" "}
              <strong className="text-sky-300">{latestRsi.toFixed(1)}</strong>
            </span>
          )}
          {showStochRsiPane && latestStoch !== null && (
            <span>
              StochRSI{" "}
              <strong className="text-sky-300">{latestStoch.k.toFixed(1)}</strong>
              {" / "}
              <strong className="text-amber-300">
                {latestStoch.d.toFixed(1)}
              </strong>
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
