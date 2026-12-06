import type {
  IMarketNewsPort,
  MarketNewsItem,
} from "@/core/ports/market-news.port";
import type { MarketRegion } from "@/core/types/market";

const KNOWN_IDX_TICKERS = [
  "BBCA", "BBRI", "BMRI", "BBNI", "BRIS", "TLKM", "ASII", "AMMN", "BREN",
  "ADRO", "ANTM", "MDKA", "INCO", "PGAS", "PTBA", "MEDC", "ICBP", "CPIN",
  "KLBF", "CTRA", "GOTO", "PGEO", "ISAT", "UNTR", "MAPI", "ACES",
];

const KNOWN_US_TICKERS = [
  "NVDA", "AAPL", "MSFT", "AVGO", "AMD", "GOOGL", "META", "NFLX", "AMZN",
  "TSLA", "HD", "JPM", "V", "GS", "LLY", "JNJ", "UNH", "CAT", "GE", "XOM",
  "CVX", "PG", "COST", "LIN", "PLD",
];

function stripCdataAndHtml(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function inferSentiment(text: string): "BULLISH" | "BEARISH" | "NEUTRAL" {
  const lower = text.toLowerCase();
  const bullWords = [
    "menguat", "melesat", "naik", "laba", "dividen", "akumulasi", "rekor",
    "optimis", "ekspansi", "surplus", "inflow", "hijau", "surge", "rally",
    "beat", "upgrade", "bull", "gain", "growth", "record",
  ];
  const bearWords = [
    "melemah", "anjlok", "turun", "koreksi", "rugi", "outflow", "tekanan",
    "merah", "defisit", "inflasi", "drop", "fall", "plunge", "miss",
    "downgrade", "selloff", "recession",
  ];

  let score = 0;
  for (const w of bullWords) if (lower.includes(w)) score++;
  for (const w of bearWords) if (lower.includes(w)) score--;

  if (score > 0) return "BULLISH";
  if (score < 0) return "BEARISH";
  return "NEUTRAL";
}

function extractMentionedTickers(text: string, region: MarketRegion): string[] {
  const upper = text.toUpperCase();
  const dict = region === "US" ? KNOWN_US_TICKERS : KNOWN_IDX_TICKERS;
  return dict.filter((t) => new RegExp(`\\b${t}\\b`).test(upper)).slice(0, 3);
}

function parseRssItems(
  xml: string,
  sourceName: string,
  region: MarketRegion
): MarketNewsItem[] {
  const items: MarketNewsItem[] = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];

  for (let i = 0; i < Math.min(8, blocks.length); i++) {
    const block = blocks[i];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);
    const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);

    const title = titleMatch ? stripCdataAndHtml(titleMatch[1]) : "";
    if (!title) continue;

    const summaryRaw = descMatch ? stripCdataAndHtml(descMatch[1]) : "";
    const summary =
      summaryRaw.length > 160
        ? `${summaryRaw.slice(0, 157)}...`
        : summaryRaw ||
          (region === "US"
            ? "Latest Wall Street equity & macro development across S&P 500 and NASDAQ."
            : "Perkembangan terbaru pasar modal & emiten Bursa Efek Indonesia.");

    const combined = `${title} ${summary}`;
    const pubIso = pubMatch
      ? new Date(stripCdataAndHtml(pubMatch[1])).toISOString()
      : new Date().toISOString();

    items.push({
      id: `RSS-${region}-${sourceName}-${i}`,
      title,
      source: sourceName,
      publishedAt: Number.isNaN(Date.parse(pubIso))
        ? new Date().toISOString()
        : pubIso,
      url: linkMatch ? stripCdataAndHtml(linkMatch[1]) : null,
      category: region === "US" ? "Wall Street" : "BEI Market",
      sentiment: inferSentiment(combined),
      relatedTickers: extractMentionedTickers(combined, region),
      summary,
    });
  }

  return items;
}

export class IdxMarketNewsAdapter implements IMarketNewsPort {
  private readonly cache = new Map<
    MarketRegion,
    {
      expiresAt: number;
      feedSource: "LIVE_RSS" | "CURATED_FALLBACK";
      items: readonly MarketNewsItem[];
    }
  >();

  async getLatestMarketNews(region: MarketRegion = "IDX"): Promise<{
    readonly feedSource: "LIVE_RSS" | "CURATED_FALLBACK";
    readonly items: readonly MarketNewsItem[];
  }> {
    const hit = this.cache.get(region);
    if (hit && hit.expiresAt > Date.now()) {
      return { feedSource: hit.feedSource, items: hit.items };
    }

    const feeds =
      region === "US"
        ? [
            {
              name: "CNBC US Markets",
              url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664",
            },
            {
              name: "Yahoo Finance US",
              url: "https://finance.yahoo.com/news/rssindex",
            },
          ]
        : [
            {
              name: "CNBC Indonesia Market",
              url: "https://www.cnbcindonesia.com/market/rss",
            },
            {
              name: "Antara Ekonomi",
              url: "https://www.antaranews.com/rss/ekonomi-finansial.xml",
            },
          ];

    for (const feed of feeds) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const res = await fetch(feed.url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; OurStocksGlobal/2.0)",
          },
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
          const xml = await res.text();
          const parsed = parseRssItems(xml, feed.name, region);
          if (parsed.length >= 3) {
            const entry = {
              expiresAt: Date.now() + 10 * 60 * 1000,
              feedSource: "LIVE_RSS" as const,
              items: parsed.slice(0, 6),
            };
            this.cache.set(region, entry);
            return { feedSource: entry.feedSource, items: entry.items };
          }
        }
      } catch {
        // Lanjut ke feed cadangan
      }
    }

    const nowIso = new Date().toISOString();
    const fallbackItems: MarketNewsItem[] =
      region === "US"
        ? [
            {
              id: "US-CAT-1",
              title: "AI Infrastructure & Semiconductor Capex Drive Mega-Cap NASDAQ Leadership",
              source: "Wall Street Equity Desk",
              publishedAt: nowIso,
              url: null,
              category: "Semiconductors & AI",
              sentiment: "BULLISH",
              relatedTickers: ["NVDA", "AVGO", "MSFT"],
              summary:
                "Permintaan belanja modal pusat data hyperscaler terus menjaga momentum pertumbuhan laba emiten semikonduktor dan komputasi awan di S&P 500.",
            },
            {
              id: "US-CAT-2",
              title: "Federal Reserve Rate Trajectory & Treasury Yields Shape Financials Rotation",
              source: "US Macro Monitor",
              publishedAt: nowIso,
              url: null,
              category: "The Fed & Rates",
              sentiment: "NEUTRAL",
              relatedTickers: ["JPM", "GS", "V"],
              summary:
                "Pelaku pasar institusi mencermati kurva imbal hasil obligasi AS dan margin bunga bersih perbankan utama Wall Street.",
            },
            {
              id: "US-CAT-3",
              title: "Healthcare GLP-1 Innovation & Defensive Cashflows Attract Institutional Inflows",
              source: "Sector Strategy Brief",
              publishedAt: nowIso,
              url: null,
              category: "Health Care",
              sentiment: "BULLISH",
              relatedTickers: ["LLY", "JNJ", "UNH"],
              summary:
                "Sektor kesehatan memberikan kombinasi pertumbuhan struktural dan ketahanan defensif di tengah rotasi lintas sektor GICS.",
            },
            {
              id: "US-CAT-4",
              title: "Consumer Resilience & Retail Margin Expansion Spotlight Key S&P Constituents",
              source: "US Earnings Watch",
              publishedAt: nowIso,
              url: null,
              category: "Consumer",
              sentiment: "BULLISH",
              relatedTickers: ["COST", "AMZN", "AAPL"],
              summary:
                "Efisiensi rantai pasok dan daya beli segmen menengah-atas menjaga stabilitas pendapatan ritel raksasa AS.",
            },
          ]
        : [
            {
              id: "IDX-CAT-1",
              title: "Rotasi Aliran Dana Institusi pada Perbankan Big-Cap & Likuiditas LQ45",
              source: "IDX Market Brief",
              publishedAt: nowIso,
              url: null,
              category: "Perbankan & Likuiditas",
              sentiment: "BULLISH",
              relatedTickers: ["BBCA", "BMRI", "BBRI"],
              summary:
                "Investor institusi memantau arah suku bunga domestik dan pertumbuhan kredit korporasi sebagai penopang utama bobot IHSG.",
            },
            {
              id: "IDX-CAT-2",
              title: "Dinamika Komoditas Energi & Hilirisasi Mineral Menopang Emiten Berbasis Ekspor",
              source: "IDX Sectoral Watch",
              publishedAt: nowIso,
              url: null,
              category: "Komoditas & Energi",
              sentiment: "BULLISH",
              relatedTickers: ["ADRO", "AMMN", "ANTM"],
              summary:
                "Fluktuasi harga emas, tembaga, dan batu bara global menjaga minat akumulasi selektif pada emiten sektor Energy dan Basic Materials.",
            },
            {
              id: "IDX-CAT-3",
              title: "Emiten Syariah Konstituen JII & ISSI Catat Partisipasi Defensif di Sektor Konsumer & Telko",
              source: "Sharia Equity Desk",
              publishedAt: nowIso,
              url: null,
              category: "Saham Syariah",
              sentiment: "NEUTRAL",
              relatedTickers: ["TLKM", "ICBP", "BRIS"],
              summary:
                "Saham defensif berfundamental arus kas stabil menjadi penyeimbang portofolio saat volatilitas global meningkat.",
            },
            {
              id: "IDX-CAT-4",
              title: "Cermati Musim Pembagian Dividen & Rasio Pembayaran Emiten IDX High Dividend 20",
              source: "Corporate Action Monitor",
              publishedAt: nowIso,
              url: null,
              category: "Aksi Korporasi",
              sentiment: "BULLISH",
              relatedTickers: ["ASII", "PTBA", "UNTR"],
              summary:
                "Imbal hasil dividen tinggi tetap menjadi magnet akumulasi jangka menengah sebelum periode cum-date tiba.",
            },
          ];

    const entry = {
      expiresAt: Date.now() + 5 * 60 * 1000,
      feedSource: "CURATED_FALLBACK" as const,
      items: fallbackItems,
    };
    this.cache.set(region, entry);
    return { feedSource: entry.feedSource, items: entry.items };
  }
}
