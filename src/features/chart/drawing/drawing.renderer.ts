import type { CurrencyCode } from "@/core/types/market";
import { formatPlainPrice, formatPrice } from "@/lib/format";
import type { ChartAnchorPoint, UserDrawing } from "./drawing.types";

export interface PixelPoint {
  readonly x: number;
  readonly y: number;
}

export type CoordinateProjector = (
  anchor: ChartAnchorPoint
) => PixelPoint | null;

const FIB_LEVELS = [
  { ratio: 0, label: "0%", highlight: false },
  { ratio: 0.236, label: "0.236", highlight: false },
  { ratio: 0.382, label: "0.382", highlight: false },
  { ratio: 0.5, label: "0.500", highlight: true },
  { ratio: 0.618, label: "0.618", highlight: true },
  { ratio: 0.786, label: "0.786", highlight: false },
  { ratio: 1, label: "1.000", highlight: false },
  { ratio: 1.618, label: "1.618", highlight: false },
] as const;

function drawAnchorHandle(
  ctx: CanvasRenderingContext2D,
  pt: PixelPoint,
  color: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#070a12";
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
}

function drawPillTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color: string
) {
  ctx.save();
  ctx.font = '600 10.5px "JetBrains Mono", monospace';
  const metrics = ctx.measureText(text);
  const padX = 5;
  const w = metrics.width + padX * 2;
  const h = 16;

  ctx.fillStyle = "rgba(7, 10, 18, 0.88)";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y - h / 2, w, h, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padX, y);
  ctx.restore();
}

function renderSingleDrawing(
  ctx: CanvasRenderingContext2D,
  drawing: UserDrawing,
  project: CoordinateProjector,
  canvasWidth: number,
  isDraft: boolean,
  currency: CurrencyCode
) {
  const { tool, points, color } = drawing;
  if (points.length === 0) return;

  const projected = points.map(project);
  if (projected.some((p) => p === null)) return;
  const px = projected as PixelPoint[];

  ctx.save();
  if (isDraft) {
    ctx.globalAlpha = 0.85;
  }

  // 1. HORIZONTAL PRICE LEVEL
  if (tool === "HORIZONTAL") {
    const p0 = px[0];
    ctx.beginPath();
    ctx.moveTo(0, p0.y);
    ctx.lineTo(canvasWidth, p0.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    drawAnchorHandle(ctx, p0, color);
    drawPillTag(
      ctx,
      Math.min(canvasWidth - 95, Math.max(8, p0.x + 8)),
      p0.y - 12,
      formatPrice(points[0].price, currency),
      color
    );
    ctx.restore();
    return;
  }

  // 2. TRENDLINE (2 Titik + Perubahan %)
  if (tool === "TRENDLINE" && px.length >= 2) {
    const [p0, p1] = px;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    drawAnchorHandle(ctx, p0, color);
    drawAnchorHandle(ctx, p1, color);

    const diffPct =
      points[0].price > 0
        ? (((points[1].price - points[0].price) / points[0].price) * 100).toFixed(2)
        : "0.00";
    const sign = Number(diffPct) > 0 ? "+" : "";
    drawPillTag(
      ctx,
      (p0.x + p1.x) / 2,
      (p0.y + p1.y) / 2 - 12,
      `${sign}${diffPct}%`,
      color
    );
    ctx.restore();
    return;
  }

  // 3. RECTANGLE / SUPPLY-DEMAND ZONE BOX
  if (tool === "RECTANGLE" && px.length >= 2) {
    const [p0, p1] = px;
    const left = Math.min(p0.x, p1.x);
    const top = Math.min(p0.y, p1.y);
    const w = Math.abs(p1.x - p0.x);
    const h = Math.abs(p1.y - p0.y);

    ctx.fillStyle = "rgba(16, 185, 129, 0.12)";
    ctx.fillRect(left, top, w, h);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left, top, w, h);

    // Garis tengah 50% Equilibrium
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.moveTo(left, top + h / 2);
    ctx.lineTo(left + w, top + h / 2);
    ctx.strokeStyle = "rgba(16, 185, 129, 0.45)";
    ctx.stroke();
    ctx.setLineDash([]);

    drawAnchorHandle(ctx, p0, color);
    drawAnchorHandle(ctx, p1, color);
    ctx.restore();
    return;
  }

  // 4. FIBONACCI RETRACEMENT (Lengkap dengan Arsir Golden Pocket 0.50 - 0.618)
  if (tool === "FIBONACCI" && px.length >= 2) {
    const [p0, p1] = px;
    const left = Math.min(p0.x, p1.x);
    const right = Math.max(p0.x, p1.x, left + 120);

    const startPrice = points[0].price;
    const endPrice = points[1].price;
    const span = startPrice - endPrice;

    // Garis diagonal penghubung anchor Swing
    ctx.beginPath();
    ctx.setLineDash([3, 3]);
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.strokeStyle = "rgba(248, 250, 252, 0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    // Arsir Golden Zone (0.500 s/d 0.618)
    const gp50 = project({
      time: points[1].time,
      price: endPrice + span * 0.5,
    });
    const gp618 = project({
      time: points[1].time,
      price: endPrice + span * 0.618,
    });
    if (gp50 && gp618) {
      const gpTop = Math.min(gp50.y, gp618.y);
      const gpH = Math.abs(gp618.y - gp50.y);
      ctx.fillStyle = "rgba(245, 158, 11, 0.12)";
      ctx.fillRect(left, gpTop, right - left, gpH);
    }

    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textBaseline = "bottom";

    for (const lvl of FIB_LEVELS) {
      const lvlPrice = endPrice + span * lvl.ratio;
      const lvlPt = project({ time: points[1].time, price: lvlPrice });
      if (!lvlPt) continue;

      ctx.beginPath();
      ctx.moveTo(left, lvlPt.y);
      ctx.lineTo(right, lvlPt.y);
      ctx.strokeStyle = lvl.highlight
        ? "rgba(245, 158, 11, 0.85)"
        : "rgba(148, 163, 184, 0.42)";
      ctx.lineWidth = lvl.highlight ? 1.5 : 1;
      ctx.stroke();

      ctx.fillStyle = lvl.highlight ? "#fcd34d" : "#94a3b8";
      ctx.fillText(
        `${lvl.label} (${formatPlainPrice(lvlPrice, currency)})`,
        left + 4,
        lvlPt.y - 2
      );
    }

    drawAnchorHandle(ctx, p0, color);
    drawAnchorHandle(ctx, p1, color);
    ctx.restore();
    return;
  }

  // 5. POLA HARMONIK X-A-B-C-D MANUAL (Dengan Segitiga Arsir & Rasio Otomatis!)
  if (tool === "XABCD") {
    const labels = ["X", "A", "B", "C", "D"];

    // Arsir segitiga X-A-B
    if (px.length >= 3) {
      ctx.beginPath();
      ctx.moveTo(px[0].x, px[0].y);
      ctx.lineTo(px[1].x, px[1].y);
      ctx.lineTo(px[2].x, px[2].y);
      ctx.closePath();
      ctx.fillStyle = "rgba(245, 158, 11, 0.11)";
      ctx.fill();
    }
    // Arsir segitiga B-C-D
    if (px.length >= 5) {
      ctx.beginPath();
      ctx.moveTo(px[2].x, px[2].y);
      ctx.lineTo(px[3].x, px[3].y);
      ctx.lineTo(px[4].x, px[4].y);
      ctx.closePath();
      ctx.fillStyle = "rgba(245, 158, 11, 0.14)";
      ctx.fill();
    }

    // Garis utama X-A-B-C-D
    ctx.beginPath();
    px.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Garis putus-putus X-B & A-C + Rasio Fibonacci Real-Time
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "rgba(245, 158, 11, 0.5)";
    ctx.lineWidth = 1;
    if (px.length >= 3) {
      ctx.beginPath();
      ctx.moveTo(px[0].x, px[0].y);
      ctx.lineTo(px[2].x, px[2].y);
      ctx.stroke();

      const xa = Math.abs(points[1].price - points[0].price);
      const ab = Math.abs(points[2].price - points[1].price);
      if (xa > 0) {
        drawPillTag(
          ctx,
          (px[0].x + px[2].x) / 2,
          (px[0].y + px[2].y) / 2,
          `B: ${(ab / xa).toFixed(3)}`,
          color
        );
      }
    }
    if (px.length >= 5) {
      const xa = Math.abs(points[1].price - points[0].price);
      const ad = Math.abs(points[4].price - points[1].price);
      if (xa > 0) {
        drawPillTag(
          ctx,
          px[4].x + 8,
          px[4].y + 14,
          `D/XA: ${(ad / xa).toFixed(3)}`,
          color
        );
      }
    }
    ctx.setLineDash([]);

    px.forEach((pt, idx) => {
      drawAnchorHandle(ctx, pt, color);
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = "#fde68a";
      ctx.fillText(labels[idx] ?? "", pt.x - 4, pt.y - 8);
    });
    ctx.restore();
    return;
  }

  // 6. ELLIOTT WAVE IMPULSE MANUAL (0)-(1)-(2)-(3)-(4)-(5)
  if (tool === "ELLIOTT_5") {
    const labels = ["(0)", "(1)", "(2)", "(3)", "(4)", "(5)"];
    ctx.beginPath();
    px.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    px.forEach((pt, idx) => {
      drawAnchorHandle(ctx, pt, color);
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = "#ddd6fe";
      const prev = idx > 0 ? px[idx - 1] : null;
      const offsetY = prev && pt.y > prev.y ? 16 : -10;
      ctx.fillText(labels[idx] ?? "", pt.x - 8, pt.y + offsetY);
    });
    ctx.restore();
  }
}

export function renderAllDrawings(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  readonly drawings: readonly UserDrawing[];
  readonly draft: UserDrawing | null;
  readonly project: CoordinateProjector;
  readonly currency?: CurrencyCode;
}): void {
  const {
    ctx,
    width,
    height,
    drawings,
    draft,
    project,
    currency = "IDR",
  } = params;
  ctx.clearRect(0, 0, width, height);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  for (const d of drawings) {
    renderSingleDrawing(ctx, d, project, width, false, currency);
  }
  if (draft) {
    renderSingleDrawing(ctx, draft, project, width, true, currency);
  }
  ctx.restore();
}
