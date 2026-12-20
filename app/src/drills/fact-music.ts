import type { FactCardDef } from "@oak/api";
import { R } from "@oak/content-kit";
import { notate, parseNoteList } from "@oak/notation";
import { METERS } from "@oak/theory";
import { staffPosition } from "../lib/staff-reading.ts";

export { staffPosition };

const VALUE: Record<string, string> = {
  "1": "whole",
  "1.": "dotted whole",
  "2": "half",
  "2.": "dotted half",
  "2t": "triplet half",
  "4": "quarter",
  "4.": "dotted quarter",
  "4t": "triplet quarter",
  "8": "eighth",
  "8.": "dotted eighth",
  "8t": "triplet eighth",
  "16": "sixteenth",
  "16.": "dotted sixteenth",
  "16t": "triplet sixteenth",
};
export function factMusic(card: FactCardDef) {
  const staff = card.prompt.staff;
  const example = card.example;
  const rhythm = example?.score;
  if (!staff && !rhythm) return null;
  const text = rhythm ?? staff?.notes.map((n) => `${n}:1`).join(" ") ?? "";
  const meter = METERS[example?.meter ?? "4/4"];
  const events = parseNoteList(text, { meter });
  const clef = staff?.clef ?? "treble";
  const bars = example?.bars ?? staff?.notes.length ?? 1;
  const abc = notate({ events, meter, key: staff?.key ?? null, bars, staff: clef }).abc;
  const description = rhythm
    ? `${meter.id}. ${text
        .split(" ")
        .map((t) => {
          const [pitch, value] = t.split(":");
          const label = VALUE[value ?? ""] ?? value ?? "";
          return pitch === "r" ? `${label} rest` : `${pitch} ${label}`;
        })
        .join(", ")}`
    : `${clef} clef, ${staff?.notes.map((n) => staffPosition(clef, n)).join(", ")}`;
  const spans = events.map((e) => ({
    n: abc.byEvent.get(e.id),
    from: R.toNum(e.onset),
    to: R.toNum(R.add(e.onset, e.dur)),
  }));
  return {
    abc: abc.abc,
    description,
    rhythm: !!rhythm,
    sounding: (cycle: number) =>
      spans.flatMap((s) => (s.n !== undefined && s.from <= cycle && s.to > cycle ? [s.n] : [])),
  };
}
