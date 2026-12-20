import { expect, test } from "bun:test";
import { normalizedCode } from "../../../content/validate/harness.ts";
import { handChords, samePlayedNotes } from "./hand-chords.ts";

async function hear(code: string, bars = 8) {
  const result = await normalizedCode(code, { bars, meter: "4/4" });
  if (!result.ok) throw Error(result.error);
  return result.n.all;
}

for (const pattern of ["<Em G Am Bm Em C B Em>", "<Em [G Am] Bm@2 ~ C [B ~] Em>", "<F^7 Bb7 Gm7 C7>", "G"]) {
  test(`turn my own ${pattern} into editable notes without changing the music`, async () => {
    const code = `// chords: chord("A").voicing()
setcpm(96/4)
melody: note("<g4 e4>").s("rhodes")
  chords: chord("${pattern}").voicing().sound("piano").gain(.65).room(.15) // try fewer notes
bass: note("e2")`;
    const events = await hear(code);
    const edit = handChords(code, events, null);
    if (!edit) throw Error(`missing voicing ${pattern}`);
    expect(edit.widest).toBeGreaterThan(1);
    expect(edit.code).toContain('  chords: note("');
    expect(edit.code).toContain('// chords: chord("A").voicing()');
    expect(edit.code).toContain('.sound("piano").gain(.65).room(.15) // try fewer notes');
    const played = await hear(edit.code);
    expect(samePlayedNotes(events, played)).toBe(true);
    expect(samePlayedNotes(events, played.slice(1))).toBe(false);
    expect(handChords(edit.code, played, null)).toBeNull();
  });
}
test("no partial rewriting of unheard or pitch-shifted chords", async () => {
  const code = 'keys: chord("<Em G Am>").voicing().s("piano")';
  expect(handChords(code, await hear(code, 2), null)).toBeNull();
  const moved = `${code}.add(12)`;
  expect(handChords(moved, await hear(moved), null)).toBeNull();
});
