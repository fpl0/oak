// Accessible SVG microtiming pocket scatter strip (Milestone 3.2):
// Vertical grid lines represent 0 ms on each metric beat/subdivision; learner taps sit left (early)
// or right (late) inside ±80 ms, color-coded by drift.
import type { MicrotimingSummary } from "@oak/drills";
import { clsx } from "clsx";

const MAX_MS = 80;

function dotClass(offsetMs: number): string {
  const abs = Math.abs(offsetMs);
  if (abs <= 18) return "fill-accent";
  return offsetMs < 0 ? "fill-amber-500" : "fill-issue";
}

export function PocketScatter({
  summary,
  compact = false,
  className,
}: {
  summary: MicrotimingSummary;
  compact?: boolean;
  className?: string;
}) {
  if (summary.points.length === 0) return null;

  const buckets = summary.buckets.length > 0 ? summary.buckets : [];
  const laneCount = Math.max(1, buckets.length);
  const width = 420;
  const padX = 28;
  const rowH = compact ? 18 : 22;
  const topY = 20;
  const height = topY + laneCount * rowH + 14;
  const labelW = 68;
  const plotLeft = labelW + padX;
  const plotRight = width - padX;
  const centerX = (plotLeft + plotRight) / 2;
  const halfW = (plotRight - plotLeft) / 2;

  const xOf = (ms: number) => {
    const clamped = Math.max(-MAX_MS, Math.min(MAX_MS, ms));
    return centerX + (clamped / MAX_MS) * halfW;
  };

  const rowByLabel = new Map(buckets.map((b, i) => [b.beatLabel, i]));

  return (
    <div
      className={clsx(
        "rounded-control border border-border bg-surface-2 px-3 py-2",
        compact ? "text-xs" : "text-sm",
        className,
      )}
      data-testid="pocket-scatter"
    >
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium text-text">{summary.headline}</span>
        <span className="text-xs text-text-3">
          {summary.meanMs > 0 ? "+" : ""}
          {summary.meanMs} ms mean · ±{summary.sdMs} ms spread
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label={`${summary.headline}. Mean offset ${summary.meanMs} ms, spread ${summary.sdMs} ms across ${summary.points.length} taps.`}
      >
        <text x={plotLeft} y={12} textAnchor="start" className="fill-text-3 text-[9px]">
          early (-{MAX_MS}ms)
        </text>
        <text x={centerX} y={12} textAnchor="middle" className="fill-text-2 text-[9px] font-medium">
          on beat
        </text>
        <text x={plotRight} y={12} textAnchor="end" className="fill-text-3 text-[9px]">
          late (+{MAX_MS}ms)
        </text>
        {/* Sweet-spot band ±18ms */}
        <rect
          x={xOf(-18)}
          y={topY - 2}
          width={xOf(18) - xOf(-18)}
          height={laneCount * rowH + 4}
          className="fill-accent/10"
          rx={3}
        />
        <line
          x1={centerX}
          y1={topY - 2}
          x2={centerX}
          y2={topY + laneCount * rowH + 2}
          className="stroke-text-3/60"
          strokeDasharray="2 2"
        />
        {buckets.map((b, i) => {
          const y = topY + i * rowH + rowH / 2;
          return (
            <g key={b.beatLabel}>
              <line x1={plotLeft} y1={y} x2={plotRight} y2={y} className="stroke-border" />
              <text x={labelW - 4} y={y + 3} textAnchor="end" className="fill-text-2 text-[10px]">
                {b.beatLabel}
              </text>
            </g>
          );
        })}
        {summary.points.map((pt, idx) => {
          const row = rowByLabel.get(pt.beatLabel) ?? 0;
          const jitter = ((idx % 3) - 1) * (compact ? 2 : 3);
          const y = topY + row * rowH + rowH / 2 + jitter;
          return (
            <circle
              key={`${pt.passIndex}-${idx}`}
              cx={xOf(pt.offsetMs)}
              cy={y}
              r={compact ? 3 : 3.5}
              className={clsx(dotClass(pt.offsetMs), "opacity-85")}
              data-testid="pocket-dot"
            >
              <title>{`${pt.beatLabel}: ${pt.offsetMs > 0 ? "+" : ""}${Math.round(pt.offsetMs)} ms`}</title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}
