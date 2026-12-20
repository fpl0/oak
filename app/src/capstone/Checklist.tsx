// The living Requirements checklist (ux §2.3): ticked when met, an open circle when not yet, a dashed circle
// before the first check. A suggestion is never a cross. Open rows say what the rubric found and where.
import { clsx } from "clsx";
import { Check, Circle, CircleDashed, Loader2 } from "lucide-react";
import { InlineCodeText } from "../ui/kit/InlineCodeText.tsx";
import { anchorText, type BarAnchor } from "./anchors.ts";
import type { ChecklistRow, Readiness } from "./checklist.ts";
import { deviceCountText, deviceRowText } from "./devices.ts";
import { contrastText, durationText, type RowExtra } from "./wave5.ts";

/** Capitalize a leading lowercase ASCII letter for UI display without mutating grader strings. */
export function sentenceCase(text: string): string {
  return /^[a-z]/.test(text) ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

export function RuleLabel({ label }: { label: string }) {
  return <InlineCodeText text={label} />;
}

export function Checklist({
  rows,
  ready,
  sessionReady,
  checking,
  stale,
  onBars,
  extras = {},
}: {
  rows: readonly ChecklistRow[];
  ready: Readiness;
  sessionReady?: Readiness | null;
  checking: boolean;
  /** The rows describe an earlier version of the code (an edit is being checked). */
  stale: boolean;
  /** A bar anchor lights those bars on the roll and the staff. */
  onBars?: (from: number, to: number) => void;
  /** Wave 5: what a row shows beyond met / not yet (contrast axes, the length, the section it reads). */
  extras?: Readonly<Record<string, RowExtra>>;
}) {
  const required = rows.filter((r) => r.required);
  const suggestions = rows.filter((r) => !r.required);
  return (
    <section aria-labelledby="cap-req" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="cap-req" className="font-sans text-sm font-semibold text-text-2">
          Requirements
        </h2>
        <span className="flex items-center gap-1.5 text-sm text-text-3 tabular-nums" aria-live="polite">
          {checking && <Loader2 aria-hidden className="size-3.5 animate-spin reduced:animate-none" />}
          <span data-testid="req-count">
            {checking && required.every((r) => r.state === "unchecked")
              ? "Checking…"
              : `${ready.met} of ${ready.required} met`}
          </span>
        </span>
      </div>
      {sessionReady && (
        <p
          data-testid="session-req-count"
          className={clsx(
            "text-sm",
            sessionReady.ready && !stale ? "font-medium text-accent" : "text-text-2",
            stale && "opacity-70",
          )}
        >
          {sessionReady.met} of {sessionReady.required} met for this session
        </p>
      )}
      {sessionReady?.practice && (
        <p data-testid="session-practice" className={clsx("text-sm", stale && "opacity-70")}>
          <strong>{sessionReady.practice.lead}</strong> {sessionReady.practice.message}{" "}
          {sessionReady.practice.note}
        </p>
      )}
      <ul className={clsx("flex flex-col gap-1", stale && "opacity-70")} aria-busy={checking || undefined}>
        {required.map((r) => (
          <Row key={r.id} row={r} onBars={onBars} extra={extras[r.id]} />
        ))}
      </ul>
      {suggestions.length > 0 && (
        <>
          <h3 className="mt-2 font-sans text-sm font-medium text-text-3">Suggestions</h3>
          <ul className="flex flex-col gap-1">
            {suggestions.map((r) => (
              <Row key={r.id} row={r} onBars={onBars} extra={extras[r.id]} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Row({
  row,
  onBars,
  extra,
}: {
  row: ChecklistRow;
  onBars?: ((from: number, to: number) => void) | undefined;
  extra?: RowExtra | undefined;
}) {
  const icon =
    row.state === "met" ? (
      <Check aria-hidden className="size-4 text-accent" strokeWidth={2.5} />
    ) : row.state === "open" ? (
      <Circle aria-hidden className="size-4 text-accent-2" strokeWidth={2} />
    ) : (
      <CircleDashed aria-hidden className="size-4 text-text-3" />
    );
  const status = row.state === "met" ? "met" : row.state === "open" ? "not yet" : "not checked yet";
  return (
    <li
      data-rule={row.id}
      data-state={row.state}
      className={clsx(
        "flex gap-2 rounded-control px-2 py-1.5",
        row.state === "open" && row.required && !row.later && "bg-accent-2/8",
        row.focus && "ring-1 ring-accent/30",
      )}
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1 text-sm">
        <p className={clsx(row.state === "met" ? "text-text-2" : "text-text")}>
          <RuleLabel label={row.label} />
          <span className="sr-only"> ({status})</span>
          {extra?.kind === "devices" && (
            <span
              className="ml-1.5 font-mono text-[0.8rem] text-text-2 tabular-nums"
              data-testid="device-count"
            >
              {deviceCountText(extra.found, extra.rows.length, extra.need)}
            </span>
          )}
          {row.later && (
            <span className="ml-1.5 text-[0.8rem] text-text-3" data-testid="row-later">
              a later session
            </span>
          )}
        </p>
        {(() => {
          const showDetail =
            Boolean(row.detail) &&
            !row.later &&
            (extra === undefined ||
              extra.kind === "section" ||
              extra.kind === "note" ||
              extra.kind === "found");
          if (!showDetail && !row.anchor) return null;
          const detailText =
            showDetail && row.detail ? (row.required ? row.detail : sentenceCase(row.detail)) : null;
          return (
            <p className="mt-0.5 text-text-2">
              {row.anchor &&
                (onBars ? (
                  <button
                    type="button"
                    data-testid="bar-anchor"
                    onClick={() => row.anchor && onBars(row.anchor.from, row.anchor.to)}
                    aria-label={`${anchorText(row.anchor)}: show on the roll and the staff`}
                    className="mr-1.5 inline-flex h-5 items-center rounded-full border border-accent-2/50 bg-surface px-1.5 align-middle font-mono text-[0.75rem] text-text hover:border-accent hover:text-accent"
                  >
                    {anchorText(row.anchor)}
                  </button>
                ) : (
                  <span
                    data-testid="bar-anchor"
                    className="mr-1.5 inline-flex h-5 items-center rounded-full border border-accent-2/50 bg-surface px-1.5 align-middle font-mono text-[0.75rem] text-text"
                  >
                    {anchorText(row.anchor)}
                  </span>
                ))}
              {row.anchor && detailText ? " " : null}
              {detailText && (
                <span>
                  <RuleLabel label={detailText} />
                </span>
              )}
            </p>
          );
        })()}
        {extra && (
          <Extra
            extra={extra}
            onBars={onBars}
            hideOpen={row.state === "open" && !!row.detail && !row.later}
          />
        )}
      </div>
    </li>
  );
}

/** A bar chip: lights those bars on the roll and the staff when the host can. */
function BarChip({
  anchor,
  onBars,
}: {
  anchor: BarAnchor;
  onBars?: ((from: number, to: number) => void) | undefined;
}) {
  const cls =
    "mr-1.5 inline-flex h-5 shrink-0 items-center rounded-full border border-accent/40 bg-surface px-1.5 align-middle font-mono text-[0.75rem] text-text";
  const text = anchor.from === anchor.to ? `Bar ${anchor.from}` : `Bars ${anchor.from}–${anchor.to}`;
  return onBars ? (
    <button
      type="button"
      data-testid="found-anchor"
      onClick={() => onBars(anchor.from, anchor.to)}
      aria-label={`${text}: show on the roll and the staff`}
      className={clsx(cls, "hover:border-accent hover:text-accent")}
    >
      {text}
    </button>
  ) : (
    <span data-testid="found-anchor" className={cls}>
      {text}
    </span>
  );
}

/** A row's Wave 5 line: the contrast axes found (lit) and not yet, the length read from the code, the section. */
function Extra({
  extra,
  onBars,
  hideOpen = false,
}: {
  extra: RowExtra;
  onBars?: ((from: number, to: number) => void) | undefined;
  /** The row is open and says so in its own words: found lines that only repeat "not yet" are left out. */
  hideOpen?: boolean;
}) {
  if (extra.kind === "found") {
    // An open rule's own sentence says what is missing; the found lines then keep to what is already there.
    const items = hideOpen ? extra.items.filter((it) => it.ok || it.keep) : extra.items;
    if (items.length === 0 && !extra.note) return null;
    return (
      <div className="mt-0.5 flex flex-col gap-1" data-testid="row-found">
        {extra.note ? (
          <p className="text-text-2" data-testid="row-note">
            <RuleLabel label={extra.note} />
          </p>
        ) : null}
        <ul className="flex flex-col gap-1">
          {items.map((it, i) => (
            <li key={`${i}:${it.text}`} data-ok={it.ok ? "true" : "false"} className="text-text-2">
              {it.anchor && (
                <>
                  <BarChip anchor={it.anchor} onBars={onBars} />{" "}
                </>
              )}
              <span>
                <RuleLabel label={it.text} />
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (extra.kind === "devices")
    return (
      <ul className="mt-1 flex flex-col gap-0.5" data-testid="device-rows" aria-label="Devices in this song">
        {extra.rows.map((r) => {
          const has = r.bars.length > 0;
          return (
            <li
              key={r.device}
              data-device={r.device}
              data-found={has ? "true" : "false"}
              className="flex items-start gap-1.5"
              title={r.definition.replaceAll("`", "")}
            >
              <span className="mt-0.5 shrink-0">
                {has ? (
                  <Check aria-hidden className="size-3.5 text-accent" strokeWidth={2.5} />
                ) : (
                  <Circle aria-hidden className="size-3.5 text-text-3" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className={has ? "text-text" : "text-text-2"}>{r.title}</span>
                <span className="sr-only">{has ? " (found)" : " (not yet)"}</span>
                <span className="block text-[0.8rem] text-text-2">
                  {has && r.span ? (
                    <>
                      <BarChip anchor={r.span} onBars={onBars} />{" "}
                    </>
                  ) : null}
                  <span>{deviceRowText(r)}</span>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    );
  if (extra.kind === "contrast") {
    const f = extra.finding;
    return (
      <div className="mt-1 flex flex-col gap-1" data-testid="contrast-axes">
        <ul className="flex flex-wrap gap-1" aria-label="What the sections differ on">
          {f.axes.map((a) => (
            <li
              key={a.axis}
              data-axis={a.axis}
              data-found={a.found ? "true" : "false"}
              className={clsx(
                "inline-flex h-5 items-center gap-1 rounded-full border px-1.5 text-[0.75rem]",
                a.found ? "border-accent/50 bg-lane-in text-text" : "border-border text-text-3",
              )}
            >
              {a.found && <Check aria-hidden className="size-3 text-accent" strokeWidth={2.5} />}
              {a.label}
              <span className="sr-only">{a.found ? " (differs)" : " (same so far)"}</span>
            </li>
          ))}
        </ul>
        <p className="text-text-2">{contrastText(f)}</p>
      </div>
    );
  }
  if (extra.kind === "duration")
    return (
      <p className="mt-0.5 text-text-2 tabular-nums" data-testid="duration-read">
        {durationText(extra.finding)}
      </p>
    );
  if (!extra.text) return null;
  if (extra.kind === "note" || extra.kind === "unread")
    return (
      <p className="mt-0.5 text-text-2" data-testid={extra.kind === "note" ? "row-note" : "row-unread"}>
        <RuleLabel label={extra.text} />
      </p>
    );
  return <p className="mt-0.5 text-text-2">{extra.text}</p>;
}
