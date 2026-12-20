import { expect, test } from "bun:test";
import { notate, parseNoteList } from "@oak/notation";
import { METERS } from "@oak/theory";
import { staffPosition } from "../drills/fact-music.ts";
import { staffReading } from "./staff-reading.ts";

test("positions count from the bottom and continue on either side of the staff", () => {
  expect(staffPosition("bass", "G2")).toBe("line 1 from the bottom");
  expect(staffPosition("bass", "C4")).toBe("first ledger line above");
  expect(staffPosition("treble", "C4")).toBe("first ledger line below");
  expect(staffPosition("treble", "F5")).toBe("line 5 from the bottom");
  expect(staffPosition("treble", "Bb3")).toBe("space below the first ledger line");
  expect(staffPosition("treble", "A3")).toBe("second ledger line below");
  expect(staffPosition("bass", "D4")).toBe("space above the first ledger line");
  expect(staffPosition("bass", "E4")).toBe("second ledger line above");
});

test("the note map records only printed signs, including a cancelling natural", () => {
  const { abc } = notate({
    meter: METERS["4/4"],
    bars: 1,
    staff: "treble",
    key: { tonic: "C", mode: "major" },
    events: parseNoteList("F4:4 F#4:4 F#4:4 F4:4"),
  });
  expect(abc.abc).toContain("^F");
  expect(abc.idMap.map((e) => e.printedAccidentals?.[0] ?? null)).toEqual([null, 1, null, 0]);
});

test("a signature applies until the printed natural or a new sharp", () => {
  const { score, abc } = notate({
    meter: METERS["4/4"],
    bars: 1,
    staff: "treble",
    key: { tonic: "G", mode: "major" },
    events: parseNoteList("F#4:4 F4:4 F4:4 F#4:4"),
  });
  expect(abc.idMap.map((e) => e.printedAccidentals?.[0] ?? null)).toEqual([null, 0, null, 1]);
  const reading = staffReading(score, abc);
  expect(reading.summary).toContain("1 sharp");
  expect(reading.text).not.toContain("F#");
});

test("a tied note repeats the accidental only when shown at the start of a new page", () => {
  const options = {
    meter: METERS["4/4"],
    staff: "treble" as const,
    key: null,
    events: parseNoteList("Bb4:1~ | Bb4:2 r:2"),
  };
  for (const startBar of [0, 1]) {
    const { score, abc } = notate({ ...options, startBar, bars: 2 - startBar });
    const reading = staffReading(score, abc);
    expect(reading.text).toContain("tied from previous");
    expect(reading.text.match(/flat/g)).toHaveLength(1);
    expect(reading.notes.get(0)?.length).toBe(2 - startBar);
  }
});

test("the nonvisual score retains rests, accidentals and simultaneous notes without naming pitches", () => {
  const { score, abc } = notate({
    meter: METERS["4/4"],
    bars: 1,
    staff: "treble",
    key: { tonic: "C", mode: "major" },
    events: parseNoteList("[E4,G4]:4 r:4 Bb4:4 B4:4"),
  });
  const text = staffReading(score, abc).text;
  expect(text).toContain("line 1 from the bottom and line 2 from the bottom");
  expect(text).toContain("quarter rest");
  expect(text).toContain("flat");
  expect(text).toContain("natural");
  expect(text).not.toMatch(/[A-G][b#]?4|degree|solfege/);
});

test("the reported staff position follows the clef, even for the same pitch", () => {
  for (const staff of ["bass", "treble"] as const) {
    const { score, abc } = notate({
      meter: METERS["4/4"],
      bars: 1,
      staff,
      key: null,
      events: parseNoteList("C4:4. D4:8 C4:2"),
    });
    const text = staffReading(score, abc).text;
    expect(text).toContain(staff === "treble" ? "first ledger line below" : "first ledger line above");
    expect(text).toContain("dotted quarter");
    expect(text).not.toContain("C4");
  }
});
