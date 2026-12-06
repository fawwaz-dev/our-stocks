/**
 * Pure Domain Contracts untuk Interactive Chart Drawing Suite.
 * Seluruh titik disimpan dalam koordinat pasar (time, price) agar selalu melekat
 * presisi pada candlestick saat chart di-zoom maupun digeser.
 */

export type DrawingToolType =
  | "CURSOR"
  | "TRENDLINE"
  | "HORIZONTAL"
  | "FIBONACCI"
  | "RECTANGLE"
  | "XABCD"
  | "ELLIOTT_5";

export interface ChartAnchorPoint {
  readonly time: string;
  readonly price: number;
}

export interface UserDrawing {
  readonly id: string;
  readonly tool: Exclude<DrawingToolType, "CURSOR">;
  readonly color: string;
  readonly points: readonly ChartAnchorPoint[];
}

export const TOOL_REQUIRED_POINTS: Readonly<
  Record<Exclude<DrawingToolType, "CURSOR">, number>
> = {
  HORIZONTAL: 1,
  TRENDLINE: 2,
  FIBONACCI: 2,
  RECTANGLE: 2,
  XABCD: 5,
  ELLIOTT_5: 6,
};

export const TOOL_DEFAULT_COLORS: Readonly<
  Record<Exclude<DrawingToolType, "CURSOR">, string>
> = {
  HORIZONTAL: "#38bdf8",
  TRENDLINE: "#10b981",
  FIBONACCI: "#f59e0b",
  RECTANGLE: "#10b981",
  XABCD: "#f59e0b",
  ELLIOTT_5: "#a78bfa",
};
