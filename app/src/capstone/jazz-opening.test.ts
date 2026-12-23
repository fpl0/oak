import { beforeAll, expect, test } from "bun:test";
import { evaluateForGrading } from "@oak/grader";
import { JC3_PIECES } from "../../../content/advanced/capstones/JC3/pieces.ts";
import { JC3_TEMPLATE } from "../../../content/capstones.ts";
import rhythm from "../../../content/repertoire/i-got-rhythm/song.ts";
import { anchorsOf } from "./anchors.ts";
import { checklistOf, sessionReadiness } from "./checklist.ts";
import { ownStart, silentChanges } from "./first-bar.ts";
import { jazzExamples } from "./jazz-examples.ts";
import { songMelodyOf } from "./song-melody.ts";
import { analysePiece, capstone, ensureRealm, gradePiece } from "./test-support.ts";
import { openingTunePractice } from "./wave7.ts";

beforeAll(ensureRealm);

const def = capstone("JC3");
const rules = def.brief?.rubric ?? [];
const bare = ownStart(def, JC3_TEMPLATE) ?? "";

test("Changes only plays the A changes for eight bars, without composing or supplying a bass", async () => {
  const { n, bars } = await analysePiece("JC3", bare);
  expect(bars).toBe(8);
  expect([...new Set(n.all.map((x) => x.track))]).toEqual(["chords"]);
  expect(new Set(n.all.map((x) => Math.floor(x.onset[0] / x.onset[1]))).size).toBe(8);
  const score = await gradePiece("JC3", bare);
  expect(score.rubric?.filter((x) => x.ok && x.required).map((x) => x.ruleId)).toEqual(["a-changes"]);
  expect(score.rubric?.find((x) => x.ruleId === "bridge-guides")?.diag?.params.detail).toContain(
    "Write bars 17–24",
  );
  expect(openingTunePractice({ n, meter: "4/4" }, rules).met).toBe(false);
  const legacy = bare.slice(0, bare.indexOf("chords:"));
  expect(silentChanges("JC3", legacy, bare)).toBe(true);
  expect(silentChanges("JC3", `${legacy}// working here`, bare)).toBe(false);
  expect(silentChanges("JC3", `${legacy}mel: note("bb4")`, bare)).toBe(false);
});

test("The model is exactly the opening the originality check hears. Both examples stay out of the draft", async () => {
  for (const clip of jazzExamples) {
    const { n, bars } = await analysePiece("JC3", clip.code);
    expect(bars).toBe(8);
    expect(n.all.length).toBeGreaterThan(10);
    if (clip.id === "model") {
      const probe = openingTunePractice({ n, meter: "4/4" }, rules);
      expect(probe.met).toBe(false);
      expect(probe.message).toContain("8 bars of the melody repeat");
    } else {
      const opening = await analysePiece("JC3", bare);
      expect(n.all.map((x) => x.midi)).toEqual(opening.n.all.map((x) => x.midi));
    }
  }
});

test("Session 1 limits quotes from the lesson and the printed refrain together to two of eight bars", async () => {
  const songMelody = await songMelodyOf(rhythm, evaluateForGrading);
  expect(songMelody.length).toBeGreaterThan(32);
  const practice = async (opening: string) => {
    const { n } = await analysePiece("JC3", `${bare}\nmel: note("<${opening}>")`);
    return openingTunePractice({ n, meter: "4/4", songMelody }, rules);
  };
  // A bar from I Got Rhythm, a bar from Reading a Standard, then a different tune.
  const start = "[~@2 f4@3 g4@3] [eb5@2 a4@2]";
  expect((await practice(`${start} f5 c5 a4 g4 f4 d4`)).met).toBe(true);
  const oneMore = await practice(`${start} [~@2 c5@3 bb4@3] c5 a4 g4 f4 d4`);
  expect(oneMore.met).toBe(false);
  expect(oneMore.message).toContain("3 bars of the melody repeat");
  expect(oneMore.message).toContain("I Got Rhythm");
  expect(oneMore.message).toContain("Reading a Standard");
});

test("A deliberate eight-bar rest for the bridge belongs to session two. Copying A still fails session one", async () => {
  for (const code of [JC3_PIECES.reference, JC3_PIECES.oldHead]) {
    const draft = code.replace(/const melB = .+/, 'const melB = note("~")');
    const { n, bars } = await analysePiece("JC3", draft);
    expect(bars).toBe(32);
    const score = await gradePiece("JC3", draft);
    const detail = score.rubric?.find((r) => r.ruleId === "bridge-guides")?.diag?.params.detail;
    expect(detail).toContain("Bar 17: over D7");
    const anchors = anchorsOf(rules, new Set(["bridge-guides"]), n, bars, {
      "bridge-guides": String(detail),
    });
    expect(anchors["bridge-guides"]).toEqual({ from: 17, to: 24 });
    const practice = openingTunePractice({ n, meter: "4/4" }, rules);
    const rows = checklistOf(rules, score, anchors, def.sessionDefs[0]?.focusRules);
    expect(rows.find((r) => r.id === "original")).toMatchObject({ state: "open", later: true });
    const today = sessionReadiness(rows, false, practice);
    expect(today?.required).toBe(3);
    expect(today?.ready).toBe(code === JC3_PIECES.reference);
    expect(practice.met).toBe(code === JC3_PIECES.reference);
    const tomorrow = checklistOf(rules, score, anchors, def.sessionDefs[1]?.focusRules);
    expect(sessionReadiness(tomorrow, false)?.ready).toBe(false);
    expect(score.status).not.toBe("pass");
  }
});
