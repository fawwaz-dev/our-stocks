import type { UserDrawing } from "./drawing.types";

const STORAGE_PREFIX = "ourstocks:drawings:v1:";

export function loadTickerDrawings(ticker: string): UserDrawing[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      `${STORAGE_PREFIX}${ticker.toUpperCase()}`
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as UserDrawing[]) : [];
  } catch {
    return [];
  }
}

export function saveTickerDrawings(
  ticker: string,
  drawings: readonly UserDrawing[]
): void {
  if (typeof window === "undefined") return;
  try {
    const key = `${STORAGE_PREFIX}${ticker.toUpperCase()}`;
    if (drawings.length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(drawings));
    }
  } catch {
    // Abaikan jika storage penuh / private mode ketat
  }
}
