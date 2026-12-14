"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Compass,
  Crosshair,
  Globe2,
  Home,
  Layers,
  LineChart,
  Radar,
  Search,
} from "lucide-react";
import { useAppContext } from "@/components/providers/AppContext";
import type { InvestmentHorizon, MarketRegion } from "@/core/types/market";
import { IDX_SCREENER_UNIVERSE } from "@/infrastructure/market/idx-directory";
import { US_SCREENER_UNIVERSE } from "@/infrastructure/market/us-directory";

const HORIZON_OPTIONS: readonly {
  readonly id: InvestmentHorizon;
  readonly shortLabel: string;
  readonly tooltip: string;
}[] = [
  { id: "SHORT_SWING", shortLabel: "1–3W", tooltip: "Tactical Swing (1–3 Minggu)" },
  { id: "MEDIUM_SWING", shortLabel: "1–3M", tooltip: "Medium Swing (1–3 Bulan)" },
  { id: "LONG_TERM", shortLabel: "6–12M+", tooltip: "Position / Long-Term (6–12+ Bulan)" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    region,
    setRegion,
    horizon,
    setHorizon,
    activeTicker,
    defaultTickerForRegion,
  } = useAppContext();
  const [query, setQuery] = useState("");

  const suggestions = useMemo(() => {
    const q = query.trim().toUpperCase();
    if (q.length < 1) return [];
    const primary = region === "US" ? US_SCREENER_UNIVERSE : IDX_SCREENER_UNIVERSE;
    const secondary = region === "US" ? IDX_SCREENER_UNIVERSE : US_SCREENER_UNIVERSE;
    const all = [...primary, ...secondary];
    return all
      .filter(
        (s) =>
          s.ticker.includes(q) || s.name.toUpperCase().includes(q)
      )
      .slice(0, 7);
  }, [query, region]);

  const navItems = [
    {
      label: "Beranda",
      href: "/",
      active: pathname === "/",
      icon: Home,
    },
    {
      label: "Trading Ideas",
      href: "/ideas",
      active: pathname.startsWith("/ideas"),
      icon: Crosshair,
    },
    {
      label: "Analisa Saham",
      href: `/stocks/${activeTicker}?region=${region}`,
      active: pathname.startsWith("/stocks"),
      icon: LineChart,
    },
    {
      label: "Rotasi Sektor",
      href: "/rotation",
      active: pathname.startsWith("/rotation"),
      icon: Compass,
    },
    {
      label: "Screener",
      href: "/screener",
      active: pathname.startsWith("/screener"),
      icon: Radar,
    },
  ];

  const handleSwitchRegion = (nextRegion: MarketRegion) => {
    if (nextRegion === region) return;
    setRegion(nextRegion);
    // Jika pengguna sedang berada di halaman detail saham, langsung arahkan ke saham unggulan negara tersebut
    if (pathname.startsWith("/stocks")) {
      const targetTicker = defaultTickerForRegion(nextRegion);
      router.push(`/stocks/${targetTicker}?region=${nextRegion}`);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9.]/g, "");
    if (cleaned.length >= 1) {
      setQuery("");
      router.push(`/stocks/${cleaned}?region=${region}`);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#070a12]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
        {/* Kiri: Brand Rebranding + Pemilih Pasar (IDX vs US) + Menu Halaman */}
        <div className="flex items-center gap-4 lg:gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 py-3 text-white transition hover:opacity-90"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/12 text-emerald-400">
              <Layers className="h-4 w-4" />
            </div>
            <div className="leading-none">
              <div className="text-[15px] font-extrabold tracking-tight text-white">
                OurStocks
              </div>
              <div className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-widest text-slate-500">
                Quant Terminal
              </div>
            </div>
          </Link>

          {/* Pemilih Bursa / Negara (IDX Indonesia vs US Wall Street) */}
          <div
            className="flex items-center gap-0.5 rounded-lg border border-white/[0.09] bg-[#0c111d] p-0.5"
            role="group"
            aria-label="Pilih Pasar Saham"
          >
            <button
              type="button"
              onClick={() => handleSwitchRegion("IDX")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition ${
                region === "IDX"
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <span className="font-num text-[10px]">ID</span>
              <span>IDX</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchRegion("US")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition ${
                region === "US"
                  ? "bg-sky-400 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Globe2 className="h-3 w-3" />
              <span>US Market</span>
            </button>
          </div>

          <nav aria-label="Menu Utama" className="hidden items-center gap-0.5 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-3.5 text-xs font-semibold transition ${
                    item.active
                      ? "text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      item.active ? "text-emerald-400" : "text-slate-500"
                    }`}
                  />
                  <span>{item.label}</span>
                  {item.active && (
                    <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-emerald-400" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Kanan: Search Lintas Pasar + Horizon Proyeksi */}
        <div className="flex flex-wrap items-center gap-2 py-2">
          <form onSubmit={handleSearch} className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value.toUpperCase())}
              placeholder={
                region === "US"
                  ? "Ticker US / IDX (NVDA, AAPL)..."
                  : "Ticker IDX / US (BBCA, NVDA)..."
              }
              aria-label="Cari kode saham"
              className="font-num w-48 rounded-lg border border-white/[0.08] bg-[#0c111d] py-1.5 pl-8 pr-12 text-xs font-semibold text-white placeholder:font-sans placeholder:font-normal placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none sm:w-56"
            />
            <button
              type="submit"
              className="absolute right-1 rounded-md bg-white/[0.08] px-2 py-0.5 text-[11px] font-semibold text-slate-200 transition hover:bg-emerald-500 hover:text-slate-950"
            >
              Cari
            </button>

            {suggestions.length > 0 && (
              <div className="absolute left-0 top-full z-50 mt-1.5 w-72 overflow-hidden rounded-xl border border-white/[0.1] bg-[#0c111d] shadow-2xl">
                {suggestions.map((item) => (
                  <button
                    key={`${item.region}-${item.ticker}`}
                    type="button"
                    onClick={() => {
                      setQuery("");
                      router.push(`/stocks/${item.ticker}?region=${item.region}`);
                    }}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs transition hover:bg-white/[0.06]"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-num font-bold text-white">
                          {item.ticker}
                        </span>
                        <span className="rounded bg-white/[0.06] px-1 py-0.2 text-[9px] font-bold text-slate-400">
                          {item.region}
                        </span>
                        {item.isSyariah && (
                          <span className="rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold text-emerald-400">
                            {item.region === "US" ? "HALAL" : "SYARIAH"}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {item.name}
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {item.sector}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </form>

          <div
            className="flex items-center gap-0.5 rounded-lg border border-white/[0.07] bg-[#0c111d] p-0.5"
            role="group"
            aria-label="Horizon Proyeksi"
          >
            {HORIZON_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                title={opt.tooltip}
                onClick={() => setHorizon(opt.id)}
                className={`font-num rounded-md px-2 py-1 text-xs font-semibold transition ${
                  horizon === opt.id
                    ? "bg-white/[0.11] text-white"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {opt.shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bar Navigasi Mobile */}
      <nav
        aria-label="Menu Mobile"
        className="flex items-center justify-around border-t border-white/[0.05] px-2 py-1.5 md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
                item.active
                  ? "bg-white/[0.08] text-emerald-400"
                  : "text-slate-400"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
