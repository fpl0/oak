import { expect, test } from "bun:test";
import { lintOak } from "@oak/grader";
import { toolbox } from "../../../content/toolbox.ts";
import { chordHelp, soundHelp } from "./sound-help.ts";

function find(code: string) {
  const { diagnostics } = lintOak(
    code,
    {
      profile: "studio",
      unlocked: new Set(),
      meter: "4/4",
      key: null,
      allowPreview: true,
      transcription: true,
    },
    toolbox,
  );
  return diagnostics.map((d) => ({ ...d, where: { code: [d.range] } }));
}

test("suggestions replace only unknown sound atoms, including sample suffixes", () => {
  const code =
    '// pizz\\nbass: note("c2 d2").sound("pizz")\\nmel: note("c4").s("guitar")\\ndrums: s("bd [snare:2 hh]")'.replaceAll(
      "\\n",
      "\n",
    );
  const names = ["pizz", "guitar", "snare"];
  let current = code;
  for (const name of names) {
    const fix = soundHelp(current, find(current));
    if (!fix) throw Error(name);
    expect(fix.name).toBe(name);
    for (const choice of fix.choices)
      expect(soundHelp(`mel: note("c3").s("${choice}")`, find(`mel: note("c3").s("${choice}")`))).toBeNull();
    current = `${current.slice(0, fix.from)}${fix.choices[0]}${current.slice(fix.to)}`;
  }
  expect(current).toContain("// pizz\nbass:");
  expect(current).toContain('sound("upright")');
  expect(current).toContain('s("acgtr")');
  expect(current).toContain('s("bd [sd:2 hh]")');
  expect(soundHelp(current, find(current))).toBeNull();
});
test("stale findings, comments and uncatalogued methods never become instrument edits", () => {
  const code = '// .s("guitar")\nmel: note("c4").s("piano").leslie(1)';
  expect(soundHelp(code, find(code))).toBeNull();
  expect(soundHelp(code, find(code.replace("piano", "pizz")))).toBeNull();
});

test("chordHelp suggests and replaces non-voicing chord names like Gmaj7 -> G^7", () => {
  const code = 'chords: chord("<Gmaj7 Am7>").voicing().s("piano")';
  const fix = chordHelp(code, find(code));
  expect(fix).not.toBeNull();
  expect(fix?.sym).toBe("Gmaj7");
  expect(fix?.suggest).toBe("G^7");
  expect(fix?.label).toBe("chords");
  if (!fix?.suggest) throw Error("expected Gmaj7 -> G^7 suggestion");
  const repaired = `${code.slice(0, fix.from)}${fix.suggest}${code.slice(fix.to)}`;
  expect(repaired).toBe('chords: chord("<G^7 Am7>").voicing().s("piano")');
  expect(chordHelp(repaired, find(repaired))).toBeNull();
});

test("chordHelp ignores already-voicing aliases, comments, and stale spans", () => {
  const aliasCode = 'chords: chord("<C- F>").voicing().s("piano")';
  expect(chordHelp(aliasCode, find(aliasCode))).toBeNull();
  const commentCode = '// chord("<Gmaj7>")\nchords: chord("<G^7>").voicing().s("piano")';
  expect(chordHelp(commentCode, find(commentCode))).toBeNull();
  expect(chordHelp(commentCode, find(commentCode.replace("G^7", "Gmaj7")))).toBeNull();
});
