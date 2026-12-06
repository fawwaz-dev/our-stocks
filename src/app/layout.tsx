import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { AppProvider } from "@/components/providers/AppContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "OurStocks — Global Quantitative Equity Terminal (IDX & US Markets)",
  description:
    "Platform kuantitatif multi-pasar (Bursa Efek Indonesia & Wall Street AS): Rotasi Sektor RRG, VPVR, Elliott Wave, Harmonic Pattern, FVG, Frequency, dan Institutional Flow.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        <AppProvider>
          <Navbar />
          <main className="mx-auto max-w-[1440px] px-4 py-[21px] sm:px-6">
            {children}
          </main>
        </AppProvider>
      </body>
    </html>
  );
}
