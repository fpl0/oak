import { expect, test } from "bun:test";
import { decks, families } from "../../../content/families.ts";
import { puzzles } from "../listen/rebuild/puzzles.ts";
import { studies } from "../listen/studies.ts";
import { writingStudies } from "../listen/write/pieces.ts";
import { listeningTopics, practiceSearch } from "./practice-search.ts";

const drills = (text: string) => families.filter(practiceSearch(text).entry).map((d) => d.id);
test("every drill and card deck is still findable by its displayed title", () => {
  for (const entry of [...families, ...decks])
    expect(practiceSearch(entry.title).entry(entry), entry.title).toBe(true);
});

test("melody search finds dictation plus a direct two-bar writing exercise", () => {
  for (const text of [
    "melody",
    "melod",
    "melodic",
    "MELODIES",
    "tune",
    "write a melody by ear",
    "melodic dictation",
    "transcribe a melody",
    "write by ear",
    "listening room",
    "ear training",
    "short melody",
    "two-bar melody",
    "write music by ear",
    "transcribe a song",
    "write a melody in Strudel",
    "i want to write a melody",
    "play by ear",
  ]) {
    expect(drills(text), text).toContain("fam.mel.dictation");
    expect(practiceSearch(text).listening, text).toMatchObject({ unit: "U02", write: true });
  }
  expect(drills("melody")).toContain("fam.mel.echo");
  expect(drills("melodic dictation")).toEqual(["fam.mel.dictation"]);
  expect(drills("sing a tune")).toContain("fam.mel.echo");
  expect(drills("rhythm dictation")).not.toContain("fam.mel.dictation");
});

test("topic names, plurals, musical punctuation and actions find the relevant drill and listening task", () => {
  for (const [query, drill, unit] of [
    ["steady beat", "fam.rhy.pulse", "U01"],
    ["drums", "fam.rhy.dictation", "U01"],
    ["syncopation", "fam.rhy.syncopation", "U01"],
    ["higher or lower?", "fam.pit.compare", "U02"],
    ["solfège", "fam.deg.sing", "U03"],
    ["scale degrees", "fam.deg.fet-major", "U03"],
    ["intervals", "fam.int.in-key", "U04"],
    ["jump", "fam.int.in-key", "U04"],
    ["pitch jumps", "fam.int.in-key", "U04"],
    ["size of a leap", "fam.int.in-key", "U04"],
    ["distance between two notes", "fam.int.in-key", "U04"],
    ["half step", "fam.pit.steps", "U04"],
    ["major & minor chords", "fam.chd.quality-triad", "U05"],
    ["major vs minor", "fam.chd.quality-triad", "U05"],
    ["chord changes", "fam.har.progression", "U06"],
    ["Hearing a bassline", "fam.har.bass", "U08"],
    ["major 7th", "fam.chd.quality-7th", "U12"],
    ["shuffle", "fam.rhy.swing", "U13"],
    ["ii–V–I", "fam.jzz.ii-v", "J2"],
    ["drop 2", "fam.jzz.voicing", "J3"],
    ["voice leading", "fam.har.motion", "J3"],
    ["odd metre", "fam.rhy.odd-grouping", "R2.L01"],
    ["7/8", "fam.rhy.odd-grouping", "R2.L02"],
    ["3/4", "fam.rhy.meter", "U07.L09"],
    ["waltz", "fam.rhy.meter", "U07.L09"],
    ["6/8", "fam.rhy.meter", "R2.L03"],
  ] as const) {
    expect(drills(query), query).toContain(drill);
    expect(practiceSearch(query).listening, query).toMatchObject({ unit, write: false });
  }
  expect(drills("sight reading")).toContain("fam.not.read");
  expect(decks.filter(practiceSearch("chord symbol").entry).map((d) => d.id)).toContain("deck.chd.symbols");
});

test("the listening suggestions point to real studies and never reveal hidden music in their text", () => {
  for (const topic of listeningTopics) {
    expect(puzzles.has(topic.unit), topic.unit).toBe(true);
    expect(
      studies.some((s) => s.unit === topic.unit),
      topic.unit,
    ).toBe(true);
    expect(writingStudies.has(topic.unit), topic.unit).toBe(true);
    expect(topic.cue).not.toContain("note(");
  }
  for (const text of ["unknown subject", "impossible", "constructor", "...", " "])
    expect(practiceSearch(text).listening, text).toBeUndefined();
  for (const [q, id] of [
    ["5/8", "R2.58"],
    ["2/4 march", "U01.L08"],
    ["12/8", "U13.L06"],
    ["9/8 uneven", "R2.98i"],
    ["9/8 compound", "R2.98"],
    ["inner voice", "U05.L02"],
    ["dominant seventh", "U12.L02"],
    ["borrowed chord", "U16.L03"],
  ] as const)
    expect(practiceSearch(q).listening?.unit, q).toBe(id);
  expect(practiceSearch("6/8 pickup").listening?.unit).toBe("U13.L04");
  expect(drills("3/4")).toContain("fam.rhy.meter");
  expect(drills("   ")).toHaveLength(families.length);
  expect(drills("...")).toEqual([]);
});
