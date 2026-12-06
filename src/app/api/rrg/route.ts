import { NextResponse } from "next/server";
import type { InvestmentHorizon, MarketRegion } from "@/core/types/market";
import { analyzeRotationUseCase } from "@/infrastructure/container";

const VALID_HORIZONS: readonly InvestmentHorizon[] = [
  "SHORT_SWING",
  "MEDIUM_SWING",
  "LONG_TERM",
];

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawRegion = searchParams.get("region")?.toUpperCase();
    const region: MarketRegion = rawRegion === "US" ? "US" : "IDX";

    const rawHorizon = (searchParams.get("horizon") ?? "MEDIUM_SWING").toUpperCase() as InvestmentHorizon;
    const focusTicker = searchParams.get("focusTicker") ?? undefined;

    const horizon: InvestmentHorizon = VALID_HORIZONS.includes(rawHorizon)
      ? rawHorizon
      : "MEDIUM_SWING";

    const data = await analyzeRotationUseCase.execute({
      region,
      horizon,
      focusTicker,
    });

    return NextResponse.json(data);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memuat data Relative Rotation Graph.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
