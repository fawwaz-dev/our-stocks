# OurStocks — Multi-Market Quant Terminal (IDX & US)

Platform analisa kuantitatif ekuitas, struktur teknikal institusional, *Relative Rotation Graph (RRG)*, dan aliran dana broker / institusi untuk pasar **Indonesia (`IDX` / BEI — IDR)** dan **Amerika Serikat (`NYSE` & `NASDAQ` — USD)**. Dibangun menggunakan **Next.js 15 (App Router + 100% TypeScript)** dengan arsitektur **Low Coupling, High Cohesion** (*Hexagonal / Ports & Adapters*).

## Fitur Utama

1. **Dukungan Multi-Pasar (`ID IDX` & `US Market`) + Horizon Investasi Global**:
   - Sakelar pasar instan di Navbar: **Indonesia (`IDX`, satuan Lot = 100 lembar, IDR, acuan `IHSG`)** & **Amerika Serikat (`NYSE`/`NASDAQ`, satuan Shares = 1 lembar, presisi 2 desimal USD, acuan `S&P 500`)**.
   - Filter **Horizon Investasi Global (`1–3W` | `1–3M` | `6–12M+`)** yang menyelaraskan rentang data dan bobot konfluensi seluruh indikator.
2. **Arsitektur Multi-Halaman Terfokus**:
   - **Beranda (`/`)**: Ringkasan kondisi pasar (*Market Regime*), kesimpulan eksekutif, *Market Breadth*, kinerja indeks acuan, pemenang rotasi sektoral, dan umpan berita pasar terkini.
   - **Analisis Saham (`/stocks/[ticker]`)**: Grafik multi-panel terpadu (`Price + EMA + VPVR + FVG + Harmonic + Elliott Wave` + `Frequency Z-Score` + `RSI-14` dalam satu kanvas tersinkronisasi), **Interactive Drawing Toolbar** (Trendline, Horizontal S/R, Fibonacci Golden Pocket, Rectangle Zone, 5-Point XABCD, 6-Point Elliott Wave dengan *Magnet OHLC* & penyimpanan `localStorage`), Panel Teknikal, dan Panel Aliran Broker/Institusi.
   - **Rotasi RRG (`/rotation`)**: Diagram 4 kuadran *Julius de Kempenaer* (`Leading`, `Weakening`, `Lagging`, `Improving`) untuk Sektor maupun Saham, difilter per Indeks (`LQ45`, `IDX30`, `ISSI`, `JII`, `SP500`, `NDX100`, `DOW30`, `SPSH`), Sektor, & Syariah/Shariah, lengkap dengan **Kesimpulan Narasi RRG**.
   - **Screener (`/screener`)**: Pemindaian konfluensi kuantitatif lintas saham IDX & US dengan filter Indeks, Sektor, dan Syariah.
3. **Analisa Aliran Broker & Desk Institusi**:
   - **Exact VWAP**, skor konsentrasi **Herfindahl-Hirschman Index ($HHI$)**, dan **Dual-Axis Inventory Curve** yang menumpuk kepemilikan kumulatif (*Net Lot / Shares*) bersama **Harga Saham** dan garis **Harga Modal Rata-Rata (`WAC`)**.
4. **Mesin Kuantitatif Standar Institusional**:
   - Wilder's RMA RSI(14) & ATR(14), Appel MACD(12,26,9), Momentum Divergence, Elliott Wave (3 Aturan Kardinal Frost & Prechter), Stan Weinstein Stage 1–4 & Wyckoff Phase, Fair Value Gap (FVG + CE 50%), Scott Carney Harmonic Patterns, Causal Frequency Z-Score, dan Steidlmayer 70% VPVR (`POC`, `VAH`, `VAL`, `HVN`, `LVN`).

## Struktur Arsitektur (Low Coupling, High Cohesion)

```text
src/
├── core/                      # PURE DOMAIN (0 ketergantungan Next.js / React / HTTP / DOM)
│   ├── types/                 # Kontrak domain murni (Market, Technical, Broker)
│   ├── ports/                 # Interface Port (IMarketDataPort, IBrokerDataPort, IMarketNewsPort)
│   └── engines/               # Mesin matematika murni (Indicators, Elliott, FVG, Harmonic, VPVR, RRG, Broker, Confluence)
├── infrastructure/            # ADAPTERS (Yahoo Finance IDX/US, Synthetic Calibrator, Broker/Institutional Desk, RSS News)
├── application/               # USE CASES (AnalyzeStock, AnalyzeRotation, ScreenStocks, GetMarketPulse)
├── components/                # UI Primitives, Global AppContext, Navbar
├── features/                  # Modul Fitur UI (Home, Hero, Chart + Drawing Suite, Technical, Broker, RRG, Screener)
└── app/                       # NEXT.JS APP ROUTER (/, /stocks/[ticker], /rotation, /screener & API Routes)
```

## Menjalankan Proyek

```bash
pnpm install
pnpm dev
```

Buka `http://localhost:3000`.
