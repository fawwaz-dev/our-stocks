"use client";

import {
  Diamond,
  GitCommitHorizontal,
  Magnet,
  Minus,
  MousePointer,
  Percent,
  Square,
  Trash2,
  TrendingUp,
  Undo2,
} from "lucide-react";
import {
  TOOL_REQUIRED_POINTS,
  type DrawingToolType,
} from "./drawing.types";

interface DrawingToolbarProps {
  readonly activeTool: DrawingToolType;
  readonly magnetEnabled: boolean;
  readonly drawingCount: number;
  readonly draftPointCount: number;
  readonly onSelectTool: (tool: DrawingToolType) => void;
  readonly onToggleMagnet: () => void;
  readonly onUndo: () => void;
  readonly onClearAll: () => void;
}

const TOOLS: readonly {
  readonly id: DrawingToolType;
  readonly label: string;
  readonly hint: string;
  readonly icon: typeof MousePointer;
}[] = [
  {
    id: "CURSOR",
    label: "Kursor",
    hint: "Mode geser & zoom normal (ESC)",
    icon: MousePointer,
  },
  {
    id: "TRENDLINE",
    label: "Trendline",
    hint: "Gambar garis tren 2 titik + % perubahan",
    icon: TrendingUp,
  },
  {
    id: "HORIZONTAL",
    label: "Garis S/R",
    hint: "Garis harga horizontal Support / Resistance (1 klik)",
    icon: Minus,
  },
  {
    id: "FIBONACCI",
    label: "Fib Retrace",
    hint: "Fibonacci Retracement + Golden Pocket (0.5 - 0.618)",
    icon: Percent,
  },
  {
    id: "RECTANGLE",
    label: "Zona Box",
    hint: "Kotak area Supply / Demand / FVG manual",
    icon: Square,
  },
  {
    id: "XABCD",
    label: "Pola XABCD",
    hint: "Gambar Pola Harmonik 5 titik (X-A-B-C-D) + rasio otomatis",
    icon: Diamond,
  },
  {
    id: "ELLIOTT_5",
    label: "Wave (1)-(5)",
    hint: "Gambar siklus Elliott Wave 6 titik (0)-(1)-(2)-(3)-(4)-(5)",
    icon: GitCommitHorizontal,
  },
];

export function DrawingToolbar({
  activeTool,
  magnetEnabled,
  drawingCount,
  draftPointCount,
  onSelectTool,
  onToggleMagnet,
  onUndo,
  onClearAll,
}: DrawingToolbarProps) {
  const requiredPts =
    activeTool !== "CURSOR" ? TOOL_REQUIRED_POINTS[activeTool] : 0;

  return (
    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#070a12] px-2.5 py-1.5">
      {/* Daftar Alat Gambar */}
      <div className="flex flex-wrap items-center gap-1">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              title={tool.hint}
              onClick={() => onSelectTool(tool.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-semibold transition ${
                active
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{tool.label}</span>
            </button>
          );
        })}
      </div>

      {/* Petunjuk Status Titik Aktif + Magnet OHLC + Undo/Clear */}
      <div className="flex items-center gap-1.5 text-xs">
        {activeTool !== "CURSOR" && (
          <span className="font-num mr-1 text-[11px] text-emerald-400">
            Klik titik {draftPointCount + 1}/{requiredPts} (ESC batal)
          </span>
        )}

        <button
          type="button"
          onClick={onToggleMagnet}
          title="Magnet OHLC: menempel otomatis ke High / Low candle terdekat"
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
            magnetEnabled
              ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
              : "border-white/[0.06] text-slate-500 hover:text-slate-300"
          }`}
        >
          <Magnet className="h-3 w-3" />
          <span>Magnet</span>
        </button>

        {drawingCount > 0 && (
          <>
            <button
              type="button"
              onClick={onUndo}
              title="Hapus gambar terakhir"
              className="inline-flex items-center gap-1 rounded-md border border-white/[0.06] px-2 py-1 text-[11px] text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <Undo2 className="h-3 w-3" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={onClearAll}
              title="Hapus seluruh gambar manual pada emiten ini"
              className="inline-flex items-center gap-1 rounded-md border border-rose-500/25 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-300 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-3 w-3" />
              <span className="font-num">{drawingCount}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
