import type { StockHistoricalSignalAttribution } from "@/core/types/backtest";
import type { BrokerFlowAnalysis } from "@/core/types/broker";
import type { FundamentalAnalysis } from "@/core/types/fundamental";
import type {
  ConfluenceBias,
  ConfluenceVerdict,
  DivergenceSignal,
  ElliottWaveAnalysis,
  FrequencyAnalysis,
  FvgAnalysis,
  HarmonicAnalysis,
  MarketPhaseAnalysis,
  StochRsiPoint,
} from "@/core/types/technical";

/**
 * Mesin Sintesis Konfluensi 4-Pilar (Executive Decision Summary):
 * Menggabungkan Market Phase + Struktur Teknikal + Bandar/Institutional Flow + Fundamental & Valuasi
 * menjadi 1 titik fokus utama (Focal Point) yang memandu perhatian pengguna.
 */
export function computeConfluenceVerdict(params: {
  readonly close: number;
  readonly marketPhase: MarketPhaseAnalysis;
  readonly elliottWave: ElliottWaveAnalysis;
  readonly divergences: readonly DivergenceSignal[];
  readonly stochRsi?: readonly StochRsiPoint[];
  readonly fvg?: FvgAnalysis;
  readonly harmonic?: HarmonicAnalysis;
  readonly frequency?: FrequencyAnalysis;
  readonly fundamentals?: FundamentalAnalysis;
  readonly signalAttribution?: StockHistoricalSignalAttribution;
  readonly brokerFlow: BrokerFlowAnalysis;
}): ConfluenceVerdict {
  const {
    close,
    marketPhase,
    elliottWave,
    divergences,
    stochRsi,
    fvg,
    harmonic,
    frequency,
    fundamentals,
    signalAttribution,
    brokerFlow,
  } = params;

  let score = 50;

  // 1. Kontribusi Market Phase (-16 s/d +16)
  let phaseTone: "POSITIVE" | "NEUTRAL" | "NEGATIVE" = "NEUTRAL";
  if (marketPhase.phase === "MARKUP") {
    score += 16;
    phaseTone = "POSITIVE";
  } else if (marketPhase.phase === "ACCUMULATION") {
    score += 10;
    phaseTone = "POSITIVE";
  } else if (marketPhase.phase === "DISTRIBUTION") {
    score -= 12;
    phaseTone = "NEGATIVE";
  } else {
    score -= 16;
    phaseTone = "NEGATIVE";
  }

  // 2. Kontribusi Bandarmologi / Aliran Broker (-20 s/d +20)
  const brokerImpact = Math.round((brokerFlow.bandarScore / 100) * 20);
  score += brokerImpact;
  const brokerTone: "POSITIVE" | "NEUTRAL" | "NEGATIVE" =
    brokerFlow.bandarScore >= 12
      ? "POSITIVE"
      : brokerFlow.bandarScore <= -12
        ? "NEGATIVE"
        : "NEUTRAL";

  // 3. Kontribusi Elliott Wave & Divergence (-12 s/d +12)
  const latestDiv = divergences[0] ?? null;
  let momentumTone: "POSITIVE" | "NEUTRAL" | "NEGATIVE" = "NEUTRAL";
  let momentumText = elliottWave.currentWave;

  if (latestDiv?.type.includes("BULLISH")) {
    score += 10;
    momentumTone = "POSITIVE";
    momentumText = `Bullish Div (${latestDiv.indicator.replace("_", "")})`;
  } else if (latestDiv?.type.includes("BEARISH")) {
    score -= 10;
    momentumTone = "NEGATIVE";
    momentumText = `Bearish Div (${latestDiv.indicator.replace("_", "")})`;
  } else if (elliottWave.trend === "BULLISH_IMPULSE") {
    score += 7;
    momentumTone = "POSITIVE";
  } else if (elliottWave.trend === "CORRECTION_ABC") {
    score -= 4;
  }

  // 4. Kontribusi SMC Fair Value Gap & Harmonic Pattern (-10 s/d +10)
  const primaryHarmonic = harmonic?.primaryPattern ?? null;
  let smcLabel: string | null = null;
  let smcTone: "POSITIVE" | "NEUTRAL" | "NEGATIVE" = "NEUTRAL";

  if (primaryHarmonic && primaryHarmonic.status === "COMPLETED") {
    if (primaryHarmonic.direction === "BULLISH") {
      score += 8;
      smcTone = "POSITIVE";
      smcLabel = `Bullish ${primaryHarmonic.name}`;
    } else {
      score -= 8;
      smcTone = "NEGATIVE";
      smcLabel = `Bearish ${primaryHarmonic.name}`;
    }
  } else if (fvg?.nearestBullish && Math.abs(fvg.nearestBullish.distancePercent) <= 3.5) {
    score += 5;
    smcTone = "POSITIVE";
    smcLabel = `Demand FVG (${fvg.nearestBullish.status})`;
  } else if (fvg?.nearestBearish && Math.abs(fvg.nearestBearish.distancePercent) <= 3.0) {
    score -= 5;
    smcTone = "NEGATIVE";
    smcLabel = `Supply FVG (${fvg.nearestBearish.status})`;
  }

  const convictionScore = Math.max(8, Math.min(96, score));

  let bias: ConfluenceBias;
  let label: string;
  if (convictionScore >= 72) {
    bias = "STRONG_BULLISH";
    label = "High-Conviction Bullish";
  } else if (convictionScore >= 57) {
    bias = "BULLISH_BIAS";
    label = "Constructive / Akumulasi";
  } else if (convictionScore >= 43) {
    bias = "NEUTRAL_WAIT";
    label = "Wait & See / Netral";
  } else {
    bias = "BEARISH_CAUTION";
    label = "Waspada Distribusi / Koreksi";
  }

  const topBuyer = brokerFlow.topBuyers[0]?.broker.code ?? "-";
  const topSeller = brokerFlow.topSellers[0]?.broker.code ?? "-";

  const headline =
    convictionScore >= 57
      ? `Struktur ${marketPhase.phase.toLowerCase()} didukung akumulasi broker ${topBuyer}${
          smcLabel ? `, ${smcLabel},` : ""
        } serta proyeksi ${elliottWave.currentWave}.`
      : convictionScore <= 42
        ? `Tekanan ${marketPhase.phase.toLowerCase()} disertai distribusi broker ${topSeller}; disiplin pada batas proteksi bawah.`
        : `Harga bergerak di rentang konsolidasi ${marketPhase.supportLevel.toLocaleString("id-ID")} – ${marketPhase.resistanceLevel.toLocaleString("id-ID")}, tunggu konfirmasi arah.`;

  const upsideTargets = elliottWave.fibonacciTargets
    .map((t) => t.price)
    .filter((p) => p > close * 1.01)
    .sort((a, b) => a - b);

  const primaryTarget =
    primaryHarmonic?.direction === "BULLISH" && primaryHarmonic.tp1 > close
      ? primaryHarmonic.tp1
      : upsideTargets[0] ?? marketPhase.resistanceLevel;

  const supportZone =
    fvg?.nearestBullish && fvg.nearestBullish.midpoint < close
      ? fvg.nearestBullish.midpoint
      : marketPhase.supportLevel;

  const invalidationStop =
    elliottWave.invalidationLevel !== null && elliottWave.invalidationLevel < close
      ? elliottWave.invalidationLevel
      : marketPhase.supportLevel;

  const pillars: {
    readonly name: string;
    readonly value: string;
    readonly tone: "POSITIVE" | "NEUTRAL" | "NEGATIVE";
  }[] = [
    {
      name: "Fase Pasar",
      value: marketPhase.phase,
      tone: phaseTone,
    },
    {
      name: "Gelombang / Momentum",
      value: momentumText,
      tone: momentumTone,
    },
    {
      name: "Aliran Bandar",
      value: `${brokerFlow.status.replace("_", " ")} (${
        brokerFlow.bandarScore > 0 ? `+${brokerFlow.bandarScore}` : brokerFlow.bandarScore
      })`,
      tone: brokerTone,
    },
  ];

  if (smcLabel) {
    pillars.push({
      name: "SMC / Harmonik",
      value: smcLabel,
      tone: smcTone,
    });
  }

  // 5. Kontribusi Fundamental, Valuasi & Piotroski F-Score (-8 s/d +10)
  if (fundamentals) {
    const fComp = fundamentals.factors.compositeScore;
    const mos = fundamentals.marginOfSafetyPct;
    const fScore = fundamentals.piotroski.totalScore;
    let fundTone: "POSITIVE" | "NEUTRAL" | "NEGATIVE" = "NEUTRAL";

    if (fComp >= 68 && fScore >= 6) {
      score = Math.min(96, score + (mos >= 10 ? 9 : 6));
      fundTone = "POSITIVE";
    } else if (fComp <= 42 || fScore <= 3) {
      score = Math.max(8, score - 7);
      fundTone = "NEGATIVE";
    }

    const mosShort = mos >= 0 ? `MoS +${mos}%` : `Prem ${Math.abs(mos)}%`;
    pillars.push({
      name: "Fundamental",
      value: `${mosShort} • F-${fScore}/9`,
      tone: fundTone,
    });
  }

  // 5B. Bukti Empiris Historis (Apabila sinyal yang terbukti menang di saham ini sedang aktif sekarang!)
  if (
    signalAttribution &&
    signalAttribution.activeProvenSignals.length > 0
  ) {
    const topActive = signalAttribution.activeProvenSignals[0];
    if (topActive.winRatePct >= 60 && topActive.sampleCount >= 3) {
      score = Math.min(96, score + 6);
      pillars.push({
        name: "Bukti Historis",
        value: `Proven WR ${topActive.winRatePct}% (${topActive.sampleCount}x)`,
        tone: "POSITIVE",
      });
    }
  }

  // 6. Kontribusi Siklus Cepat Stochastic RSI Chande & Kroll (14,14,3,3)
  if (stochRsi && stochRsi.length >= 2) {
    const currS = stochRsi[stochRsi.length - 1];
    const prevS = stochRsi[stochRsi.length - 2];
    if (currS.k > currS.d && Math.min(currS.k, prevS.k) <= 28) {
      score = Math.min(96, score + 5);
      pillars.push({
        name: "StochRSI",
        value: `StochRSI Bull (${Math.round(currS.k)}/${Math.round(currS.d)})`,
        tone: "POSITIVE",
      });
    } else if (currS.k < currS.d && Math.max(currS.k, prevS.k) >= 82) {
      score = Math.max(8, score - 5);
      pillars.push({
        name: "StochRSI",
        value: `StochRSI OB (${Math.round(currS.k)}/${Math.round(currS.d)})`,
        tone: "NEGATIVE",
      });
    }
  }

  // 7. Kontribusi Mikrostruktur Frekuensi & Lot/Tx
  if (frequency) {
    if (frequency.footprint === "BANDAR_SPLIT_SPIKE") {
      score = Math.min(96, score + 5);
      pillars.push({
        name: "Frequency",
        value: `Freq Spike ${frequency.latestSpikeRatio}x`,
        tone: "POSITIVE",
      });
    } else if (frequency.footprint === "INSTITUTIONAL_BLOCK") {
      score = Math.min(96, score + 4);
      pillars.push({
        name: "Frequency",
        value: `Big Lot (${frequency.latestAvgLotPerTx} Lot/Tx)`,
        tone: "POSITIVE",
      });
    } else if (frequency.footprint === "RETAIL_CHURN") {
      score = Math.max(8, score - 5);
      pillars.push({
        name: "Frequency",
        value: `Retail Churn (${frequency.latestAvgLotPerTx} Lot/Tx)`,
        tone: "NEGATIVE",
      });
    }
  }

  const finalScore = Math.max(8, Math.min(96, score));

  return {
    bias,
    label,
    convictionScore: finalScore,
    headline,
    primaryTarget,
    supportZone,
    invalidationStop,
    pillars,
  };
}
