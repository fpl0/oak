// What a trial shows besides sound: the staff for reading trials (rhythm on a one-line staff, notes on the
// treble staff), and the highlighted key for keyboard naming. Engraved by @oak/notation from the trial's own
// events, the same way the Workbench does.
import type { KeySpec, MeterId, Trial } from "@oak/api";
import {
  leadSheetInput,
  leadSheetLayout,
  notate,
  type StaffKind,
  staffHostInput,
  staffTextLayout,
  toAbc,
} from "@oak/notation";
import { renderStaff } from "@oak/notation/render";
import { METERS } from "@oak/theory";
import { useEffect, useMemo, useRef, useState } from "react";
import { staffReading } from "../lib/staff-reading.ts";
import { Button } from "../ui/kit/Button.tsx";

function staffKindOf(trial: Trial<unknown>): StaffKind | null {
  if (trial.params.showStaff !== true) return null;
  if (trial.params.mode === "tap") return "rhythm";
  const clef = (trial.params.staff as { clef?: string } | undefined)?.clef;
  return clef === "bass" ? "bass" : clef === "grand" ? "grand" : "treble";
}

function trialNotation(trial: Trial<unknown>) {
  const staff = staffKindOf(trial);
  if (!staff) return null;
  const meterId = (trial.params.meter as MeterId | undefined) ?? "4/4";
  const meter = METERS[meterId] ?? METERS["4/4"];
  const bars = Number(trial.params.bars ?? 1);
  const key = (trial.params.key as KeySpec | undefined) ?? null;
  const track = typeof trial.params.answerTrack === "string" ? trial.params.answerTrack : null;
  const events = trial.events.filter((e) => track === null || e.track === track);
  try {
    // Through the shared host helper (d5), as every staff host. A reading trial's events are written straight and
    // carry no code, so the helper changes nothing today; a swung or coded trial would be printed as elsewhere.
    const sheet = trial.params.leadSheet;
    if (Array.isArray(sheet) && sheet.length === bars && sheet.every((chord) => typeof chord === "string")) {
      const lead = leadSheetInput({
        melody: events,
        meter,
        key,
        bars,
        chords: sheet.map((symbol, bar) => ({ symbol, bar, beat: 1 })),
      });
      return notate(lead, { barsPerLine: 4 });
    }
    const input = staffHostInput({ events, meter, key, bars, staff, labels: "none" });
    return notate(input, { barsPerLine: 4 });
  } catch {
    return null;
  }
}

/** The ABC of a reading trial, or null when the trial shows no staff. */
export function trialAbc(trial: Trial<unknown>): string | null {
  return trialNotation(trial)?.abc.abc ?? null;
}

export function TrialStaff({ trial }: { trial: Trial<unknown> }) {
  const [attempt, retry] = useState(0);
  if (!staffKindOf(trial)) return null;
  return <ReadingStaff key={attempt} trial={trial} onRetry={() => retry((n) => n + 1)} />;
}

function ReadingStaff({ trial, onRetry }: { trial: Trial<unknown>; onRetry(): void }) {
  const host = useRef<HTMLDivElement>(null);
  const music = useMemo(() => {
    const sheet = trialNotation(trial);
    if (!sheet) return null;
    const text = staffReading(sheet.score, sheet.abc).text;
    const chords = sheet.score.lead && sheet.score.chords?.map((c) => c.text);
    return {
      score: sheet.score,
      text: chords?.length ? `${text}. The chord symbols in order are ${chords.join(", ")}.` : text,
    };
  }, [trial]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = host.current;
    if (!el || !music) return;
    let width = 0;
    const draw = async () => {
      // abcjs scales a responsive SVG to its container. Engrave at a
      // smaller logical width to enlarge the notes, reflowing whole bars
      // before drawing instead of shrinking an entire page onto one line.
      const available = Math.round(el.clientWidth / 1.45);
      if (!available || width === available) return;
      width = available;
      const target = document.createElement("div");
      el.replaceChildren(target);
      const { score } = music;
      try {
        const { barsPerLine, staffwidth } =
          score.lead || score.staves[0]?.clef === "perc"
            ? leadSheetLayout(width)
            : staffTextLayout(width, score, {});
        const { abc } = toAbc(score, { barsPerLine });
        await renderStaff(target, abc, {
          params: { staffwidth, format: { stretchlast: 1 }, paddingtop: 6, paddingbottom: 6 },
        });
        // A new trial or resize can overtake the renderer's lazy import.
        if (target.parentElement === el) setFailed(!target.querySelector("svg .abcjs-staff"));
      } catch {
        if (target.parentElement === el) {
          target.replaceChildren();
          setFailed(true);
        }
      }
    };
    // Reflow changes the measured host's height. Wait for the next frame
    // before replacing its contents to avoid a resize notification loop.
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    });
    observer.observe(el);
    void draw();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      el.replaceChildren();
    };
  }, [music]);
  return (
    <figure className="w-full min-w-0 max-w-2xl" aria-label="The rhythm or melody to read">
      <div inert aria-hidden="true" ref={host} data-testid="trial-staff" className="oak-staff text-text" />
      {(!music || failed) && (
        <div className="space-y-2 text-sm text-text-2">
          <p role="status">The staff could not be drawn.{music && " Read the notation in words below."}</p>
          <Button size="sm" onClick={onRetry}>
            Try drawing again
          </Button>
        </div>
      )}
      {music && (
        <figcaption className={failed ? "mt-2 text-left text-sm" : "sr-only"}>{music.text}</figcaption>
      )}
    </figure>
  );
}

const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
// The same visual landmarks a learner can use to recognise a key, without naming the pitch.
const KEY_LANDMARK = [
  "Just left of a group of two black keys.",
  "First in a group of two black keys.",
  "Between the keys in a group of two black keys.",
  "Second in a group of two black keys.",
  "Just right of a group of two black keys.",
  "Just left of a group of three black keys.",
  "First in a group of three black keys.",
  "Between the first and second keys in a group of three black keys.",
  "Middle of a group of three black keys.",
  "Between the second and third keys in a group of three black keys.",
  "Last in a group of three black keys.",
  "Just right of a group of three black keys.",
];

/** Two octaves of keys around `highlight`, the highlighted key filled (keyboard naming trials). */
export function KeyHighlight({ highlight }: { highlight: number }) {
  const startC = Math.floor(highlight / 12) * 12 - (highlight % 12 >= 6 ? 0 : 12);
  const whites: number[] = [];
  for (let m = startC; m < startC + 24; m++) if (WHITE_PCS.includes(m % 12)) whites.push(m);
  const W = 26;
  const H = 96;
  const blackOf = (m: number) => !WHITE_PCS.includes(m % 12);
  const blacks: { m: number; x: number }[] = [];
  whites.forEach((m, i) => {
    if (blackOf(m + 1) && m + 1 < startC + 24) blacks.push({ m: m + 1, x: (i + 1) * W - 8 });
  });
  const whiteIndex = whites.indexOf(highlight);
  const left = whites.filter((m) => m < highlight).length;
  const position =
    whiteIndex >= 0
      ? `White key ${whiteIndex + 1} counting from the left.`
      : `Black key between white keys ${left} and ${left + 1} counting from the left.`;
  return (
    <svg
      viewBox={`0 0 ${whites.length * W} ${H}`}
      className="h-24 w-full max-w-md"
      role="img"
      aria-label={`Keyboard with one highlighted key. ${position} ${KEY_LANDMARK[highlight % 12]}`}
      data-testid="key-highlight"
    >
      {whites.map((m, i) => (
        <rect
          key={m}
          x={i * W + 0.5}
          y={0.5}
          width={W - 1}
          height={H - 1}
          rx={3}
          className={
            m === highlight
              ? "fill-accent stroke-accent"
              : "fill-[#fffdf8] stroke-[#c9bfae] dark:fill-[#e6dfd2]"
          }
        />
      ))}
      {blacks.map((b) => (
        <rect
          key={b.m}
          x={b.x}
          y={0.5}
          width={16}
          height={H * 0.6}
          rx={2}
          className={b.m === highlight ? "fill-accent stroke-accent" : "fill-[#1f1a14] stroke-[#14110e]"}
        />
      ))}
      {/* Mark the selected key by shape as well as colour. */}
      <circle
        cx={whiteIndex >= 0 ? (whiteIndex + 0.5) * W : left * W}
        cy={whiteIndex >= 0 ? H * 0.82 : H * 0.46}
        r={4}
        className="fill-surface stroke-text"
      />
    </svg>
  );
}
