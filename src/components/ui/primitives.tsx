import type { ReactNode } from "react";
import { clsx } from "clsx";

export type SemanticTone = "bull" | "bear" | "warn" | "neutral" | "accent";

const BADGE_STYLES: Record<SemanticTone, string> = {
  bull: "bg-emerald-500/12 text-emerald-400 border-emerald-500/25",
  bear: "bg-rose-500/12 text-rose-400 border-rose-500/25",
  warn: "bg-amber-500/12 text-amber-300 border-amber-500/25",
  accent: "bg-violet-500/12 text-violet-300 border-violet-500/25",
  neutral: "bg-white/[0.04] text-slate-300 border-white/[0.08]",
};

export function ToneBadge({
  tone = "neutral",
  children,
  mono = false,
}: {
  readonly tone?: SemanticTone;
  readonly children: ReactNode;
  readonly mono?: boolean;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight",
        mono && "font-num",
        BADGE_STYLES[tone]
      )}
    >
      {children}
    </span>
  );
}

export function CardSectionHeader({
  label,
  title,
  right,
}: {
  readonly label: string;
  readonly title?: string;
  readonly right?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <div className="text-label">{label}</div>
        {title && (
          <h3 className="mt-0.5 text-[16px] font-semibold tracking-tight text-slate-100">
            {title}
          </h3>
        )}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

export function DataCell({
  label,
  value,
  subtext,
  tone = "default",
  align = "left",
}: {
  readonly label: string;
  readonly value: ReactNode;
  readonly subtext?: ReactNode;
  readonly tone?: "default" | "bull" | "bear" | "warn";
  readonly align?: "left" | "center" | "right";
}) {
  const valueColor =
    tone === "bull"
      ? "text-emerald-400"
      : tone === "bear"
        ? "text-rose-400"
        : tone === "warn"
          ? "text-amber-300"
          : "text-slate-100";

  const alignCls =
    align === "right"
      ? "text-right"
      : align === "center"
        ? "text-center"
        : "text-left";

  return (
    <div className={clsx("ui-inset p-2.5", alignCls)}>
      <div className="text-label">{label}</div>
      <div className={clsx("font-num mt-1 text-[13.5px] font-bold", valueColor)}>
        {value}
      </div>
      {subtext && (
        <div className="font-num mt-0.5 text-[11px] text-slate-500">{subtext}</div>
      )}
    </div>
  );
}
