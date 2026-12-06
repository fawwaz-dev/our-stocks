import { NextResponse } from "next/server";
import type { BrokerPeriod } from "@/core/types/broker";
import type {
  CandleInterval,
  InvestmentHorizon,
  MarketRegion,
  TimeRange,
} from "@/core/types/market";
import { analyzeStockUseCase } from "@/infrastructure/container";

const VALID_HORIZONS: readonly InvestmentHorizon[] = [
  "SHORT_SWING",
  "MEDIUM_SWING",
  "LONG_TERM",
];
const VALID_RANGES: readonly TimeRange[] = ["3M", "6M", "1Y", "2Y"];
const VALID_INTERVALS: readonly CandleInterval[] = ["1H", "4H", "1D", "1W"];
const VALID_PERIODS: readonly BrokerPeriod[] = ["1W", "1M", "3M", "6M"];

export async function GET(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  try {
    const { ticker } = await context.params;
    const cleanTicker = ticker.trim().toUpperCase().replace(/[^A-Z0-9.^]/g, "");
    if (!cleanTicker || cleanTicker.length < 1) {
      return NextResponse.json(
        { error: "Kode saham tidak valid." },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const rawRegion = searchParams.get("region")?.toUpperCase();
    const region: MarketRegion | undefined =
      rawRegion === "US" || rawRegion === "IDX" ? rawRegion : undefined;

    const rawHorizon = (searchParams.get("horizon") ?? "MEDIUM_SWING").toUpperCase() as InvestmentHorizon;
    const rawRange = searchParams.get("range")?.toUpperCase() as TimeRange | undefined;
    const rawInterval = searchParams.get("interval")?.toUpperCase() as CandleInterval | undefined;
    const rawPeriod = searchParams.get("brokerPeriod")?.toUpperCase() as BrokerPeriod | undefined;

    const horizon: InvestmentHorizon = VALID_HORIZONS.includes(rawHorizon)
      ? rawHorizon
      : "MEDIUM_SWING";
    const range: TimeRange | undefined =
      rawRange && VALID_RANGES.includes(rawRange) ? rawRange : undefined;
    const interval: CandleInterval | undefined =
      rawInterval && VALID_INTERVALS.includes(rawInterval) ? rawInterval : undefined;
    const brokerPeriod: BrokerPeriod | undefined =
      rawPeriod && VALID_PERIODS.includes(rawPeriod) ? rawPeriod : undefined;

    const result = await analyzeStockUseCase.execute({
      ticker: cleanTicker,
      region,
      horizon,
      range,
      interval,
      brokerPeriod,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menganalisis saham.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
