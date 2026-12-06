import type { CurrencyCode, MarketRegion } from "@/core/types/market";

export function formatPrice(
  value: number,
  currency: CurrencyCode = "IDR"
): string {
  if (currency === "USD") {
    return `$${value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

export function formatPlainPrice(
  value: number,
  currency: CurrencyCode = "IDR"
): string {
  if (currency === "USD") {
    return value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return Math.round(value).toLocaleString("id-ID");
}

export function formatCompactMoney(
  value: number,
  currency: CurrencyCode = "IDR"
): string {
  const sign = value < 0 ? "-" : value > 0 ? "+" : "";
  const abs = Math.abs(value);

  if (currency === "USD") {
    if (abs >= 1_000_000_000) {
      return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
    }
    if (abs >= 1_000_000) {
      return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
    }
    if (abs >= 1_000) {
      return `${sign}$${(abs / 1_000).toFixed(1)}K`;
    }
    return `${sign}$${abs.toFixed(2)}`;
  }

  if (abs >= 1_000_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000_000).toFixed(2)} T`;
  }
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1)} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1)} Jt`;
  }
  return `${sign}Rp ${Math.round(abs).toLocaleString("id-ID")}`;
}

export function formatVolumeUnit(
  qty: number,
  region: MarketRegion = "IDX",
  signed = false
): string {
  const sign = signed && qty > 0 ? "+" : qty < 0 ? "-" : "";
  const abs = Math.abs(qty);
  const unit = region === "US" ? "Sh" : "Lot";

  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(2)}M ${unit}`;
  }
  if (region === "US" && abs >= 10_000) {
    return `${sign}${(abs / 1_000).toFixed(1)}K ${unit}`;
  }
  const locale = region === "US" ? "en-US" : "id-ID";
  return `${sign}${Math.round(abs).toLocaleString(locale)} ${unit}`;
}

export function formatCompactVolumeUnit(
  qty: number,
  region: MarketRegion = "IDX"
): string {
  const abs = Math.abs(qty);
  const sign = qty < 0 ? "-" : "";
  const unit = region === "US" ? "Sh" : "Lot";

  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(2)}B ${unit}`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(2)}M ${unit}`;
  }
  if (abs >= 10_000) {
    return `${sign}${(abs / 1_000).toFixed(1)}K ${unit}`;
  }
  const locale = region === "US" ? "en-US" : "id-ID";
  return `${sign}${Math.round(abs).toLocaleString(locale)} ${unit}`;
}

export function volumeUnitShort(region: MarketRegion = "IDX"): string {
  return region === "US" ? "Sh" : "Lot";
}

// Backward-compatible aliases
export const formatIdrPrice = (v: number) => formatPrice(v, "IDR");
export const formatCompactIdr = (v: number) => formatCompactMoney(v, "IDR");
export const formatSignedLot = (v: number) => formatVolumeUnit(v, "IDX", true);
