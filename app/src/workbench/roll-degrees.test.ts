import { expect, test } from "bun:test";
import { METERS } from "@oak/theory";
import { formSectionsOf } from "../lib/form-view.ts";
import { compactKeyName } from "./KeyRibbon.tsx";
import { pitchLabel, rowLabel } from "./music.ts";
import {
  beatGridLabelSlot,
  chordDegrees,
  defaultGutter,
  degreeLine,
  fitGutterLabel,
  followBarsFor,
  GUTTER_LEFT_PAD,
  GUTTER_RIGHT_PAD,
  layoutRoll,
  pitchHeightCap,
  placeAboveNoteLabel,
  placeBassRolePill,
  placeFallbackNoteLabel,
  placeGutterLabel,
  placeTagBadge,
  placeTensionBadge,
  placeVoicingLabel,
  type RollRect,
  rollFocusScrollTop,
  rowHeight,
  visiblePitchGutterRows,
  voicingBadgeText,
} from "./roll-layout.ts";
import { compactChordScale, compactTwoFiveLabel, densityDisplay } from "./TrackStrips.tsx";

const melody = (midi: number, track = "mel") => ({
  track,
  band: false,
  bar: 1,
  beatLabel: "1",
  label: pitchLabel(midi, { tonic: "C", mode: "major" }),
});
const events = new Map([
  ["first", melody(60)],
  ["second", melody(63)],
  ["band", { ...melody(60, "band.keys"), band: true }],
]);
const note = (id: string, x: number, w = 40): RollRect => ({ id, kind: "note", x, y: 40, w, h: 8 });

test("chord labels follow pitch order in each stack and preserve accidentals without naming the backing", () => {
  const chord = [67, 60, 63].map((midi, i) => ({ ...note(String(i), 44, 95), y: 120 - (midi - 60) * 10 }));
  const map = new Map([
    ...[67, 60, 63].map((midi, i) => [String(i), { ...melody(midi, "chords"), onset: 0 }] as const),
    ["band", { ...melody(48, "band.bass"), band: true, onset: 0 }] as const,
  ]);
  const labels = chordDegrees([...chord, note("band", 44)], map);
  expect(labels?.track).toBe("chords");
  expect(labels?.stacks[0]?.notes.map((n) => n.degree)).toEqual(["1", "♭3", "5"]);
  expect(labels?.stacks[0]?.notes.map((n) => n.y)).toEqual([124, 94, 54]);
  expect(
    chordDegrees(
      chord.map((n) => ({ ...n, w: 12 })),
      map,
    ),
  ).toBeNull();
  expect(
    chordDegrees(
      chord.map((n) => ({ ...n, y: 90 })),
      map,
    ),
  ).toBeNull();
  expect(chordDegrees(chord.slice(0, 1), map)).toBeNull();
  map.set("2", { ...melody(63, "keys"), onset: 0 });
  expect(chordDegrees(chord, map)).toBeNull();
});

test("shared rows in a changing key label pitches without implying the first key everywhere", () => {
  const opts = { width: 440, meter: METERS["4/4"], bars: 2, key: { tonic: "C", mode: "major" } } as const;
  const notes = [
    { id: "c", onset: 0, end: 1, midi: 60, track: "mel" },
    { id: "f", onset: 1, end: 1.5, midi: 66, track: "mel", pitchName: "F♯4" },
    { id: "sharp", onset: 1.5, end: 2, midi: 61, track: "mel", pitchName: "C♯4" },
  ];
  const options = { ...opts, keyChanges: true };
  const pitch = layoutRoll(notes, { ...options, labels: "degree" }).pitch;
  expect(pitch?.rows.find((r) => r.midi === 66)?.label).toBe("F♯4");
  expect(pitch?.rows.find((r) => r.midi === 61)?.label).toBe("C♯4");
  expect(pitch?.rows.every((r) => r.inKey && !r.tonic)).toBe(true);
  const hidden = layoutRoll(notes, { ...options, labels: "none" });
  expect(hidden.pitch?.rows.every((r) => r.label === "")).toBe(true);
  const single = layoutRoll(notes, { ...opts, labels: "degree" });
  expect(single.pitch?.rows.find((r) => r.midi === 60)).toMatchObject({ label: "1", tonic: true });
  expect(single.pitch?.rows.find((r) => r.midi === 66)?.inKey).toBe(false);
  expect(single.rects).toEqual(hidden.rects);
});

test("melody degrees stay on the note time axis, keep accidentals and skip overlapping backing notes", () => {
  const cells = degreeLine([note("first", 44), note("band", 44), note("second", 183)], events);
  expect(cells?.track).toBe("mel");
  expect(cells?.cells).toMatchObject([
    { id: "first", degree: "1", x: 44, w: 40 },
    { id: "second", degree: "♭3", x: 183, w: 40 },
  ]);
});

test("six bars at laptop sidebar width can still show a full-size single digit", () => {
  const width = (375 - 44) / 24 - 1;
  expect(degreeLine([note("first", 44, width)], events)?.cells).toHaveLength(1);
  expect(degreeLine([note("second", 44, width)], events)).toBeNull();
});

test("paired labels follow the same melody, grouping by bar only if the syllables would collide", () => {
  const wide = degreeLine([note("first", 44), note("band", 44), note("second", 104)], events, true);
  expect(wide?.grouped).toBe(false);
  expect(wide?.cells).toMatchObject([
    { degree: "1", syllable: "do" },
    { degree: "♭3", syllable: "me" },
  ]);
  const narrow = degreeLine([note("first", 44, 9), note("second", 54, 9)], events, true);
  expect(narrow?.grouped).toBe(true);
  expect(narrow?.cells.map((c) => c.id)).toEqual(["first", "second"]);
  expect(degreeLine([note("first", 44), note("second", 44)], events, true)).toBeNull();
  expect(degreeLine([note("band", 44)], events, true)).toBeNull();
});

test("multiple parts, chord tones, unlabelled notes and dense passages retain their ordinary roll", () => {
  const parts = new Map([...events, ["bass", melody(48, "bass")] as const]);
  expect(degreeLine([note("first", 44), note("bass", 130)], parts)).toBeNull();
  expect(degreeLine([note("first", 44), note("second", 44)], events)).toBeNull();
  expect(degreeLine([note("first", 44, 10), note("second", 56)], events)).toBeNull();
  expect(degreeLine([note("second", 44, 15)], events)).toBeNull();
  expect(degreeLine([note("band", 44)], events)).toBeNull();
  expect(degreeLine([note("first", 44)], new Map([["first", { ...melody(60), label: null }]]))).toBeNull();
});

test("paired degree+solfege labels group by bar for 3-letter syllables in tight bars and skip colliding above-note labels", () => {
  const solEvents = new Map([
    ["g", melody(67)],
    ["c", melody(60)],
  ]);
  // "sol" needs > 26px so a 26px bar cell groups by bar rather than colliding with its neighbor.
  const tight = degreeLine([note("g", 44, 26), note("c", 70, 26)], solEvents, true);
  expect(tight?.grouped).toBe(true);

  const measure = (text: string) => text.length * 6;
  const r1: RollRect = { id: "a", kind: "note", x: 50, y: 40, w: 12, h: 7 };
  const r2: RollRect = { id: "b", kind: "note", x: 64, y: 40, w: 12, h: 7 };
  const placed: { x: number; y: number; right: number; bottom: number }[] = [];
  const first = placeAboveNoteLabel("5 sol", r1, measure, placed, [r1, r2], 18);
  expect(first?.text).toBe("5 sol");
  if (first) placed.push(first.box);
  // r2 starts at x=64, while "5 sol" from x=51 extends to 81 -> collides with r1's label and is skipped.
  expect(placeAboveNoteLabel("1 do", r2, measure, placed, [r1, r2], 18)).toBeNull();
  // When a note sits just above r1's right side, full "5 sol" collides with it, so it falls back to "5".
  const aboveRight: RollRect = { id: "hi", kind: "note", x: 62, y: 31, w: 20, h: 7 };
  const fallback = placeAboveNoteLabel("5 sol", r1, measure, [], [r1, aboveRight], 18);
  expect(fallback?.text).toBe("5");
});

test("placeFallbackNoteLabel draws blocked chord-tone labels inside the bar or beside it", () => {
  const measure = (text: string) => text.length * 6;
  // Fm9: G4 (y=40, h=8) directly below Ab4 (y=30, h=8) at the same onset.
  const ab4: RollRect = { id: "ab4", kind: "note", x: 100, y: 30, w: 120, h: 8 };
  const g4: RollRect = { id: "g4", kind: "note", x: 100, y: 40, w: 120, h: 8 };
  expect(placeAboveNoteLabel("G4", g4, measure, [], [ab4, g4], 18)).toBeNull();
  const inside = placeFallbackNoteLabel("G4", g4, measure, [], [ab4, g4], 44, 400);
  expect(inside).not.toBeNull();
  expect(inside?.inside).toBe(true);
  expect(inside?.text).toBe("G4");

  // Narrow note bar where label doesn't fit inside: falls back to right margin.
  const narrowG4: RollRect = { id: "g4n", kind: "note", x: 100, y: 40, w: 10, h: 8 };
  const beside = placeFallbackNoteLabel("G4", narrowG4, measure, [], [ab4, narrowG4], 44, 400);
  expect(beside).not.toBeNull();
  expect(beside?.inside).toBe(false);
  expect(beside?.x).toBe(113);
});

test("placeVoicingLabel offsets dictionary voicing past C5's above-note label instead of covering it", () => {
  const c5Rect: RollRect = { id: "c5", kind: "note", x: 44, y: 39, w: 200, h: 8 };
  const c5Label = { x: 45, y: 29, right: 57, bottom: 38.5 };
  // yRow = 36, lifted = 26 -> lifted - rulerHeight(18) = 8 < 10 so liftedOk is false.
  const placed = placeVoicingLabel(44, 90, 36, true, 18, 400, [c5Rect], [c5Label]);
  expect(placed).not.toBeNull();
  expect(placed?.y).toBe(36);
  expect(placed?.x).toBe(c5Label.right + 6);
  // If no room to shift right, skip rather than covering C5.
  expect(placeVoicingLabel(44, 90, 36, true, 18, 120, [c5Rect], [c5Label])).toBeNull();
});

test("rollFocusScrollTop centers overflowing rolls on focusTrack (pitched or drums) or highest non-bass track", () => {
  const events = [
    { id: "m1", onset: 0, end: 1, midi: 72, track: "mel" },
    { id: "c1", onset: 0, end: 1, midi: 60, track: "chords" },
    { id: "c2", onset: 0, end: 1, midi: 64, track: "chords" },
    { id: "b1", onset: 0, end: 1, midi: 28, track: "bass" },
    { id: "b2", onset: 0.5, end: 1, midi: 36, track: "bass" },
    { id: "k1", onset: 0, end: 0.25, midi: null, s: "bd", track: "kick" },
    { id: "h1", onset: 0.25, end: 0.5, midi: null, s: "hh", track: "hats" },
  ];
  const layout = layoutRoll(events, {
    width: 500,
    meter: METERS["4/4"],
    key: { tonic: "C", mode: "major" },
    bars: 1,
  });
  // Without focusTrack, prefers centering the highest non-bass pitched track (mel) near the top.
  const auto = rollFocusScrollTop(layout, events, 220, 620, 24, null);
  expect(auto).toBe(0);
  // Focusing bass explicitly scrolls down to center bass.
  const bassTop = rollFocusScrollTop(layout, events, 220, 620, 24, "bass");
  expect(bassTop).not.toBeNull();
  expect(bassTop as number).toBeGreaterThan(200);
  // Focusing a drum track scrolls down to center its drum lane.
  const kickTop = rollFocusScrollTop(layout, events, 220, 620, 24, "kick");
  expect(kickTop).not.toBeNull();
  expect(kickTop as number).toBeGreaterThan(300);
  // Drum-only layout (no pitch section) also scrolls when overflowing.
  const drumOnly = [
    { id: "d1", onset: 0, end: 0.25, midi: null, s: "bd", track: "kick" },
    { id: "d2", onset: 0.25, end: 0.5, midi: null, s: "sd", track: "snare" },
  ];
  const drumLayout = layoutRoll(drumOnly, { width: 500, meter: METERS["4/4"], key: null, bars: 1 });
  expect(drumLayout.pitch).toBeNull();
  expect(rollFocusScrollTop(drumLayout, drumOnly, 20, 120, 0, "kick")).not.toBeNull();
  // No overflow -> null.
  expect(rollFocusScrollTop(layout, events, 700, 620, 24, null)).toBeNull();
});

test("drum/sample lanes keep at least 14px row height so long sample labels never collide vertically", () => {
  const events = [
    { id: "d1", onset: 0, end: 1, midi: null, s: "brkboombap", track: "drums" },
    { id: "d2", onset: 1, end: 2, midi: null, s: "brkjungle", track: "drums" },
  ];
  const def = layoutRoll(events, { width: 500, meter: METERS["4/4"], key: null, bars: 2 });
  expect(def.drums?.laneH).toBeGreaterThanOrEqual(14);
  const clamped = layoutRoll(events, {
    width: 500,
    meter: METERS["4/4"],
    key: null,
    bars: 2,
    laneHeight: 10,
  });
  expect(clamped.drums?.laneH).toBe(14);
  const [l0, l1] = clamped.drums?.lanes ?? [];
  expect((l1?.y ?? 0) - (l0?.y ?? 0)).toBeGreaterThanOrEqual(14);
  // Long drum/sample labels truncate cleanly with an ellipsis and keep clear of the bar 1 axis line.
  const measureMono = (s: string) => s.length * 6;
  const maxLabelW = Math.max(8, def.gutter - GUTTER_LEFT_PAD - GUTTER_RIGHT_PAD);
  const fitted = fitGutterLabel("brkboombap", maxLabelW, measureMono);
  expect(fitted.endsWith("…")).toBe(true);
  expect(GUTTER_LEFT_PAD + measureMono(fitted)).toBeLessThanOrEqual(def.gutter - GUTTER_RIGHT_PAD);
  expect(fitGutterLabel("bd", maxLabelW, measureMono)).toBe("bd");
  expect(fitGutterLabel("1 do", maxLabelW, measureMono)).toBe("1 do");
});

test("placeTensionBadge keeps avoid tension inside its own bar and shortens when narrow (U12.L05 S7)", () => {
  const measure = (s: string) => s.length * 5.5;
  // 16-bar roll (~46px bar): "avoid 11" (48px) shortens to "av 11" (31.5px) and stays inside [200, 246].
  const narrow = placeTensionBadge({ x: 230, w: 14 }, "11", true, measure, 200, 246);
  expect(narrow).not.toBeNull();
  expect(narrow?.text).toBe("av 11");
  expect(narrow?.x).toBeGreaterThanOrEqual(200);
  expect((narrow?.x ?? 0) + (narrow?.w ?? 0)).toBeLessThanOrEqual(246);
  // Wide bar (100px): keeps full "avoid 11" and clamps inside the bar even for a beat-4 note.
  const wide = placeTensionBadge({ x: 280, w: 18 }, "11", true, measure, 200, 300);
  expect(wide).not.toBeNull();
  expect(wide?.text).toBe("avoid 11");
  expect((wide?.x ?? 0) + (wide?.w ?? 0)).toBeLessThanOrEqual(300);
});

test("voicingBadgeText & placeVoicingLabel avoid 'dict' jargon and keep voicing labels within bar bounds", () => {
  const measure = (s: string) => s.length * 5.5;
  expect(voicingBadgeText("dictionary voicing", 120, measure)).toBe("dictionary voicing");
  expect(voicingBadgeText("dictionary voicing", 80, measure)).toBe("auto voicing");
  expect(voicingBadgeText("dictionary voicing", 46, measure)).toBe("");
  expect(voicingBadgeText("drop-2", 46, measure)).toBe("drop-2");

  // Constrained to Bar 1 [44, 124]: "auto voicing" (70px) stays strictly inside Bar 1 and clear of top chord tone.
  const topNote: RollRect = { id: "top", kind: "note", x: 44, y: 40, w: 60, h: 8 };
  const placed = placeVoicingLabel(44, measure("auto voicing"), 37, true, 18, 400, [topNote], [], 124, 44);
  expect(placed).not.toBeNull();
  expect((placed?.x ?? 0) + measure("auto voicing") + 4).toBeLessThanOrEqual(124);
  expect(placed?.y).toBeLessThanOrEqual(topNote.y - 2);
});

test("compactChordScale, compactKeyName, and densityDisplay prevent awkward truncation in narrow bars", () => {
  // Chord scales: clean musical abbreviations, never "Aeolian (natu.." or "Mixol.."
  expect(compactChordScale("Aeolian (natural minor)", "aeolian", 60)).toBe("Aeolian");
  expect(compactChordScale("Aeolian (natural minor)", "aeolian", 44)).toBe("Aeo.");
  expect(compactChordScale("Mixolydian", "mixolydian", 62)).toBe("Mixolyd.");
  expect(compactChordScale("Mixolydian", "mixolydian", 44)).toBe("Mix.");
  expect(compactChordScale("Ionian (major)", "ionian", 50)).toBe("Ionian");
  expect(compactChordScale("Ionian (major)", "ionian", 38)).toBe("Ion.");
  expect(compactChordScale("Dorian", "dorian", 38)).toBe("Dor.");

  // KeyRibbon: "A harmonic minor" -> "A harm. min" instead of "A harm..."
  expect(compactKeyName("A harmonic minor", 76, false)).toBe("A harm. min");
  expect(compactKeyName("A harmonic minor", 52, false)).toBe("A harm.");
  expect(compactKeyName("A harmonic minor", 25, false)).toBe("Am");
  expect(compactKeyName("C major", 200, true)).toBe("C major");
  expect(compactKeyName("C major", 80, false)).toBe("C");

  // DensityStrip: narrow 1-bar Break stacks cleanly instead of clipping "8.0/bar · 1 part" to "8.0/bar"
  expect(densityDisplay({ onsetsPerBar: 8, parts: 1 }, 120)).toEqual({
    lines: ["8.0/bar · 1 part"],
    stacked: false,
  });
  expect(densityDisplay({ onsetsPerBar: 8, parts: 1 }, 74)).toEqual({
    lines: ["8/bar · 1p"],
    stacked: false,
  });
  expect(densityDisplay({ onsetsPerBar: 8, parts: 1 }, 46)).toEqual({
    lines: ["8/bar", "1 part"],
    stacked: true,
  });
  expect(densityDisplay({ onsetsPerBar: 8, parts: 1 }, 34)).toEqual({
    lines: ["8/bar", "1p"],
    stacked: true,
  });
});

test("placeTagBadge and placeTensionBadge avoid placed boxes and note rectangles, and placeFallbackNoteLabel reserves guide-tone space", () => {
  const measure = (s: string) => s.length * 5.5;
  const r: RollRect = { id: "n1", kind: "note", x: 100, y: 60, w: 28, h: 10 };
  const placed: { x: number; y: number; right: number; bottom: number }[] = [];

  const tag1 = placeTagBadge(r, "3", measure, placed, [r], 18, 44, 400);
  expect(tag1).not.toBeNull();
  if (tag1) placed.push(tag1.box);

  // Second badge on the same note stacks cleanly above tag1 instead of detaching across beats.
  const tag2 = placeTagBadge(r, "b", measure, placed, [r], 18, 44, 400);
  expect(tag2).not.toBeNull();
  if (tag1 && tag2) {
    const overlaps =
      tag2.box.x < tag1.box.right &&
      tag2.box.right > tag1.box.x &&
      tag2.box.y < tag1.box.bottom &&
      tag2.box.bottom > tag1.box.y;
    expect(overlaps).toBe(false);
    // Tethered horizontally to r.
    expect(tag2.x).toBeLessThanOrEqual(r.x + r.w);
    expect(tag2.x + tag2.w).toBeGreaterThanOrEqual(r.x);
    placed.push(tag2.box);
  }

  // Tension badge also dodges registered boxes in `placed` while staying tethered to `r`.
  const tension = placeTensionBadge(r, "9", false, measure, 80, 200, placed, [r], 18);
  expect(tension).not.toBeNull();
  if (tension && tag1) {
    const overlapsTag1 =
      tension.box.x < tag1.box.right &&
      tension.box.right > tag1.box.x &&
      tension.box.y < tag1.box.bottom &&
      tension.box.bottom > tag1.box.y;
    expect(overlapsTag1).toBe(false);
    expect(tension.x).toBeLessThanOrEqual(r.x + r.w);
    expect(tension.x + tension.w).toBeGreaterThanOrEqual(r.x);
  }

  // Stacking priority: "avoid 11" stacks directly above "pass" over F4 on tier 2 rather than sliding across beats!
  const f4: RollRect = { id: "f4", kind: "note", x: 140, y: 70, w: 22, h: 9 };
  const passBadge = placeTagBadge(f4, "pass", measure, [], [f4], 18, 44, 400);
  expect(passBadge).not.toBeNull();
  const avoidStacked = placeTensionBadge(
    f4,
    "11",
    true,
    measure,
    80,
    300,
    passBadge ? [passBadge.box] : [],
    [f4],
    18,
  );
  expect(avoidStacked).not.toBeNull();
  expect(avoidStacked?.text).toBe("avoid 11");
  expect(avoidStacked?.x).toBe(f4.x);
  expect(avoidStacked?.y).toBe(f4.y - 14);

  // When both vertical tiers over a narrow note are blocked, tension badge stays tethered or omits rather than detaching across beats.
  const blockerNote: RollRect = { id: "g4", kind: "note", x: 135, y: 46, w: 60, h: 10 };
  const blocked = placeTensionBadge(
    f4,
    "11",
    true,
    measure,
    80,
    300,
    passBadge ? [passBadge.box] : [],
    [f4, blockerNote],
    18,
  );
  if (blocked) {
    expect(blocked.x).toBeLessThanOrEqual(f4.x + f4.w);
    expect(blocked.x + blocked.w).toBeGreaterThanOrEqual(f4.x);
  }

  // Guide-tone mark reserves 14px on the right so fallback text stays inside or moves out cleanly.
  const narrowRect: RollRect = { id: "g1", kind: "note", x: 60, y: 50, w: 26, h: 12 };
  const withoutReserve = placeFallbackNoteLabel("♭3", narrowRect, measure, [], [narrowRect], 44, 400, 0);
  const withReserve = placeFallbackNoteLabel("♭3", narrowRect, measure, [], [narrowRect], 44, 400, 14);
  expect(withoutReserve?.inside).toBe(true);
  expect(withReserve?.inside).toBe(false);
});

test("layoutRoll widens gutter to 60px for degree+solfege and keeps accidental labels strictly inside [2, gutter - 6]", () => {
  const key = { tonic: "C", mode: "major" } as const;
  const evs = [{ id: "e1", track: "mel", onset: 0, end: 0.5, midi: 66, s: "piano" }];
  const degSol = layoutRoll(evs, {
    width: 400,
    bars: 1,
    meter: METERS["4/4"],
    labels: "degree+solfege",
    key,
  });
  const solOnly = layoutRoll(evs, {
    width: 400,
    bars: 1,
    meter: METERS["4/4"],
    labels: "solfege",
    key,
  });
  expect(degSol.gutter).toBe(60);
  expect(defaultGutter("degree+solfege")).toBe(60);
  expect(solOnly.gutter).toBe(44);
  expect(rowLabel(66, key, "solfege", true)).toBe("fi");
  expect(rowLabel(66, key, "degree+solfege", true)).toBe("♯4 fi");

  // Even with wide accidental fallback glyphs (10px accidental + 6px/char) and a 3px left overhang,
  // every chromatic degree+solfege label fits untruncated strictly inside [2, gutter - 6].
  const measureWide = (s: string) => ({
    width: [...s].reduce((w, ch) => w + (ch === "♯" || ch === "♭" ? 10 : 6.2), 0),
    leftOverhang: s.startsWith("♯") || s.startsWith("♭") ? 3 : 0,
  });
  for (const label of ["♭7 te", "♯4 fi", "♭3 me", "♭2 ra", "♭6 le", "5 sol"]) {
    const placed = placeGutterLabel(label, degSol.gutter, measureWide);
    expect(placed).not.toBeNull();
    expect(placed?.text).toBe(label);
    expect(placed?.inkLeft).toBeGreaterThanOrEqual(2);
    expect(placed?.inkLeft).toBeGreaterThanOrEqual(GUTTER_LEFT_PAD);
    expect(placed?.inkRight).toBeLessThanOrEqual(degSol.gutter - 6);
  }
});

test("followBarsFor scales page width from peak whole-piece chord density and compactTwoFiveLabel avoids garbled truncation", () => {
  // Sparse 1-chord/bar piece keeps the standard 16-bar page.
  const onePerBar = Array.from({ length: 16 }, (_, i) => ({ from: i, to: i + 1 }));
  expect(followBarsFor(onePerBar, 16, 700)).toBe(16);

  // Dense half-bar changes only in bars 17–24 (bridge!) still tighten the whole piece's page width.
  const withDenseBridge = [
    ...Array.from({ length: 16 }, (_, i) => ({ from: i, to: i + 1 })),
    ...Array.from({ length: 16 }, (_, i) => ({ from: 16 + i * 0.5, to: 16 + (i + 1) * 0.5 })),
  ];
  // Half-width pane (~384px plot): 384 / (2 * 48) = 4 bars per page.
  expect(followBarsFor(withDenseBridge, 32, 384)).toBe(4);
  // Full-width pane (~768px plot): 768 / (2 * 48) = 8 bars per page.
  expect(followBarsFor(withDenseBridge, 32, 768)).toBe(8);

  expect(compactTwoFiveLabel("ii–V → C major", 140)).toBe("ii–V → C major");
  expect(compactTwoFiveLabel("ii–V → B♭ major", 72)).toBe("ii–V → B♭");
  expect(compactTwoFiveLabel("ii–V → B♭ major", 54)).toBe("ii–V→B♭");
  expect(compactTwoFiveLabel("ii–V → B♭ major", 40)).toBe("ii–V");
});

test("formSectionsOf formats single-letter section numbers without a space (A3, not A 3) while keeping Chorus 2", () => {
  const mk = (tag: string, label: string, startBar: number) => ({
    tag,
    label,
    startBar,
    bars: 8,
    tracks: ["chords"],
    features: { energy: 0.5, density: 4, register: 60 },
  });
  const sections = formSectionsOf({
    kind: "sections",
    sections: [
      mk("a1", "a", 0),
      mk("a2", "a", 8),
      mk("bridge", "bridge", 16),
      mk("a3", "a", 24),
      mk("chorus2", "chorus", 32),
    ],
  } as never);
  expect(sections.map((s) => s.text)).toEqual(["A1", "A2", "Bridge", "A3", "Chorus 2"]);
});

test("J4.L03 drum layout keeps rd and hh in distinct non-overlapping lanes", () => {
  const events = [
    { id: "r1", track: "drums", onset: 0, end: 0.25, midi: null, s: "rd", drum: "ride" as const },
    { id: "h1", track: "hats", onset: 0.25, end: 0.5, midi: null, s: "hh", drum: "hatClosed" as const },
  ];
  const layout = layoutRoll(events, { width: 400, bars: 1, meter: METERS["4/4"], labels: "note", key: null });
  const rdLane = layout.drums?.lanes.find((l) => l.sound === "rd");
  const hhLane = layout.drums?.lanes.find((l) => l.sound === "hh");
  const rdRect = layout.rects.find((r) => r.id === "r1");
  const hhRect = layout.rects.find((r) => r.id === "h1");
  expect(rdLane).toBeDefined();
  expect(hhLane).toBeDefined();
  expect(rdLane?.y).not.toBe(hhLane?.y);
  expect(rdRect?.y).not.toBe(hhRect?.y);
});

test("beatGridLabelSlot uses actual inter-line span so partial-bar triplets never overlap (J5.L02 S3)", () => {
  // 4/4 bar with triplets only on beat 2: 6 lines, so average gap at 120px/bar is 20px,
  // but actual triplet span is 120 / 12 = 10px (< 13px threshold).
  const lines = [
    { at: 0, level: "beat" as const, label: "1" },
    { at: 0.25, level: "beat" as const, label: "2" },
    { at: 0.25 + 1 / 12, level: "sub" as const, label: "trip" },
    { at: 0.25 + 2 / 12, level: "sub" as const, label: "let" },
    { at: 0.5, level: "beat" as const, label: "3" },
    { at: 0.75, level: "beat" as const, label: "4" },
  ];
  // Narrow bar (120px): "trip" and "let" are suppressed instead of overlapping into "triplet3".
  expect(beatGridLabelSlot(lines, 0, 120, 4)).toEqual({ show: true, maxWidth: 27 });
  expect(beatGridLabelSlot(lines, 1, 120, 4)).toEqual({ show: true, maxWidth: 27 });
  expect(beatGridLabelSlot(lines, 2, 120, 4).show).toBe(false);
  expect(beatGridLabelSlot(lines, 3, 120, 4).show).toBe(false);
  expect(beatGridLabelSlot(lines, 4, 120, 4)).toEqual({ show: true, maxWidth: 27 });

  // Wide bar (200px): triplet span is 16.67px >= 13px, so every label shows with maxWidth strictly < span.
  for (let i = 0; i < lines.length; i++) {
    const slot = beatGridLabelSlot(lines, i, 200, 4);
    expect(slot.show).toBe(true);
    const nextAt = i + 1 < lines.length ? (lines[i + 1]?.at ?? 1) : 1;
    const span = (nextAt - (lines[i]?.at ?? 0)) * 200;
    expect(slot.maxWidth).toBeLessThanOrEqual(span - 3 + 1e-6);
  }
});

test("layoutRoll compacts tall multi-octave rolls within maxPitchHeight so Db2 bass stays visible (J5.L01 S3)", () => {
  // J5.L01 S3: chords F4 (65), B4 (71) over bass G2 (43), Db2 (37) -> 39 rows (B1..C#5).
  const shared = [
    { id: "c1", onset: 0, end: 1, midi: 65, track: "chords" },
    { id: "c2", onset: 0, end: 1, midi: 71, track: "chords" },
    { id: "b1", onset: 0, end: 1, midi: 43, track: "bass" },
    { id: "b2", onset: 1, end: 2, midi: 37, track: "bass" },
  ];
  expect(rowHeight(39, 180)).toBe(10);
  expect(rowHeight(39, 180, 312)).toBe(8);
  expect(rowHeight(24, 180, 312)).toBe(10);
  const compact = layoutRoll(shared, {
    width: 600,
    meter: METERS["4/4"],
    key: { tonic: "C", mode: "major" },
    bars: 2,
    labels: "note",
    maxPitchHeight: 312,
  });
  expect(compact.pitch?.rowH).toBe(8);
  expect(compact.height).toBeLessThanOrEqual(336);
  const db2 = compact.rects.find((r) => r.id === "b2");
  expect(db2).toBeDefined();
  expect((db2?.y ?? 0) + (db2?.h ?? 0)).toBeLessThan(compact.height);
});

test("layoutRoll widens drum gutter up to 68px so impact/crackle/riser render untruncated (A1.L05 S7)", () => {
  const measureMono = (s: string) => ({ width: s.length * 6, leftOverhang: 0 });
  const fx = [
    { id: "k", onset: 0, end: 0.25, midi: null, s: "bd", track: "kick" },
    { id: "i", onset: 0.5, end: 1, midi: null, s: "impact", track: "fx" },
    { id: "c", onset: 1, end: 2, midi: null, s: "crackle", track: "fx" },
    { id: "r", onset: 1.5, end: 2, midi: null, s: "riser", track: "fx" },
  ];
  const l = layoutRoll(fx, { width: 500, meter: METERS["4/4"], key: null, bars: 2 });
  expect(l.gutter).toBeGreaterThan(44);
  expect(l.gutter).toBeLessThanOrEqual(68);
  for (const sound of ["impact", "crackle", "riser"]) {
    const placed = placeGutterLabel(sound, l.gutter, measureMono);
    expect(placed?.text).toBe(sound);
  }
  // Ordinary short drum kits keep the standard 44px gutter.
  const kit = [
    { id: "k", onset: 0, end: 0.25, midi: null, s: "bd", track: "kick" },
    { id: "s", onset: 0.25, end: 0.5, midi: null, s: "sd", track: "snare" },
    { id: "h", onset: 0.5, end: 0.75, midi: null, s: "hh", track: "hats" },
  ];
  expect(layoutRoll(kit, { width: 500, meter: METERS["4/4"], key: null, bars: 1 }).gutter).toBe(44);
});

test("visiblePitchGutterRows keeps narrow spans intact and prevents vertical overlap on 3-octave spans", () => {
  // Narrow 1-octave span (rowH >= 12): every labelled row is shown unchanged.
  const narrow = layoutRoll(
    [
      { id: "a", onset: 0, end: 0.5, midi: 60, track: "mel" },
      { id: "b", onset: 0.5, end: 1, midi: 72, track: "mel" },
    ],
    {
      width: 600,
      meter: METERS["4/4"],
      key: { tonic: "C", mode: "major" },
      bars: 1,
      pitchHeight: 220,
      maxPitchHeight: 312,
    },
  );
  const narrowPitch = narrow.pitch;
  expect(narrowPitch).not.toBeNull();
  if (!narrowPitch) throw new Error("expected pitch rows");
  expect(narrowPitch.rowH).toBeGreaterThanOrEqual(12);
  const narrowVisible = visiblePitchGutterRows(narrowPitch.rows, narrowPitch.rowH, true);
  expect(narrowVisible.size).toBe(narrowPitch.rows.filter((r) => Boolean(r.label)).length);

  // Wide 3-octave span (U15.L03 / U17.L02 / J5.L02): rowH shrinks below 12px, so labels thin cleanly.
  for (const [lo, hi, key] of [
    [45, 81, { tonic: "C", mode: "major" as const }],
    [40, 79, { tonic: "B", mode: "major" as const }], // tonic B adjacent to octave C (1 semitone apart)
    [42, 84, null], // keyChanges / chromatic note names
  ] as const) {
    const wide = layoutRoll(
      [
        { id: "lo", onset: 0, end: 0.5, midi: lo, track: "mel" },
        { id: "hi", onset: 0.5, end: 1, midi: hi, track: "mel" },
      ],
      {
        width: 600,
        meter: METERS["4/4"],
        key,
        labels: key ? "degree" : "note",
        bars: 1,
        pitchHeight: 180,
        maxPitchHeight: 312,
      },
    );
    const pitch = wide.pitch;
    if (!pitch) throw new Error("expected wide pitch rows");
    expect(pitch.rowH).toBeLessThan(12);
    const vis = visiblePitchGutterRows(pitch.rows, pitch.rowH, Boolean(key));
    expect(vis.size).toBeGreaterThan(0);
    // Every pair of drawn labels has >= 12px center-to-center spacing (no vertical collision).
    const ys = [...vis].sort((a, b) => a - b).map((i) => (pitch.rows[i]?.y ?? 0) + pitch.rowH / 2);
    for (let i = 1; i < ys.length; i++) {
      expect((ys[i] ?? 0) - (ys[i - 1] ?? 0)).toBeGreaterThanOrEqual(12);
    }
    // Every tonic row (when a key is active) is prioritized and drawn.
    for (let i = 0; i < pitch.rows.length; i++) {
      if (pitch.rows[i]?.tonic) expect(vis.has(i)).toBe(true);
    }
  }
});

test("placeBassRolePill avoids clamping upward onto its own note rect or colliding with degree labels", () => {
  const pillW = 12;
  // Normal bass note with room underneath: placed cleanly below the note.
  const midBass: RollRect = { id: "b1", kind: "note", x: 100, y: 120, w: 40, h: 10 };
  const below = placeBassRolePill(midBass, pillW, 180, [], [midBass], 18, 44, 400);
  expect(below).not.toBeNull();
  expect(below?.inside).toBe(false);
  expect(below?.y).toBe(midBass.y + midBass.h + 7);

  // Bottom-row wide bass note (r.y + r.h + 13 > pitchBottom): places cleanly inside the right edge, leaving >= 18px on left.
  const bottomWide: RollRect = { id: "b2", kind: "note", x: 100, y: 168, w: 50, h: 10 };
  const inside = placeBassRolePill(bottomWide, pillW, 180, [], [bottomWide], 18, 44, 400);
  expect(inside).not.toBeNull();
  expect(inside?.inside).toBe(true);
  expect(inside?.x).toBeGreaterThanOrEqual(bottomWide.x + 18);

  // Bottom-row narrow bass note: never clamps onto itself; routes above without colliding with placed degree labels.
  const bottomNarrow: RollRect = { id: "b3", kind: "note", x: 100, y: 168, w: 16, h: 10 };
  const degreeLabel = { x: 100, y: 155, right: 112, bottom: 167 };
  const routed = placeBassRolePill(bottomNarrow, pillW, 180, [degreeLabel], [bottomNarrow], 18, 44, 400);
  expect(routed).not.toBeNull();
  expect(routed?.inside).toBe(false);
  if (routed) {
    // Must not overlap the note rect itself or the placed degree label.
    const hitsNote =
      routed.box.x < bottomNarrow.x + bottomNarrow.w &&
      routed.box.right > bottomNarrow.x &&
      routed.box.y < bottomNarrow.y + bottomNarrow.h &&
      routed.box.bottom > bottomNarrow.y;
    const hitsLabel =
      routed.box.x < degreeLabel.right &&
      routed.box.right > degreeLabel.x &&
      routed.box.y < degreeLabel.bottom &&
      routed.box.bottom > degreeLabel.y;
    expect(hitsNote).toBe(false);
    expect(hitsLabel).toBe(false);
  }
});

test("rollFocusScrollTop centers target bands inside the unobscured viewport below stickyHeadHeight", () => {
  const events = [
    { id: "m1", onset: 0, end: 1, midi: 76, track: "mel" },
    { id: "c1", onset: 0, end: 1, midi: 60, track: "chords" },
    { id: "c2", onset: 0, end: 1, midi: 67, track: "chords" },
    { id: "b1", onset: 0, end: 1, midi: 36, track: "bass" },
    { id: "k1", onset: 0, end: 0.25, midi: null, s: "bd", track: "kick" },
    { id: "s1", onset: 0.25, end: 0.5, midi: null, s: "sd", track: "snare" },
  ];
  const layout = layoutRoll(events, {
    width: 500,
    meter: METERS["4/4"],
    key: { tonic: "C", mode: "major" },
    bars: 1,
    maxPitchHeight: pitchHeightCap(180, 2),
  });
  const headH = 30;
  const offsetTop = 30; // .oak-roll-plot sits below .oak-view-head
  const clientH = 180;
  const scrollH = offsetTop + layout.height + 4;

  // Focused chords band sits centered inside [scroll + headH, scroll + clientH] without slicing either edge.
  const chordsScroll = rollFocusScrollTop(layout, events, clientH, scrollH, offsetTop, "chords", headH);
  expect(chordsScroll).not.toBeNull();
  const chordsNoHead = rollFocusScrollTop(layout, events, clientH, scrollH, offsetTop, "chords", 0);
  expect(chordsScroll as number).toBeLessThan(chordsNoHead as number);
  if (layout.pitch && chordsScroll !== null) {
    const topY = offsetTop + layout.pitch.top + (layout.pitch.hi - 67) * layout.pitch.rowH;
    const botY = offsetTop + layout.pitch.top + (layout.pitch.hi - 60 + 1) * layout.pitch.rowH;
    expect(topY).toBeGreaterThanOrEqual(chordsScroll + headH);
    expect(botY).toBeLessThanOrEqual(chordsScroll + clientH);
  }

  // Focused drum lane stays fully visible inside the unobscured viewport.
  const kickScroll = rollFocusScrollTop(layout, events, clientH, scrollH, offsetTop, "kick", headH);
  expect(kickScroll).not.toBeNull();
  if (layout.drums && kickScroll !== null) {
    const kickLane = layout.drums.lanes.find((l) => l.sound === "bd");
    expect(kickLane).toBeDefined();
    if (kickLane) {
      expect(offsetTop + kickLane.y).toBeGreaterThanOrEqual(kickScroll + headH);
      expect(offsetTop + kickLane.y + layout.drums.laneH).toBeLessThanOrEqual(kickScroll + clientH);
    }
  }
});

test("pitchHeightCap scales with compact target height and drum lanes, and bottom/left pads clear rounded corners", () => {
  // Normal height without drums preserves the 312px cap.
  expect(pitchHeightCap()).toBe(312);
  expect(pitchHeightCap(180, 0)).toBe(312);
  expect(pitchHeightCap(234, 0)).toBe(312);

  // Normal height with drums subtracts drum-lane height so pitch+drums stay compact.
  expect(pitchHeightCap(180, 4)).toBe(312 - (6 + 4 * 16));
  expect(pitchHeightCap(180, 20)).toBe(120); // floored cleanly

  // Compact target roll (height=140) compacts 13–21-row rolls so total height fits inside 210px max-height.
  expect(pitchHeightCap(140, 0)).toBe(150);
  expect(pitchHeightCap(140, 2)).toBe(150 - (6 + 2 * 16));
  for (const span of [12, 15, 17, 20]) {
    const evs = [
      { id: "lo", onset: 0, end: 1, midi: 55, track: "chords" },
      { id: "hi", onset: 0, end: 1, midi: 55 + span - 4, track: "chords" },
    ];
    const roll = layoutRoll(evs, {
      width: 500,
      meter: METERS["4/4"],
      key: { tonic: "C", mode: "major" },
      bars: 1,
      pitchHeight: 140,
      maxPitchHeight: pitchHeightCap(140, 0),
    });
    // 30px sticky head + 4px plot padding + 2px border + canvas height <= 210px.
    expect(36 + roll.height).toBeLessThanOrEqual(210);
    // Bottom canvas pad keeps the last row at least 6px above the canvas bottom edge.
    const lastRow = roll.pitch?.rows.at(-1);
    expect(lastRow).toBeDefined();
    if (lastRow && roll.pitch) {
      expect(roll.height - (lastRow.y + roll.pitch.rowH)).toBeGreaterThanOrEqual(6);
    }
  }

  // Left gutter pad stays wide enough to clear the 12px rounded corner arc.
  expect(GUTTER_LEFT_PAD).toBeGreaterThanOrEqual(9);
});
