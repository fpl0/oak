import { expect, test } from "bun:test";
import { evaluateForGrading, normalize, sectionsFromAst } from "@oak/grader";
import { puzzles } from "../rebuild/puzzles.ts";
import {
  firstDifference,
  matchDifference,
  matchFocus,
  replyDifference,
  rhythmDifference,
  where,
} from "./compare.ts";
import { freshLine } from "./draft.ts";
import { barSong, writingSong } from "./phrase.ts";
import { writingStudies } from "./pieces.ts";
import { changedBars, firstRevision } from "./revision.ts";

async function hear(code: string, bars = 1) {
  const ev = await evaluateForGrading(code, { mode: "lesson", bars, lint: null, meter: "4/4" });
  if (!ev.ok) throw Error(`${code}\n${ev.error.message}`);
  return normalize(ev, { meter: "4/4" }).all;
}

test("a rhythm check compares starts without exposing or grading pitches, accents or holds", async () => {
  const part = await hear('note("<[d4 ~ f#4 ~] [b4 ~ f#4 ~]>")', 2);
  const taps = await hear('note("a3 a3").gain(.5)', 2);
  expect(rhythmDifference(part, taps, "4/4")).toBeNull();
  expect(firstDifference(part, taps)?.issue).toBe("pitch");
  for (const [pattern, issue, at] of [
    ["<[a4 a4] [a4 ~ ~ a4]>", "late", 1.5],
    ["<[d3 d3] [d3 d3 ~ ~]>", "early", 1.5],
    ["<[g3 ~] [g3 g3]>", "missing", 0.5],
    ["<[g3 g3] [g3 g3 g3 ~]>", "extra", 1.25],
    ["[a4,a4] a4", "extra", 0],
    ["~", "silent", 0],
  ] as const) {
    const draft = await hear(`note("${pattern}")`, 2);
    const diff = rhythmDifference(part, draft, "4/4");
    expect(diff).toMatchObject({ issue, at });
    expect(diff?.cue).not.toMatch(/d4|f#4|b4|pitch|higher|lower|chord/i);
    if (diff?.draftId) expect(draft.some((n) => n.id === diff.draftId)).toBe(true);
  }
  const odd = await hear('note("c3 d3 ~ e3 f3")');
  expect(rhythmDifference(odd, await hear('s("hh hh ~ hh hh")'), "5/8")).toBeNull();
});

test("the first match describes the dimensions the learner passed, including special studies", () => {
  for (const [id, summary, offerHolds] of [
    ["U01", "Matched drum sounds and hit times.", false],
    ["U02", "Matched pitches and note starts.", true],
    ["R1", "Matched drum sounds, hit times and accents.", false],
    ["A1", "Matched pitches, note starts and filter settings.", true],
    ["A2", "Matched pitches, note starts and reverb.", true],
    ["U16", "Matched pitches, note starts and note lengths.", false],
  ] as const) {
    const study = writingStudies.get(id);
    if (!study) throw Error(id);
    expect(matchFocus(study)).toEqual({ summary, offerHolds, criteria: summary.slice(8, -1) });
    if (offerHolds) expect(matchFocus(study, true).offerHolds).toBe(false);
  }
});

test("the optional second pass hears rests and retains the original musical task", async () => {
  const ref = await hear('note("a4 ~ c5@2").room(.5)');
  const held = await hear('note("a4 c5").room(.5)');
  expect(matchDifference(ref, held, "room", "4/4", false)).toBeNull();
  const release = matchDifference(ref, held, "room", "4/4", true);
  expect(release).toMatchObject({ issue: "length", at: 0 });
  expect(release?.cue).toContain("start of the rest");
  expect(matchDifference(ref, ref, "room", "4/4", true)).toBeNull();
  for (const [pattern, issue] of [
    ['note("a4 ~ c5@2").room(.2)', "room"],
    ['note("a3 ~ c5@2").room(.5)', "pitch"],
    ['note("a4 ~ c5@2").room(.5).clip(.1)', "length"],
  ] as const)
    expect(matchDifference(ref, await hear(pattern), "room", "4/4", true)?.issue).toBe(issue);
});

test("hear equivalent Strudel, including re-ordered chords, enharmonic notes and alternate rhythm syntax", async () => {
  for (const [a, b] of [
    ['s("hh*4")', 'hats: s("hh hh hh hh")'],
    ['note("[c4,e4,bb4]")', 'note("[a#4,c4,e4]").s("piano")'],
    ['note("c4 d4 e4 f4")', 'n("0 1 2 3").scale("C4:major")'],
  ] as const)
    expect(firstDifference(await hear(a), await hear(b))).toBeNull();
});

test("a single missed chord tone directs the ear to the right voice without spelling the solution", async () => {
  const chord = await hear('note("[c4,f3,ab3] ~ [a3,c4,f3] ~")');
  for (const [tones, issue, cue] of [
    ["f3,c4", "missing", "inner voice"],
    ["f3,a3,c4", "pitch", "inner voice"],
    ["ab3,c4", "missing", "lowest voice"],
    ["c4,ab3,g3", "pitch", "lowest voice"],
    ["ab3,f3", "missing", "highest voice"],
    ["bb3,f3,ab3", "pitch", "highest voice"],
    ["c4,f3,ab3,a3", "extra", "one more sound"],
  ] as const) {
    const diff = firstDifference(chord, await hear(`note("[${tones}] ~ [a3,c4,f3] ~")`));
    expect(diff).toMatchObject({ issue, at: 0 });
    expect(diff?.cue).toContain(cue);
    expect(diff?.cue).not.toMatch(/ab3|c4|f3/i);
  }
  const target = await hear('note("[g3,b3]")');
  for (const [a, b] of [
    ["e3,g3", "highest"],
    ["b3,e4", "lowest"],
  ]) {
    const draft = await hear(`note("[${a}]")`);
    const diff = firstDifference(target, draft);
    expect(diff?.cue).toContain(`Your ${b} note matches the recording’s`);
    expect(diff?.draftId).toBe(draft.find((e) => e.midi !== null && e.midi % 12 === 4)?.id);
    expect(diff?.cue).not.toMatch(/e3|g3|b3|e4/i);
  }
  const heavier = await hear('note("[f3,ab3,c4] [f3,a3,c4]")');
  expect(firstDifference(chord, heavier, "length")?.cue).toContain("start of the rest");
  const second = await hear('note("[c4,f3,ab3] ~ [c4,f3] ~")');
  expect(firstDifference(chord, second)).toMatchObject({ issue: "missing", at: 0.5 });
  const dyad = await hear('note("[f#4,c4]")');
  expect(firstDifference(dyad, await hear('note("[b3,f#4]")'))?.cue).toContain("higher pitch matches");
  expect(firstDifference(dyad, await hear('note("c4")'))?.cue).toContain("lower pitch matches");
});

test("a longer note can hide a change on the next sixth of a bar, a rest or the end of the phrase", async () => {
  const answer = await hear('note("a4@2 c5 a4@3")');
  const cue = async (bar: string) =>
    firstDifference(await hear(`note("${bar}")`), answer, "length", "6/8")?.cue;
  expect(await cue("a4 c5@2 a4@3")).toContain("straight to the next note");
  expect(await cue("a4 ~ c5 a4@3")).toContain("start of the rest");
  expect(await cue("a4 ~@5")).toContain("lift it");
});

test("feedback starts at the first incorrect attack and distinguishes silence, wrong pitch, time, and expression", async () => {
  const target = await hear('note("a4 b4 ~ c5")');
  for (const [code, issue, at] of [
    ['note("a4 a4 ~ c5")', "pitch", 0.25],
    ['note("a4 ~ ~ c5")', "missing", 0.25],
    ['note("a4 ~ b4 c5")', "late", 0.25],
    ['note("a4 b4 c5 ~")', "early", 0.75],
    ['note("a4 b4 a4 c5")', "extra", 0.5],
    ['note("a4 b4 ~ c5").gain(0)', "silent", 0],
    ['note("a4 b4 ~ c5").clip(.5)', "length", 0],
  ] as const)
    expect(firstDifference(target, await hear(code), "length")).toMatchObject({ issue, at });
  const base = 'note("a4")';
  for (const [detail, a, b] of [
    ["room", ".room(.9)", ".room(.17)"],
    ["cutoff", ".lpf(2000)", ".lpf(240)"],
    ["gain", ".gain(.1)", ".gain(.8)"],
  ] as const) {
    const t = await hear(base + a),
      mine = await hear(base + b);
    expect(firstDifference(t, mine)).toBeNull();
    expect(firstDifference(t, mine, detail)?.issue).toBe(detail);
  }
  expect(firstDifference(await hear('s("bd")'), await hear('s("hh")'))?.issue).toBe("drum");
  expect(where(1.375)).toBe("Bar 2 · the “and” of 2");
  expect(where(2 + 1 / 6)).toBe("Bar 3 · third triplet of beat 1");
  expect(where(1.75, "2/4")).toBe("Bar 2 · the “and” of 2");
  expect(where(1.5, "2/4")).toBe("Bar 2 · beat 2");
  expect(where(1 / 16)).toBe("Bar 1 · the “e” of 1");
  expect(where(3 / 16)).toBe("Bar 1 · the “a” of 1");
});

test("the Studio arrangement plays the learner's transcription then their reply in the same pocket", async () => {
  for (const [unit, study] of writingStudies) {
    const p = puzzles.get(unit);
    if (!p) throw Error(unit);
    expect(freshLine(study, 0).take).toBe(1);
    const [a, b] = study.lines;
    if (!a || !b) throw Error(unit);
    const pair = writingSong(p, study, a, { reply: b });
    expect(pair.bars).toBe(p.bars * 2);
    expect(sectionsFromAst(pair.code)).toMatchObject({
      sections: [
        { tag: "call", bars: p.bars },
        { tag: "reply", bars: p.bars },
      ],
    });
    const label = study.starter.split(":")[0];
    const whole = (await hear(pair.code, pair.bars)).filter((e) => e.track === label);
    const single = await hear(a, p.bars);
    const response = await hear(b, p.bars);
    const separate = single.concat(
      response.map((e) => ({ ...e, onset: [e.onset[0] + p.bars * e.onset[1], e.onset[1]] as const })),
    );
    expect({ unit, first: firstDifference(separate, whole, study.detail) }).toEqual({ unit, first: null });
    expect(firstDifference(single, response, study.detail)).not.toBeNull();
  }
}, 20000);

test("the backing has its own tempo and labels", () => {
  const study = writingStudies.get("U01"),
    p = puzzles.get("U01");
  if (!study || !p) throw Error("U01");
  for (const line of ["setcpm(85/4)", '_hats: s("hh")', 'hats: s("hh")\nkick: s("bd")', 'hats: s("hh"'])
    expect(() => writingSong(p, study, line)).toThrow();
  expect(writingSong(p, study, 'kick: s("hh")', { slow: true }).code).toContain('hats: s("hh")');
});

test("the missed-bar audition plays exactly that part in isolation, even with swing and alternating bars", async () => {
  for (const [unit, study] of writingStudies) {
    const p = puzzles.get(unit);
    if (!p) throw Error(unit);
    for (const line of study.lines) {
      const full = await hear(line, p.bars);
      for (let bar = 0; bar < p.bars; bar++) {
        const one = barSong(p, study, line, bar, true);
        const expected = full
          .filter((e) => Math.floor(e.onset[0] / e.onset[1]) === bar)
          .map((e) => ({ ...e, onset: [e.onset[0] - bar * e.onset[1], e.onset[1]] as const }));
        const events = await hear(one.code, one.bars);
        expect({
          unit,
          bar,
          issues: expected.length ? firstDifference(expected, events, study.detail) : events.length || null,
        }).toEqual({ unit, bar, issues: null });
      }
    }
  }
}, 20000);

test("the first change in a reply begins when an earlier attack actually sounds", async () => {
  const original = await hear('s("hh hh ~ hh")');
  const reply = await hear('s("hh!3 ~")');
  // Matching still points at the intended attack on beat four.
  expect(firstDifference(original, reply)).toMatchObject({ issue: "early", at: 0.75 });
  expect(replyDifference(original, reply)).toMatchObject({ issue: "early", at: 0.5 });
  const before = await hear('s("<[hh ~ ~ ~] [hh ~ ~ ~]>")', 2);
  const pickup = await hear('s("<[hh ~ ~ hh] ~>")', 2);
  expect(replyDifference(before, pickup)).toMatchObject({ issue: "early", at: 0.75 });
});

test("a reply can answer in rhythm, pitch, touch or tone colour without being marked wrong", async () => {
  const opening = await hear('note("a3 b3").s("piano")');
  for (const [part, issue] of [
    ['note("a3 c4").s("piano")', "pitch"],
    ['note("a3 b3").s("piano").gain(.4)', "gain"],
    ['note("a3 b3").s("piano").clip(.5)', "length"],
    ['note("a3 b3").s("piano").lpf(600)', "cutoff"],
    ['note("a3 b3").s("piano").room(.5)', "room"],
  ] as const) {
    const diff = replyDifference(opening, await hear(part));
    expect(diff?.issue).toBe(issue);
    expect(diff?.cue).not.toContain("Yours");
  }
  expect(replyDifference(opening, opening)).toBeNull();
  const hats = await hear('s("hh*2").gain(.7)');
  expect(replyDifference(hats, await hear('s("hh ~ hh ~").gain(.7)'))).toBeNull();
  expect(replyDifference(hats, await hear('s("hh ~ ~ hh").gain(.7)'))).toMatchObject({
    at: 0.5,
    issue: "late",
  });
});

test("a first draft replay describes the learner’s change with key spelling, grouping and no score", async () => {
  const band = { bpm: 120, bars: 2, band: [], meter: "6/8", key: { tonic: "G", mode: "major" } } as const;
  const compare = async (before: string, after: string, detail?: "length") =>
    firstRevision(await hear(before, 2), await hear(after, 2), { ...band, band: [] }, detail);
  const revision = await compare('note("<g4 [g4 ~ f4 ~ a4 ~]>")', 'note("<g4 [g4 ~ f#4 ~ a4 ~]>")');
  expect(revision?.note).toBe("Bar 2 · 1 li · Changed the pitch · F4 → F#4");
  expect(revision?.bar).toBe(1);
  expect((await compare('note("a3@2 a4")', 'note("a3 ~ a4")', "length"))?.note).toContain(
    "Changed a note’s length",
  );
  expect((await compare('s("bd hh ~")', 's("bd ~ ~")'))?.note).toContain("Left out a sound");
  expect((await compare('s("bd hh ~")', 's("bd sd ~")'))?.note).toContain("hh → sd");
  expect((await compare('note("c4 e4 ~")', 'note("c4 ~ e4")'))?.note).toContain("Moved a sound later");
  expect(await compare('note("~")', 'note("c4")')).toBeNull();
  expect(await compare('note("gb4")', 'note("f#4")')).toBeNull();
});

test("replay offers only changed bars, including the first attack in a newly written or emptied bar", async () => {
  const band = { bars: 4, bpm: 100, band: [] };
  const a = await hear('note("<a4 ~ c4 [d4 f4]>")', 4);
  const b = await hear('note("<a4 b4 ~ [d4 d4]>")', 4);
  const edits = changedBars(a, b, band);
  expect(edits.map((e) => e.bar)).toEqual([1, 2, 3]);
  expect(edits[0]?.note).toContain("no attack → B4");
  expect(edits[1]?.note).toContain("C4 → no attack");
  expect(edits[2]?.note).toContain("F4 → D4");
  expect(changedBars([], b, band)).toHaveLength(0);
});

test("a moving inner voice is audible on beat three, even when its first note was shortened", async () => {
  const call = await hear('note("[f3,a3,c4]").s("piano")');
  const reply = await hear('note("[f3,[a3 ab3],c4]").s("piano")');
  const change = replyDifference(call, reply);
  expect(change).toMatchObject({ at: 0.5, issue: "pitch" });
  expect(change?.cue).toContain("voice");
  expect(where(change?.at ?? 0)).toContain("beat 3");
});

test("hear notes before diagnosing colour, and hear relative brightness without chasing a knob value", async () => {
  const ref = await hear('note("c4 e4 d4 g3").s("sawtooth").lpf("3200 420 3200 420")');
  const compare = async (notes: string, hz: string) =>
    matchDifference(ref, await hear(`note("${notes}").s("sawtooth").lpf("${hz}")`), "cutoff", "4/4", false);
  expect(await compare("c4 e4 d4 a3", "900 320 2100 320")).toMatchObject({ issue: "pitch", at: 0.75 });
  expect(await compare("c4 e4 d4 g3", "2100 320 2100 320")).toBeNull();
  const darker = await compare("c4 e4 d4 g3", "2100 320 720 320");
  expect(darker).toMatchObject({ issue: "cutoff", at: 0.5 });
  expect(darker?.cue).toContain("All the pitches and note starts match");
  expect(darker?.cue).toContain("darker");
  expect(await compare("c4 e4 d4 g3", "20000 420 3200 420")).toMatchObject({ issue: "cutoff" });
  const hats = await hear('s("hh hh ~ hh").gain(".2 .7 .2 .2")');
  const gain = matchDifference(hats, await hear('s("hh hh ~ hh").gain(.2)'), "gain", "4/4", false);
  expect(gain?.cue).toContain("drum sounds and hit times match");
});
test("a reply bar brings the right bass and accents with it when the band is on", async () => {
  for (const [unit, study] of writingStudies) {
    const p = puzzles.get(unit);
    if (!p || !study.lines[1]) throw Error(unit);
    const line = study.lines[1];
    const full = writingSong(p, study, line);
    const events = await hear(full.code, full.bars);
    const at = p.bars - 1;
    const clip = barSong(p, study, line, at, false, true);
    const cut = await hear(clip.code);
    const tracks = new Set(events.map((e) => e.track));
    expect(tracks.size).toBeGreaterThan(1);
    for (const track of tracks) {
      const expected = events
        .filter((e) => e.track === track && Math.floor(e.onset[0] / e.onset[1]) === at)
        .map((e) => ({ ...e, onset: [e.onset[0] - at * e.onset[1], e.onset[1]] as const }));
      const heard = cut.filter((e) => e.track === track);
      expect({
        unit,
        track,
        issues: expected.length ? firstDifference(expected, heard, study.detail) : heard.length || null,
      }).toEqual({ unit, track, issues: null });
    }
  }
}, 20000);
