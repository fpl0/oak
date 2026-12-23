// The track capstones' workspace logic, checked on a real song (Sweet Georgia Brown, whose answer key exists) with
// the real headless grader: JC4's reharmonisation draft keeps the song's melody (the rule that reads it passes), a
// reharmonisation with a backdoor and a tritone sub is named device by device with its bar, the melody line is
// the one range the editor locks, AC1's A/B is matched in loudness and keeps the place in the tune, and the sounds
// a session grants come from the toolbox's START rows.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import type { SongDef } from "@oak/content-kit";
import * as grader from "@oak/grader";
import { belowLowIntervalLimit } from "@oak/theory";
import body from "../../../content/repertoire/body-and-soul/song.ts";
import georgia from "../../../content/repertoire/georgia-on-my-mind/song.ts";
import sgb from "../../../content/repertoire/sweet-georgia-brown/song.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { ownStart, workedStart } from "./first-bar.ts";
import { songMelodyOf } from "./song-melody.ts";
import { capstone, ensureRealm, gradePiece } from "./test-support.ts";
import {
  arrangeStarter,
  CAPSTONE_SONGS,
  changesPattern,
  deviceTally,
  lockedMelodyEditable,
  matchedGains,
  matchedText,
  melodySpan,
  melodyTouched,
  missingSessionLines,
  mixParts,
  originalChanges,
  partLabel,
  picksSong,
  reharmRows,
  reharmStarter,
  SESSION_LINES,
  samePlaceIn,
  sessionStartUnlocks,
  songOfDraft,
  songsOf,
  usesSongDraft,
  versionDraftIds,
  versionDrafts,
  versionOfSession,
  versionOpen,
  versionsOf,
  withSessionLines,
} from "./tracks.ts";

setDefaultTimeout(60_000);
const song = sgb as SongDef;
const analyze = async (code: string, o: grader.EvalOptions) => {
  await ensureRealm();
  return grader.evaluateForGrading(code, o);
};
const evalPiece = async (code: string) => {
  const ev = await analyze(code, {
    mode: "capstone",
    bars: song.answerKey.bars,
    lint: null,
    meter: song.meter,
  });
  if (!ev.ok) throw new Error(ev.error.message);
  return grader.normalize(ev, { meter: song.meter });
};
/** The reharmonisation: bars 11–12 C7 C7 become the backdoor B♭m7 E♭7, bar 31's C7 the tritone sub G♭7. */
function reharmed(code: string): string {
  const pattern = changesPattern(song);
  const tokens = pattern.slice(1, -1).match(/\[[^\]]*\]|\S+/g) as string[];
  tokens[10] = "Bbm7";
  tokens[11] = "Eb7";
  tokens[30] = "[G7 Gb7]";
  return code.replace(pattern, `<${tokens.join(" ")}>`);
}

describe("songs", () => {
  test("JC3 reads I Got Rhythm; JC4 and AC1 offer two songs and remember the draft’s choice", () => {
    expect(songsOf(capstone("JC3"))).toEqual(CAPSTONE_SONGS.JC3 as never);
    expect(picksSong(capstone("JC3"))).toBe(false);
    expect(usesSongDraft(capstone("JC3"))).toBe(false);
    const jc4 = capstone("JC4");
    expect(songsOf(jc4)).toEqual(["song.georgia-on-my-mind", "song.body-and-soul"]);
    expect(picksSong(jc4)).toBe(true);
    expect(songOfDraft(jc4, ["flavour.pop", body.id])).toBe(body.id);
    expect(songOfDraft(jc4, [georgia.id])).toBe(georgia.id);
    // Old drafts without a song tag are Georgia even if the song order changes.
    expect(songOfDraft({ ...jc4, song: [body.id, georgia.id] }, [])).toBe(georgia.id);
    expect(usesSongDraft(capstone("JC4"))).toBe(true);
    expect(picksSong(capstone("AC1"))).toBe(true);
    expect(usesSongDraft(capstone("AC1"))).toBe(true);
    expect(songOfDraft(capstone("JC4"), ["flavour.pop"])).toBe("song.georgia-on-my-mind");
    const ac1Songs = songsOf(capstone("AC1"));
    expect(ac1Songs.length).toBeGreaterThan(1);
    expect(songOfDraft(capstone("AC1"), ["flavour.pop", ac1Songs[1] as string])).toBe(ac1Songs[1] as never);
    expect(songOfDraft(capstone("AC1"), ["flavour.pop"])).toBeNull();
    expect(songOfDraft(capstone("JC3"), [])).toBe("song.i-got-rhythm");
  });
  test("the original changes: 32 bars, including both chords in the bar 31 turnaround", () => {
    const ch = originalChanges(song);
    expect(ch).toHaveLength(32);
    expect(ch[0]).toEqual(["D7"]);
    expect(ch[30]).toEqual(["G7", "C7"]);
    expect(changesPattern(song)).toContain("[G7 C7]");
  });
});

describe("JC4: the reharmonisation draft", () => {
  test("the starter evaluates, keeps the song's melody (the rule passes) and has no device yet", async () => {
    const start = reharmStarter(song);
    const mel = await songMelodyOf(song, analyze);
    const r = await gradePiece("JC4", start, song.key, { songMelody: mel });
    expect(r.status).not.toBe("error");
    expect(r.rubric?.find((x) => x.ruleId === "melody")?.ok).toBe(true);
    expect(r.rubric?.find((x) => x.ruleId === "devices")?.ok).toBe(false);
    const view = grader.reharmView(await evalPiece(start), {
      meter: "4/4",
      bars: 32,
      reference: originalChanges(song),
      melody: mel,
    });
    if (grader.isNotBuilt(view)) return;
    expect(view.melodyKept).toBe(true);
    expect(deviceTally(view, 3)).toEqual({
      text: "No device yet; the brief asks for 3 different ones.",
      ok: false,
    });
  });
  test("a backdoor in bar 11 and a tritone sub in bar 31: each named with its bar, two of the three asked", async () => {
    const code = reharmed(reharmStarter(song));
    const mel = await songMelodyOf(song, analyze);
    const view = grader.reharmView(await evalPiece(code), {
      meter: "4/4",
      bars: 32,
      reference: originalChanges(song),
      melody: mel,
    });
    if (grader.isNotBuilt(view)) return;
    const rows = reharmRows(view);
    expect(rows.map((r) => r.text)).toEqual([
      "Bar 11: B♭m7, a backdoor (the song has C7 in this bar).",
      "Bar 31: G♭7, a tritone sub (the song has C7 in this bar).",
    ]);
    expect(deviceTally(view, 3)).toEqual({
      text: "2 different devices of 3: backdoor, tritone sub.",
      ok: false,
    });
    // The grader's own rule agrees: two of three, the melody kept.
    const r = await gradePiece("JC4", code, song.key, { songMelody: mel });
    expect(r.rubric?.find((x) => x.ruleId === "melody")?.ok).toBe(true);
    expect(r.rubric?.find((x) => x.ruleId === "devices")?.ok).toBe(false);
  });
  test("a change under Body and Soul’s repeated opening E♭m7 replaces A♭7 on beat three", async () => {
    const code = reharmStarter(body).replace("[Ebm7 Ab7]", "[Ebm7 D7b13]");
    const view = grader.reharmView(await evalPiece(code), {
      meter: body.meter,
      bars: body.answerKey.bars,
      key: body.key,
      code,
      reference: originalChanges(body),
    });
    expect(view).toMatchObject({
      devices: [{ device: "tritone sub", bar: 2, was: "Ab7", now: "D7b13" }],
    });
  });
  test("the melody line is the one locked range; a changed melody is noticed (and fails the rule)", async () => {
    const start = reharmStarter(song);
    const span = melodySpan(start);
    expect(span?.text.startsWith("mel: n(")).toBe(true);
    const lock = lockedMelodyEditable(start);
    expect(lock?.editable).toEqual([
      { from: 0, to: span?.from ?? -1 },
      { from: span?.to ?? -1, to: start.length },
    ]);
    expect(melodyTouched(start, song)).toBe(false);
    const changed = start.replace('mel: n("<[-2 -1@2', 'mel: n("<[-2 -2@2');
    expect(changed).not.toBe(start);
    expect(melodyTouched(changed, song)).toBe(true);
    const r = await gradePiece("JC4", changed, song.key, { songMelody: await songMelodyOf(song, analyze) });
    expect(r.rubric?.find((x) => x.ruleId === "melody")?.ok).toBe(false);
    expect(lockedMelodyEditable('chords: chord("<C>")')).toBeUndefined();
  });
  for (const standard of [georgia, body]) {
    test(`JC4: ${standard.title} starts with clean voicings, a locked melody and no devices`, async () => {
      const jc4 = capstone("JC4");
      const target = standard as SongDef;
      const worked = workedStart(jc4, target);
      expect(worked).toBe(reharmStarter(target));
      expect(workedStart(jc4, null)).toBeNull();
      if (!worked) throw new Error("expected JC4 workedStart");

      const bare = ownStart(jc4, worked);
      expect(bare).not.toBeNull();
      expect(melodySpan(bare ?? "")?.text).toBe(melodySpan(worked)?.text);
      expect(melodyTouched(bare ?? "", target)).toBe(false);

      const toNum = ([a, b]: readonly [number, number]) => a / b;
      const piece = await evalPiece(worked);
      const view = grader.reharmView(piece, { meter: "4/4", bars: 32, reference: originalChanges(target) });
      expect(view).toMatchObject({ devices: [] });
      const mel = piece.all.filter((e) => e.track === "mel" && e.midi !== null);
      const ch = piece.all.filter((e) => e.track === "chords" && e.midi !== null);
      expect(mel.length).toBeGreaterThan(0);
      expect(new Set(ch.map((c) => Math.floor(toNum(c.onset)))).size).toBe(32);
      let buried = 0;
      let m2 = 0;
      let lil = 0;
      for (const m of mel) {
        const mStart = toNum(m.onset);
        const mEnd = mStart + toNum(m.dur);
        const sounding = ch.filter((c) => {
          const cStart = toNum(c.onset);
          const cEnd = cStart + toNum(c.dur);
          return cStart < mEnd - 1e-6 && cEnd > mStart + 1e-6;
        });
        if (!sounding.length) continue;
        if (Math.max(...sounding.map((c) => c.midi as number)) > (m.midi as number)) buried++;
        for (const c of sounding) if (Math.abs((m.midi as number) - (c.midi as number)) === 1) m2++;
      }
      const byOnset = new Map<string, number[]>();
      for (const c of ch) {
        const k = `${c.onset[0]}/${c.onset[1]}`;
        byOnset.set(k, [...(byOnset.get(k) ?? []), c.midi as number]);
      }
      for (const [, ms] of byOnset) {
        const s = [...new Set(ms)].sort((a, b) => a - b);
        for (let i = 0; i + 1 < s.length; i++) {
          if (belowLowIntervalLimit(s[i] as number, s[i + 1] as number)) lil++;
        }
      }
      expect({ buried, m2, lil }).toEqual({ buried: 0, m2: 0, lil: 0 });
    });
  }
});

describe("AC1: two versions", () => {
  const def = capstone("AC1");
  const versions = versionsOf(def);
  test("version one starts in session 1, version two in session 2; session 3 works on the one picked", () => {
    expect(versions.map((v) => [v.id, v.startsIn])).toEqual([
      ["a", "AC1.S1"],
      ["b", "AC1.S2"],
    ]);
    expect(versionOfSession(versions, "AC1.S1", null)).toBe("a");
    expect(versionOfSession(versions, "AC1.S2", "a")).toBe("b");
    expect(versionOfSession(versions, "AC1.S3", "b")).toBe("b");
    const idx = (sid: string) => def.sessionDefs.findIndex((s) => s.id === sid);
    expect(versionOpen(versions, "b", idx, 0)).toBe(false);
    expect(versionOpen(versions, "b", idx, 1)).toBe(true);
  });
  test("each version's draft: the server's, else the tagged sketch; an untagged older draft is version one", () => {
    const sk = (id: string, tags: string[], at: string) => ({
      id,
      originId: "AC1",
      tags,
      archived: false,
      updatedAt: at,
    });
    expect(
      versionDraftIds(null, [sk("s1", ["version:a"], "1"), sk("s2", ["version:b"], "2")], "AC1", null),
    ).toEqual({
      a: "s1",
      b: "s2",
    });
    expect(versionDraftIds(null, [sk("s2", ["version:b"], "2")], "AC1", "old")).toEqual({
      a: "old",
      b: "s2",
    });
    expect(versionsOf(capstone("JC1"))).toEqual([]);
    // A seeded AC1 keeps both versions in one sketch: each version is the draft its starting session saved.
    const sessions = {
      capstoneId: "AC1",
      current: "AC1.S3",
      sessions: [
        { capstoneSessionId: "AC1.S1", draft: { sketchId: "one", sketchVersion: 1, savedAt: "x" } },
        { capstoneSessionId: "AC1.S2", draft: { sketchId: "one", sketchVersion: 2, savedAt: "x" } },
      ],
    } as never;
    expect(versionDrafts(sessions, [], "AC1", "one", versions)).toEqual({
      a: { sketchId: "one", sketchVersion: 1 },
      b: { sketchId: "one", sketchVersion: 2 },
    });
  });
  test("the arrangement starter keeps the tune (the melody rule passes on it), for a learner past U15.L05", async () => {
    // Sweet Georgia Brown opens in AC1 once U15.L05 is done (its chromatic degrees unlock in U15.L01).
    const mel = await songMelodyOf(song, analyze);
    const starter = arrangeStarter(song);
    const r = await gradePiece("AC1", starter, song.key, { songMelody: mel, at: "CF-A.S1" });
    expect(r.status).not.toBe("error");
    expect(r.rubric?.find((x) => x.ruleId === "melody")?.ok).toBe(true);
  });
  test("arrangeStarter preserves dominant 7th symbols instead of stripping them to plain triads", () => {
    const starter = arrangeStarter({
      bpm: 120,
      meter: "4/4",
      answerKey: {
        bars: 4,
        code: "setcpm(120/4)",
        layers: { melody: 'note("d4 g4 c4 a4")' },
        chords: [
          { bar: 1, beat: 1, symbol: "D7" },
          { bar: 2, beat: 1, symbol: "G7" },
          { bar: 3, beat: 1, symbol: "C^7" },
          { bar: 4, beat: 1, symbol: "Am7" },
        ],
      },
    } as never);
    expect(starter).toContain('const changes = "<D7 G7 C Am>"');
  });
  test("matched loudness turns the louder down to the quieter, never the quieter up", () => {
    const m = matchedGains(0.2, 0.1);
    expect(m.louder).toBe("a");
    expect(m.a).toBeCloseTo(0.5, 6);
    expect(m.b).toBe(1);
    expect(m.db).toBeCloseTo(6.02, 2);
    expect(matchedText(m, { a: "Version one", b: "Version two" })).toBe(
      "Matched in loudness: version one is turned down 6.0 dB while you compare.",
    );
    expect(matchedGains(0.1, 0.1).louder).toBeNull();
    expect(matchedGains(0, 0.1)).toEqual({ a: 1, b: 1, db: 0, louder: null });
  });
  test("a switch keeps the place in the tune: bar 8 at 120 BPM is bar 8 at 90 BPM", () => {
    // 4/4: cps = bpm / 240. Bar 8 at 0.5 cps is 16 s in; at 0.375 cps it is 21.33 s in.
    expect(samePlaceIn(16, 0.5, 0.375, 100)).toBeCloseTo(21.333, 2);
    expect(samePlaceIn(16, 0.5, 0.375, 10)).toBeCloseTo(9.95, 2);
  });
});

describe("sounds a session grants when it starts", () => {
  test("horns at RC1.S2 and choir at AC2.S1, from the toolbox's START rows", () => {
    expect(sessionStartUnlocks(toolbox, "RC1.S2").map((t) => t.id)).toContain("snd.horns");
    expect(sessionStartUnlocks(toolbox, "AC2.S1").map((t) => t.id)).toContain("snd.choir");
    expect(sessionStartUnlocks(toolbox, "RC1.S1").map((t) => t.id)).not.toContain("snd.horns");
  });
});

describe("AC2's mix, measured part by part", () => {
  test("the parts are the tracks the code writes (a masked one included), then the Band's parts", () => {
    const code =
      'setcpm(76/4)\n\nchords: note("<[d3,f#3,a3]>").s("rhodes")\n  .room(.2)\nhats: s("hh*8").gain(.4)\npad: note("a3").s("choir").gain(.004)\n_bass: note("d2")';
    const band = { tracks: ["bass"] as ("drums" | "bass" | "chords")[] };
    expect(mixParts(code, band)).toEqual(["chords", "hats", "pad", "band.bass"]);
    expect(mixParts(code, null)).toEqual(["chords", "hats", "pad"]);
    expect(partLabel("band.bass")).toBe("Band bass");
    expect(partLabel("chords")).toBe("chords");
  });
});

describe("the lines a session opens with", () => {
  test("RC1.S2 offers the horns line until the draft has one; RC2.S2 its three parts; S1 nothing", () => {
    const pocket = 'setcpm(100/4)\n\nkick: s("bd ~ ~ bd")\nbass: note("c2")';
    expect(missingSessionLines("RC1.S2", pocket)).toEqual(['horns: note("~").s("horns")']);
    expect(missingSessionLines("RC1.S2", `${pocket}\nhorns: note("[eb4,g4]").s("horns")`)).toEqual([]);
    expect(missingSessionLines("RC1.S1", pocket)).toEqual([]);
    expect(missingSessionLines("RC2.S2", 'perc: s("rim")\nkick: s("bd*2")')).toEqual([
      'perc2: s("~")',
      'perc3: s("~")',
    ]);
    // A head written under another usual name is a melody line already.
    expect(missingSessionLines("JC1.S2", 'chords: chord("<Dm7>").voicing()\nmelody: note("f5")')).toEqual([]);
  });
  test("withSessionLines adds the lines at the end; nothing to add leaves the code as it is", () => {
    expect(withSessionLines('kick: s("bd")\n\n', ['horns: note("~").s("horns")'])).toBe(
      'kick: s("bd")\nhorns: note("~").s("horns")\n',
    );
    expect(withSessionLines('kick: s("bd")', [])).toBe('kick: s("bd")');
  });
  test("every offered line evaluates and plays nothing", async () => {
    await ensureRealm();
    for (const lines of Object.values(SESSION_LINES))
      for (const { line } of lines) {
        const ev = await grader.evaluateForGrading(`setcpm(100/4)\n${line}`, {
          mode: "capstone",
          bars: 2,
          lint: null,
          meter: "4/4",
        });
        expect(ev.ok).toBe(true);
        if (ev.ok) expect(grader.normalize(ev, { meter: "4/4" }).all.length).toBe(0);
      }
  });
});
