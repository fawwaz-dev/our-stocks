"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  ColorType,
  createChart,
  LineSeries,
  LineStyle,
  type Time,
} from "lightweight-charts";
import {
  CardSectionHeader,
  DataCell,
  ToneBadge,
  type SemanticTone,
} from "@/components/ui/primitives";
import type {
  BrokerCategory,
  BrokerFlowAnalysis,
  BrokerPeriod,
} from "@/core/types/broker";
import type { Candle, CurrencyCode, MarketRegion } from "@/core/types/market";
import {
  formatCompactMoney,
  formatPlainPrice,
  formatPrice,
  formatVolumeUnit,
  volumeUnitShort,
} from "@/lib/format";

interface BrokerFlowPanelProps {
  readonly ticker: string;
  readonly region?: MarketRegion;
  readonly currency?: CurrencyCode;
  readonly candles: readonly Candle[];
  readonly brokerFlow: BrokerFlowAnalysis;
  readonly onChangePeriod: (period: BrokerPeriod) => void;
}

interface HoverSnapshot {
  readonly date: string;
  readonly price: number;
  readonly items: readonly {
    readonly code: string;
    readonly color: string;
    readonly lot: number;
    readonly wac: number;
  }[];
}

const LINE_COLORS = [
  "#10b981",
  "#38bdf8",
  "#f59e0b",
  "#a78bfa",
  "#f43f5e",
  "#2dd4bf",
  "#fb923c",
  "#94a3b8",
];

const CHART_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace';

function categoryTag(cat: BrokerCategory, region: MarketRegion): string {
  switch (cat) {
    case "FOREIGN_INSTITUTION":
      return region === "US" ? "Global Prime" : "Asing";
    case "LOCAL_INSTITUTION":
      return region === "US" ? "US Desk / MM" : "Institusi";
    case "RETAIL":
      return "Ritel";
  }
}

function statusMeta(status: BrokerFlowAnalysis["status"]): {
  label: string;
  tone: SemanticTone;
} {
  switch (status) {
    case "BIG_ACCUMULATION":
      return { label: "Big Accumulation", tone: "bull" };
    case "ACCUMULATION":
      return { label: "Accumulation", tone: "bull" };
    case "NEUTRAL":
      return { label: "Neutral Flow", tone: "neutral" };
    case "DISTRIBUTION":
      return { label: "Distribution", tone: "warn" };
    case "BIG_DISTRIBUTION":
      return { label: "Big Distribution", tone: "bear" };
  }
}

export function BrokerFlowPanel({
  ticker,
  region = "IDX",
  currency = "IDR",
  candles,
  brokerFlow,
  onChangePeriod,
}: BrokerFlowPanelProps) {
  const invContainerRef = useRef<HTMLDivElement | null>(null);
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [showPriceOverlay, setShowPriceOverlay] = useState(true);
  const [showLeadWac, setShowLeadWac] = useState(true);
  const [hoverSnap, setHoverSnap] = useState<HoverSnapshot | null>(null);

  const isUs = region === "US";
  const unit = volumeUnitShort(region);

  useEffect(() => {
    const defaults = brokerFlow.inventoryCurves
      .slice(0, 3)
      .map((c) => c.broker.code);
    setSelectedCodes(defaults);
    setHoverSnap(null);
  }, [brokerFlow.inventoryCurves]);

  const periodCandles = useMemo(
    () =>
      candles.filter(
        (c) => c.time >= brokerFlow.startDate && c.time <= brokerFlow.endDate
      ),
    [candles, brokerFlow.startDate, brokerFlow.endDate]
  );

  const defaultSnapshot = useMemo<HoverSnapshot | null>(() => {
    if (periodCandles.length === 0) return null;
    const lastC = periodCandles[periodCandles.length - 1];
    const items = brokerFlow.inventoryCurves
      .map((curve, idx) => ({ curve, color: LINE_COLORS[idx % LINE_COLORS.length] }))
      .filter((x) => selectedCodes.includes(x.curve.broker.code))
      .slice(0, 3)
      .map(({ curve, color }) => {
        const lastPt = curve.points[curve.points.length - 1];
        return {
          code: curve.broker.code,
          color,
          lot: lastPt?.cumulativeNetLot ?? curve.currentHoldingLot,
          wac: lastPt?.runningAvgCost ?? curve.estimatedAvgPrice,
        };
      });

    return {
      date: lastC.time,
      price: lastC.close,
      items,
    };
  }, [periodCandles, brokerFlow.inventoryCurves, selectedCodes]);

  useEffect(() => {
    const el = invContainerRef.current;
    if (!el || brokerFlow.inventoryCurves.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: 285,
      layout: {
        background: { type: ColorType.Solid, color: "#070a12" },
        textColor: "#64748b",
        fontFamily: CHART_FONT,
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.03)" },
        horzLines: { color: "rgba(255, 255, 255, 0.03)" },
      },
      leftPriceScale: {
        visible: showPriceOverlay,
        borderColor: "rgba(255, 255, 255, 0.07)",
      },
      rightPriceScale: {
        visible: true,
        borderColor: "rgba(255, 255, 255, 0.07)",
      },
      timeScale: {
        borderColor: "rgba(255, 255, 255, 0.07)",
      },
    });

    if (showPriceOverlay && periodCandles.length > 0) {
      const priceSeries = chart.addSeries(AreaSeries, {
        priceScaleId: "left",
        lineColor: "rgba(248, 250, 252, 0.78)",
        topColor: "rgba(248, 250, 252, 0.10)",
        bottomColor: "rgba(248, 250, 252, 0.0)",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        title: "Price",
      });
      priceSeries.setData(
        periodCandles.map((c) => ({
          time: c.time as Time,
          value: c.close,
        }))
      );

      const primarySelectedIdx = brokerFlow.inventoryCurves.findIndex((c) =>
        selectedCodes.includes(c.broker.code)
      );
      if (showLeadWac && primarySelectedIdx >= 0) {
        const leadCurve = brokerFlow.inventoryCurves[primarySelectedIdx];
        const leadColor = LINE_COLORS[primarySelectedIdx % LINE_COLORS.length];
        const wacSeries = chart.addSeries(LineSeries, {
          priceScaleId: "left",
          color: leadColor,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: true,
          title: `WAC ${leadCurve.broker.code}`,
        });
        wacSeries.setData(
          leadCurve.points.map((pt) => ({
            time: pt.time as Time,
            value: pt.runningAvgCost,
          }))
        );
      }
    }

    brokerFlow.inventoryCurves.forEach((curve, idx) => {
      if (!selectedCodes.includes(curve.broker.code)) return;
      const color = LINE_COLORS[idx % LINE_COLORS.length];
      const series = chart.addSeries(LineSeries, {
        priceScaleId: "right",
        color,
        lineWidth: idx === 0 ? 3 : 2,
        title: `${curve.broker.code} (${unit})`,
        priceLineVisible: false,
      });
      series.setData(
        curve.points.map((p) => ({
          time: p.time as Time,
          value: p.cumulativeNetLot,
        }))
      );
    });

    const priceByDate = new Map(periodCandles.map((c) => [c.time, c.close]));
    const pointMaps = brokerFlow.inventoryCurves.map((curve, idx) => ({
      code: curve.broker.code,
      color: LINE_COLORS[idx % LINE_COLORS.length],
      map: new Map(curve.points.map((p) => [p.time, p])),
    }));

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoverSnap(null);
        return;
      }
      const dateStr = String(param.time);
      const price = priceByDate.get(dateStr);
      if (price === undefined) return;

      const items = pointMaps
        .filter((pm) => selectedCodes.includes(pm.code))
        .slice(0, 3)
        .map((pm) => {
          const pt = pm.map.get(dateStr);
          return {
            code: pm.code,
            color: pm.color,
            lot: pt?.cumulativeNetLot ?? 0,
            wac: pt?.runningAvgCost ?? price,
          };
        });

      setHoverSnap({ date: dateStr, price, items });
    });

    chart.timeScale().fitContent();

    const onResize = () => {
      if (invContainerRef.current) {
        chart.applyOptions({ width: invContainerRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.remove();
    };
  }, [
    brokerFlow.inventoryCurves,
    periodCandles,
    selectedCodes,
    showPriceOverlay,
    showLeadWac,
    unit,
  ]);

  const toggleBroker = (code: string) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const sMeta = statusMeta(brokerFlow.status);
  const periods: BrokerPeriod[] = ["1W", "1M", "3M", "6M"];
  const gaugeMarkerPct = Math.max(
    3,
    Math.min(97, Math.round(((brokerFlow.bandarScore + 100) / 200) * 100))
  );

  const maxAbsVolume = Math.max(
    1,
    brokerFlow.topBuyers[0]?.netValue ?? 0,
    Math.abs(brokerFlow.topSellers[0]?.netValue ?? 0)
  );

  const activeSnap = hoverSnap ?? defaultSnapshot;

  return (
    <section className="space-y-[21px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-label">
            {isUs
              ? "US Institutional Prime & Desk Flow Model"
              : "IDX Broker Summary & Bandarmologi"}
          </div>
          <h2 className="mt-0.5 text-[18px] font-bold tracking-tight text-white">
            {isUs
              ? `Inventori Meja Institusi & Konsentrasi Aliran (${ticker})`
              : `Inventori Barang & Konsentrasi Broker (${ticker})`}
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-num text-xs text-slate-500">
            {brokerFlow.startDate} → {brokerFlow.endDate}
          </span>
          <div className="flex items-center gap-0.5 rounded-lg border border-white/[0.07] bg-[#0c111d] p-0.5">
            {periods.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onChangePeriod(p)}
                className={`font-num rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  brokerFlow.period === p
                    ? "bg-white/[0.1] text-white"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid-golden items-stretch">
        <div className="ui-card p-[21px]">
          <CardSectionHeader
            label={`Price (${currency}) vs Cumulative Inventory (${unit})`}
            title="Harga Saham (Kiri) vs Kepemilikan Kumulatif (Kanan)"
            right={
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowPriceOverlay((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                    showPriceOverlay
                      ? "border-white/[0.14] bg-white/[0.06] text-slate-100"
                      : "border-transparent text-slate-500 hover:text-slate-300"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                  Harga
                </button>
                <button
                  type="button"
                  onClick={() => setShowLeadWac((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                    showLeadWac && showPriceOverlay
                      ? "border-white/[0.14] bg-white/[0.06] text-slate-100"
                      : "border-transparent text-slate-500 hover:text-slate-300"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Garis WAC
                </button>
              </div>
            }
          />

          <div className="my-[13px] grid grid-cols-2 gap-2 sm:grid-cols-4">
            {brokerFlow.inventoryCurves.map((curve, idx) => {
              const active = selectedCodes.includes(curve.broker.code);
              const color = LINE_COLORS[idx % LINE_COLORS.length];
              const isNetHolder = curve.currentHoldingLot >= 0;

              return (
                <button
                  key={curve.broker.code}
                  type="button"
                  onClick={() => toggleBroker(curve.broker.code)}
                  className={`rounded-lg border p-2.5 text-left transition ${
                    active
                      ? "border-white/[0.14] bg-white/[0.04]"
                      : "border-white/[0.04] bg-transparent opacity-45 hover:opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      <span className="font-num text-xs font-extrabold text-white">
                        {curve.broker.code}
                      </span>
                    </div>
                    <span className="text-[10px] font-medium text-slate-500">
                      {categoryTag(curve.broker.category, region)}
                    </span>
                  </div>

                  <div
                    className={`font-num mt-1.5 text-xs font-bold ${
                      isNetHolder ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {formatVolumeUnit(curve.currentHoldingLot, region, true)}
                  </div>

                  <div className="font-num mt-0.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>WAC {formatPlainPrice(curve.estimatedAvgPrice, currency)}</span>
                    {isNetHolder && (
                      <span
                        className={
                          curve.floatingPnLPercent >= 0
                            ? "font-semibold text-emerald-400"
                            : "font-semibold text-rose-400"
                        }
                      >
                        {curve.floatingPnLPercent > 0 ? "+" : ""}
                        {curve.floatingPnLPercent}%
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {activeSnap && (
            <div className="ui-inset mb-2 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11.5px]">
              <div className="font-num flex items-center gap-3">
                <span className="text-slate-400">{activeSnap.date}</span>
                <span className="font-bold text-white">
                  Harga: {formatPrice(activeSnap.price, currency)}
                </span>
              </div>
              <div className="font-num flex flex-wrap items-center gap-3">
                {activeSnap.items.map((item) => (
                  <span key={item.code} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <strong className="text-slate-200">{item.code}</strong>
                    <span
                      className={
                        item.lot >= 0 ? "text-emerald-400" : "text-rose-400"
                      }
                    >
                      {formatVolumeUnit(item.lot, region, true)}
                    </span>
                    <span className="text-slate-500">
                      (@{formatPlainPrice(item.wac, currency)})
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div
            ref={invContainerRef}
            className="w-full overflow-hidden rounded-lg border border-white/[0.05]"
          />
        </div>

        <div className="ui-card flex flex-col justify-between p-[21px]">
          <div>
            <CardSectionHeader
              label="Concentration & Order Imbalance"
              right={<ToneBadge tone={sMeta.tone}>{sMeta.label}</ToneBadge>}
            />

            <div className="mt-3 flex items-baseline gap-2.5">
              <span
                className={`text-hero-num ${
                  brokerFlow.bandarScore >= 12
                    ? "text-emerald-400"
                    : brokerFlow.bandarScore <= -12
                      ? "text-rose-400"
                      : "text-slate-100"
                }`}
              >
                {brokerFlow.bandarScore > 0
                  ? `+${brokerFlow.bandarScore}`
                  : brokerFlow.bandarScore}
              </span>
              <span className="text-xs text-slate-500">
                Indeks Asimetri HHI (-100 s/d +100)
              </span>
            </div>

            <div className="mt-4">
              <div className="relative h-2 w-full rounded-full bg-gradient-to-r from-rose-500/40 via-white/[0.08] to-emerald-500/45">
                <span
                  className="absolute -top-0.5 h-3 w-1.5 -translate-x-1/2 rounded-full bg-white"
                  style={{ left: `${gaugeMarkerPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                <span>Distribusi (-100)</span>
                <span>0</span>
                <span>Akumulasi (+100)</span>
              </div>
            </div>
          </div>

          <div className="mt-[21px] space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <DataCell
                label="Top 1 Net"
                value={`${brokerFlow.top1ConcentrationPercent > 0 ? "+" : ""}${brokerFlow.top1ConcentrationPercent}%`}
                tone={brokerFlow.top1ConcentrationPercent >= 0 ? "bull" : "bear"}
                align="center"
              />
              <DataCell
                label="Top 3 Net"
                value={`${brokerFlow.top3ConcentrationPercent > 0 ? "+" : ""}${brokerFlow.top3ConcentrationPercent}%`}
                tone={brokerFlow.top3ConcentrationPercent >= 0 ? "bull" : "bear"}
                align="center"
              />
              <DataCell
                label="Top 5 Net"
                value={`${brokerFlow.top5ConcentrationPercent > 0 ? "+" : ""}${brokerFlow.top5ConcentrationPercent}%`}
                tone={brokerFlow.top5ConcentrationPercent >= 0 ? "bull" : "bear"}
                align="center"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <DataCell
                label={isUs ? "Net Global Prime" : "Net Institusi Asing"}
                value={formatCompactMoney(brokerFlow.foreignNetValue, currency)}
                tone={brokerFlow.foreignNetValue >= 0 ? "bull" : "bear"}
              />
              <DataCell
                label="Net Partisipasi Ritel"
                value={formatCompactMoney(brokerFlow.retailNetValue, currency)}
                tone="default"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-[21px] lg:grid-cols-2">
        <div className="ui-card p-[21px]">
          <CardSectionHeader
            label="Net Buyers"
            title="Akumulator Terbesar"
            right={<ToneBadge tone="bull" mono>{brokerFlow.period}</ToneBadge>}
          />

          <div className="mt-[13px] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-label">
                  <th className="pb-2">{isUs ? "Desk" : "Broker"}</th>
                  <th className="pb-2">Segmen</th>
                  <th className="pb-2 text-right">Net {unit}</th>
                  <th className="pb-2 text-right">Net Value</th>
                  <th className="pb-2 text-right">Buy VWAP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {brokerFlow.topBuyers.map((row) => {
                  const widthPct = Math.min(
                    100,
                    Math.max(3, Math.round((row.netValue / maxAbsVolume) * 100))
                  );
                  return (
                    <tr
                      key={row.broker.code}
                      style={{
                        backgroundImage: `linear-gradient(to right, rgba(16, 185, 129, 0.1) ${widthPct}%, transparent ${widthPct}%)`,
                      }}
                    >
                      <td className="py-2 pl-2">
                        <span className="font-num font-bold text-white">
                          {row.broker.code}
                        </span>
                        <span className="ml-2 hidden text-slate-500 sm:inline">
                          {row.broker.name.split(" ")[0]}
                        </span>
                      </td>
                      <td className="py-2 text-slate-400">
                        {categoryTag(row.broker.category, region)}
                      </td>
                      <td className="font-num py-2 text-right font-semibold text-emerald-400">
                        {formatVolumeUnit(row.netLot, region, true)}
                      </td>
                      <td className="font-num py-2 text-right text-slate-200">
                        {formatCompactMoney(row.netValue, currency)}
                      </td>
                      <td className="font-num py-2 pr-2 text-right font-bold text-slate-100">
                        {formatPlainPrice(row.avgBuyPrice, currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="ui-card p-[21px]">
          <CardSectionHeader
            label="Net Sellers"
            title="Distributor Terbesar"
            right={<ToneBadge tone="bear" mono>{brokerFlow.period}</ToneBadge>}
          />

          <div className="mt-[13px] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-label">
                  <th className="pb-2">{isUs ? "Desk" : "Broker"}</th>
                  <th className="pb-2">Segmen</th>
                  <th className="pb-2 text-right">Net {unit}</th>
                  <th className="pb-2 text-right">Net Value</th>
                  <th className="pb-2 text-right">Sell VWAP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {brokerFlow.topSellers.map((row) => {
                  const widthPct = Math.min(
                    100,
                    Math.max(
                      3,
                      Math.round((Math.abs(row.netValue) / maxAbsVolume) * 100)
                    )
                  );
                  return (
                    <tr
                      key={row.broker.code}
                      style={{
                        backgroundImage: `linear-gradient(to left, rgba(244, 63, 94, 0.1) ${widthPct}%, transparent ${widthPct}%)`,
                      }}
                    >
                      <td className="py-2 pl-2">
                        <span className="font-num font-bold text-white">
                          {row.broker.code}
                        </span>
                        <span className="ml-2 hidden text-slate-500 sm:inline">
                          {row.broker.name.split(" ")[0]}
                        </span>
                      </td>
                      <td className="py-2 text-slate-400">
                        {categoryTag(row.broker.category, region)}
                      </td>
                      <td className="font-num py-2 text-right font-semibold text-rose-400">
                        {formatVolumeUnit(row.netLot, region, true)}
                      </td>
                      <td className="font-num py-2 text-right text-slate-200">
                        {formatCompactMoney(row.netValue, currency)}
                      </td>
                      <td className="font-num py-2 pr-2 text-right font-bold text-slate-100">
                        {formatPlainPrice(row.avgSellPrice, currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
