import { expect, mock, test } from "bun:test";
import { scrapCode, stripMarkers } from "@oak/content-kit";
import { evalHeadless, type HeadlessEvent } from "@oak/grader/testing";
import { renderToStaticMarkup } from "react-dom/server";
import changes from "../../../content/advanced/J4/L03/lesson.ts";
import { practiceRange, practiceStarts } from "../lib/practice-starts.ts";
import { type StepHost, StepHostContext } from "./frame.tsx";
import { type MakePair, startPair, updatePair } from "./make-practice.ts";

// Keep the Vite-hosted audio transport out of the server-rendered component.
// The music assertions below run the actual Strudel expressions.
mock.module("../lib/use-preview.ts", () => ({ usePreview: () => ({}) }));
const { MakePractice } = await import("./MakePractice.tsx");

const make = changes.steps.find((s) => s.kind === "make")?.exercise;
if (make?.kind !== "code-make") throw Error(changes.id);
const code = stripMarkers(make.code.starter).code;
const choices = practiceStarts(code, changes.bpm, changes.meter);
const notes = (events: HeadlessEvent[]) =>
  events.map((e) => [e.track, e.begin, e.end, e.midi, e.s, e.value.gain]);

test("J4.L03 can rest and rewrite each use of A while its partner still plays the original", async () => {
  expect(choices.map((s) => s.label)).toEqual(["chords", "bass", null]);
  const original = await evalHeadless(code, 8);
  for (const draft of choices) {
    const part = draft.label;
    if (!part) continue;
    expect(draft.chordSource).toBe("A");
    expect(draft.code).toBe(code.replace(`${part}: chord(A)`, `${part}: chord("~")`));
    const { from, to } = draft.range;
    expect(draft.code.slice(from, to)).toBe("~");
    const partner = notes(original.events.filter((n) => n.track !== part));
    const alone = notes(original.events.filter((n) => n.track === part));
    expect(partner.length).toBeGreaterThan(0);
    expect(alone.length).toBeGreaterThan(0);
    expect(notes((await evalHeadless(draft.code, 8)).events)).toEqual(partner);
    const solo = scrapCode(code, part);
    if (!solo) throw Error(part);
    expect(notes((await evalHeadless(solo, 8)).events)).toEqual(alone);

    const rewrite = "<Dm7 G7>";
    const next = `// Ear draft\n${draft.code.slice(0, from)}${rewrite}${draft.code.slice(to)}`;
    const selection = practiceRange(next, part, false);
    if (!selection) throw Error(part);
    expect(next.slice(selection.from, selection.to)).toBe(rewrite);
    const edited = await evalHeadless(next, 8);
    expect(notes(edited.events.filter((n) => n.track !== part))).toEqual(partner);
    const mine = notes(edited.events.filter((n) => n.track === part));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine).not.toEqual(alone);
  }
});

test("Make offers a solo reference and keeps the selected chord part reachable after edits", () => {
  const host = {
    workbench: { lessonCtx: { meter: changes.meter, defaultBpm: changes.bpm, loopBars: 32 } },
  } as StepHost;
  const panel = (pair: MakePair | null) =>
    renderToStaticMarkup(
      <StepHostContext value={host}>
        <MakePractice
          listening={{ current: null }}
          pair={pair}
          code={pair ? pair[pair.active].code : code}
          onStart={() => {}}
          onSwitch={() => {}}
          onFocus={() => {}}
        />
      </StepHostContext>,
    );
  const first = panel(null);
  expect(first).toContain("Rest in chords");
  expect(first).toContain("Rest in bass");
  expect(first).toContain("Tempo only");
  for (const draft of choices) {
    const pair = startPair("oak", { code, assisted: false }, draft);
    const initial = panel(pair);
    if (!draft.label) {
      expect(initial).not.toContain("Hear original part alone");
      continue;
    }
    expect(initial).toContain("chord names inside the quotes");
    expect(initial).toContain("Hear original part alone");
    const updated = updatePair(pair, {
      code: draft.code.replace('chord("~")', 'chord("<Dm7 G7>")'),
      assisted: false,
    });
    expect(updated.first.code).toBe(code);
    expect(panel(updated)).toContain("Select my part");
  }
});

test("only plain shared chord strings on distinct audible parts gain these starts", () => {
  const a = 'const changes = "<G7 C>";';
  const keys = 'keys: chord(changes).voicing().s("piano")';
  const bass = 'bass: chord( changes ).rootNotes(2).s("upright")';
  const options = (...lines: string[]) => practiceStarts(lines.join("\n"), 96, "4/4");
  const mixed = options(a, keys, bass, 'drums: s("bd*4")', 'const melA = note("g4")', 'mel: melA.s("piano")');
  expect(mixed.map((s) => s.label)).toEqual(["drums", "melA", "keys", "bass", null]);
  expect(mixed[3]?.code).toContain('bass: chord( "~" ).rootNotes(2)');
  for (const sample of [
    [a, keys],
    [a, keys, `_${bass}`],
    [a, keys, keys, bass],
    [a, keys, `${bass}.stack(s("bd"))`],
    [a, keys, bass.replace("changes", "changes + other")],
    [a, a, keys, bass],
    [keys, a, bass],
    ["const changes = getProgression()", keys, bass],
    ['const changes = "<~ ~>"', keys, bass],
    [`const changes = \`<\${name} G7>\``, keys, bass],
  ])
    expect(options(...sample).map((s) => s.label)).toEqual([null]);
});
