// Real learner code through the grading realm and normalizer. Verify where the player directs the ear.
import { beforeAll, describe, expect, test } from "bun:test";
import { normalize } from "../normalize/nevent.ts";
import { initRealm } from "../runtime/realm.ts";
import { run } from "../testkit/run.ts";
import { CUSTOM_RULES } from "./rules.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function check(
  fn: string,
  params: Record<string, unknown>,
  lines: string,
  expected?: [string, number, RegExp],
) {
  const code = `setcpm(96/4)\n\n${lines}`;
  const ctx = { code, params: {}, meter: "4/4", key: { tonic: "C", mode: "major" }, bars: 16 } as const;
  const n = normalize(await run(code, { bars: ctx.bars }), ctx);
  const rule = CUSTOM_RULES[fn];
  if (!rule) throw new Error(`Missing ${fn}`);
  const row = rule(n, ctx, params);
  if (expected) {
    const [track, bar, detail] = expected;
    expect(row).toMatchObject({ ok: false, where: { track, bar } });
    expect(row.detail).toMatch(detail);
  } else expect(row.ok).toBe(true);
}
const chart = ["C", "G", "Am", "F"];
const chords = 'chords: chord("<C G Am F>").voicing().s("piano")';
const line = (bass: string, harmony = chords) => `${harmony}\nbass: note("<${bass}>").s("ebass")`;
const fn = "bass-against-chords";

describe("Pitches in the music", () => {
  test("drum samples cannot supply missing pitches, even mixed with piano on the same line", async () => {
    const goal = { part: "white" };
    const riff = 'mel: note("f4 d4 a4 e4")';
    await check("first-riff", goal, `${riff}.s("hh")`, ["mel", 1, /piano/]);
    await check("first-riff", goal, `${riff}.s("piano piano piano sd")`, ["mel", 1, /3 different/]);
    await check("first-riff", goal, `${riff}.s("piano vibes sine triangle")`);
    await check("first-riff", goal, 'mel: stack(note("f4 d4 a4 e4"), note("eb6").s("sd"))');
  });
  test("a pitched sample on the bass line still needs to sound like a bass note", async () => {
    const lowPart = 'bass: note("<d2 e2>").s("bd").bank("RolandTR808")';
    const params = { part: "root", chart: ["Dm", "Em"], band: true };
    await check(fn, params, lowPart, ["bass", 1, /pitched/]);
    await check(fn, params, 'bass: note("<d2 e2>").s("triangle")');
  });
});

describe("The bass in a loop", () => {
  test("the Band needs an audible low root even when other sound tools are unlocked", async () => {
    const goal = { part: "root", chart, band: true, soundingNotes: true };
    const low = line("c2 g2 a2 f2", "");
    await check(fn, goal, low.replace("ebass", "white"), ["bass", 1, /pitched/]);
    await check(fn, goal, `${low}.speed(0)`, ["bass", 1, /pitched/]);
    await check(fn, goal, `${low}.speed(2)`, ["bass", 2, /C1 to C3/]);
    await check(fn, goal, `${line("c3 g3 a3 f3", "")}.speed(.5)`);
    await check(fn, goal, `${low.replace("ebass", "sine")}.speed(2)`);
  });
  test("common tones can ring across the bar line while the bass changes", async () => {
    const params = { part: "root", chart: ["Dm", "F", "Bb", "Gm"] };
    const part = 'chords: note("<[d4,a4] [c4,a4] [d4,f4] [d4,g4]>,<f4@2 bb3@2>").s("rhodes")';
    await check(fn, params, line("d2 f2 bb1 g1", part));
    await check(fn, params, line("d2 f2 bb1 g1", `${part}.clip(.5)`), ["chords", 2, /Keep F/]);
    await check(fn, params, line("d2 f2 bb1 g1", part.replace("c4", "b3")), ["chords", 2, /Keep F/]);
    const legato = 'chords: chord("<Dm F Bb Gm>").voicing().legato(1.05)';
    await check(fn, params, line("d2 f2 bb1 g1", legato));
    await check("chord-loop", { ...params, part: "named" }, legato);
  });
  test("the Band supplies the chords, but each bass root must start on its own downbeat in the low register", async () => {
    const params = { part: "root", chart, band: true };
    await check(fn, params, line("c2 g1 a1 f1", ""));
    await check(fn, params, line("c2 ~ a1 f1", ""), ["bass", 2, /beat 1/]);
    await check(fn, params, line("c2 g2 a2 [f2 a3]", ""), ["bass", 4, /A3.*beat 3/]);
    await check(fn, params, line("c2 g1 a1 f1 c2 g1 a1 g1", ""), ["bass", 8, /root of F/]);
  });
  test("chord members and roots have distinct musical tests, and a chord on its own never supplies the bass", async () => {
    const roots = { part: "root", chart };
    const any = { part: "member", chart };
    await check(fn, roots, line("c2 g2 a2 f2"));
    await check(fn, any, line("e2 d2 c2 a1"));
    await check(fn, roots, line("e2 d2 c2 a1"), ["bass", 1, /root of C/]);
    await check(fn, any, line("c2 c2 c2 c2"), ["bass", 2, /note of G/]);
    await check(fn, any, line("c2 c2 c2 c2", 'chords: note("[c3,e3,g3]")'), ["chords", 2, /Keep G/]);
    await check(fn, roots, chords, ["bass", 1, /pitched/]);
    await check(fn, roots, `${chords}\nbass: s("bd")`, ["bass", 1, /pitched/]);
    await check(fn, roots, `${line("c2 g2 a2 f2")}.gain(0)`, ["bass", 1, /pitched/]);
    await check(fn, roots, line("c2 g2 a4 f2"), ["bass", 3, /below/]);
    await check(fn, roots, line("c2 [g2,d2] a2 f2"), ["bass", 2, /one bass note/]);
  });
  test("the lifted chorus accepts roots doubled by the piano, and checks the very last change", async () => {
    const params = { part: "root", chart: ["F", "Dm", "Bb", "C", "G", "Em", "C", "D"], doubleRoot: true };
    const chorus = (roots: string, plan = "F Dm Bb C G Em C D") =>
      line(roots, `chords: chord("<${plan}>").voicing().s("piano")`);
    await check(fn, params, chorus("f2 d3 bb2 c3 g2 e3 c3 d3"));
    await check(fn, params, chorus("f2 d4 bb2 c3 g2 e3 c3 d3"), ["bass", 2, /below the Dm/]);
    await check(fn, params, chorus("f2 d2 bb1 c2 g2 e2 c2 e2"), ["bass", 8, /root of D/]);
    await check(fn, params, chorus("f2 d2 bb1 c2", "F Dm Bb C"), ["chords", 5, /Keep G/]);
  });
  test("two stepwise inversions fit the same chart, an octave leap disguised by the note name does not", async () => {
    const params = { part: "walk", chart: chart.slice(0, 3) };
    await check(fn, params, line("c3 b2 a2 f2"));
    await check(fn, params, line("e2 d2 c2 f2"));
    await check(fn, params, line("c3 b1 a1 f2"), ["bass", 2, /step down/]);
  });
  test("a voiced cell can begin with a rest, move down to a fifth, or bounce between octaves", async () => {
    const params = { part: "cell", chart };
    await check(fn, params, line("[~ g1 c2 ~] g1 a1 f1"));
    await check(fn, params, line("[c2 c3] g1 a1 f1"));
    await check(fn, params, line("c2 g1 a1 f1"), ["bass", 1, /pair a root/i]);
    await check(fn, params, line("[c2 g2] [g2 b2] a1 f1"), ["bass", 2, /B2/]);
  });
  test("two different changes, including the return to bar 1, need a real step from the last beat", async () => {
    const params = { part: "approach", chart: ["C", "F", "C", "G"] };
    const vamp = (part: string) => line(part, 'chords: chord("<C F C G>").voicing().s("piano")');
    const whole = vamp("[c2 ~ ~ g1] f1 c2 [g1 ~ ~ d2]");
    await check(fn, params, whole);
    await check(fn, { ...params, halfStep: true }, whole, ["bass", 1, /half step/]);
    await check(fn, params, vamp("[c2 ~ e1 ~] f1 c2 [g1 ~ ~ b1]"), ["bass", 1, /beat 4/]);
    await check(fn, params, vamp("[c2 ~ ~ e2] f1 c2 [g1 ~ ~ b1]"), ["bass", 1, /beat 4/]);
    await check(fn, params, vamp("[c2 ~ ~ e1] f1 c2 g1 [c2 ~ ~ g1] f1 c2 g1"), ["bass", 2, /beat 4/]);
  });
});

test("kick and bass share an offbeat and at least three in four attacks, with a stricter optional challenge", async () => {
  const rule = "kick-with-bass";
  const duet = (kick: string, bass: string) => `kick: ${kick}\nbass: ${bass}`;
  const shared = duet('s("bd ~ ~ bd bd ~ ~ ~")', 'note("c2 ~ ~ c2 c2 ~ c2 ~")');
  await check(rule, {}, shared);
  await check(rule, { all: true }, shared, ["bass", 1, /beat 4/]);
  await check(rule, {}, duet('s("bd*4")', 'note("c2*4")'), ["bass", 1, /between beats/]);
  await check(rule, {}, duet('s("bd*8")', 's("bd*8")'), ["bass", 1, /pitched/]);
  await check(rule, {}, duet('note("c2*8")', 'note("c2*8")'), ["kick", 1, /kick drum/]);
});

describe("The eight-bar modal ending", () => {
  const fn = "modal-vamp";
  const params = { tonic: "D" };
  const vamp = (chart: string, riff: string) =>
    `chords: chord("${chart}").voicing().s("piano")\ngtr: note("${riff}").s("cleangtr")`;
  test("any part can carry the colour but a doubled sound is one beat", async () => {
    await check(fn, params, vamp("<D C>", "d4 a4"));
    await check(fn, params, vamp("Dm", "b3 d4 a4"));
    await check(fn, params, `${vamp("<D!7 C>", "d4 a4")}\nbass: note("<d2!7 c2>")`, [
      "gtr",
      1,
      /at least twice/,
    ]);
  });
  test("home stays on D in four of eight bars, with chords and a moving riff", async () => {
    await check(fn, params, vamp("<G!5 Dm!3>", "b3 d4"), ["chords", 1, /home chord/]);
    await check(fn, params, vamp("<G!4 Dm!4>", "b3 d4"));
    await check(fn, params, vamp("Dm", "b3*4"), ["gtr", 1, /second note/]);
    await check(fn, params, vamp("Dm", "[b3,d4]*4"), ["gtr", 1, /second note/]);
    await check(fn, params, vamp("Dm", "b3 d4").replace(".voicing()", ".voicing().gain(0)"), [
      "chords",
      1,
      /chords line/,
    ]);
    await check(fn, params, vamp("Dm", "<[b3 a3] [b3 f#4]>"), ["gtr", 2, /outside D Dorian/]);
  });
});

describe("A chord loop over the song's bass", () => {
  const rule = "chord-loop";
  test("holding a repeated chord still supplies the harmony when the chart stays put", async () => {
    const chart = ["Dm", "Dm", "F", "F"];
    const fingers = 'chords: note("<[d4,f4,a4]@2 [c4,f4,a4]@2>")';
    const names = 'chords: chord("<Dm F>").voicing().slow(2)';
    for (const [part, code] of [
      ["hand", fingers],
      ["named", names],
    ] as const) {
      await check(rule, { part, chart }, code);
      await check(rule, { part, chart }, `${code}.clip(.5)`, ["chords", 2, /Dm in bar 2/]);
      await check(rule, { part, chart }, `${code}.clip("<1!4 .5!4>")`, ["chords", 6, /Dm in bar 6/]);
    }
  });
  const hand = { part: "hand", chart };
  const named = { part: "named", chart };
  const comp = { part: "comp", chart };
  const keys = (pattern: string) => `chords: note("${pattern}").s("piano")`;
  const smooth = keys("<[c4,e4,g4] [b3,d4,g4] [c4,e4,a4] [c4,f4,a4]>");
  test("a smooth automatic voicing cannot earn hand placement, even through a constant", async () => {
    const automatic = chords.replace(".voicing()", '.dict("triads").voicing()');
    await check(rule, named, automatic);
    await check(rule, hand, automatic, ["chords", 1, /by hand/]);
    await check(rule, hand, `${automatic.replace("chords: ", "const harmony = ")}\nchords: harmony`, [
      "chords",
      1,
      /by hand/,
    ]);
    await check(rule, hand, `${smooth}\n${automatic.replace("chords:", "pad:")}`);
  });
  test("both routes require the heard chord, including after a sampler pitch change", async () => {
    for (const [part, code] of [
      ["hand", smooth],
      ["named", chords],
    ] as const) {
      const goal = { part, chart, soundingNotes: true };
      await check(rule, goal, code.replace("piano", "white"), ["chords", 1, /four chords/]);
      await check(rule, goal, `${code}.speed(0)`, ["chords", 1, /four chords/]);
      await check(rule, goal, `${code}.speed(1.5)`, ["chords", 1, /three notes/]);
      await check(rule, goal, `${code}.speed(.5)`);
    }
  });
  test("hand-leading reads each sounding voice, including held common tones and rearranged note lists", async () => {
    await check(rule, hand, smooth);
    await check(rule, hand, keys("<[g4,c4,e4] [g4,d4,b3] [a4,e4,c4] [a4,f4,c4]>"));
    await check(rule, hand, keys("<c4 b3 c4@2>,<e4 d4 e4 f4>,<g4@2 a4@2>"));
    await check(rule, hand, keys("<[c4,e4,g4] [c4,f4,a4]>"), ["chords", 2, /G in bar 2/]);
    await check(rule, hand, keys("<[c4,e4,g4] [g3,b3,d4] [a3,c4,e4] [f3,a3,c4]>"), [
      "chords",
      2,
      /leap from C4 to G3/,
    ]);
    await check(rule, hand, keys("<[c4,e4,g4] ~ ~ ~>"), ["chords", 2, /G in bar 2/]);
    const hand3 = { ...hand, maxMovePerVoice: 3, wrapMaxMovePerVoice: 4 };
    await check(rule, hand3, keys("<[c4,e4,g4] [b3,d4,g4] [a3,c4,e4] [a3,c4,f4]>"));
    await check(rule, hand3, keys("<[c4,e4,g4] [g3,b3,d4] [a3,c4,e4] [f3,a3,c4]>"), [
      "chords",
      2,
      /leap from C4 to G3/,
    ]);
  });
  test("the name and chord must agree, but the automatic voicing can have different note counts and registers", async () => {
    await check(rule, named, chords);
    await check(rule, named, 'chords: chord("<C G Am F>").dict("triads").anchor("e5").voicing().s("organ")');
    await check(rule, named, 'const loop=chord("<C G Am F>").voicing()\nchords: loop.s("rhodes")');
    await check(rule, named, 'chords: chord("<C G>").voicing().s("piano")', ["chords", 3, /Am in bar 3/]);
    await check(rule, named, `${smooth}\npad: chord("C").voicing().s("rhodes")`, ["chords", 1, /voicing/]);
    await check(rule, named, 'chords: chord("<C G Am F>").voicing().transpose(1).s("piano")', [
      "chords",
      1,
      /C in bar 1/,
    ]);
  });
  test("a sparse stab can answer the snare, but a tool on a different part or an unchanged rhythm leaves the task open", async () => {
    await check(rule, comp, `${smooth}.struct("~ x ~ ~")`);
    await check(rule, comp, `${smooth}.struct("x*4")`);
    await check(rule, comp, `${smooth}.struct("x")`, ["chords", 1, /after beat 1/]);
    await check(rule, comp, `${smooth}\nmel: note("c4").struct("~ x ~ x")`, ["chords", 1, /struct/]);
    await check(rule, comp, 'chords: note("c3").struct("~ x ~ x")', ["chords", 1, /three notes/]);
  });
});

describe("A phrase of triads", () => {
  const named = (line: string) => `chords: chord("<${line}>").voicing().s("piano")`;
  const rule = "triad-phrase";
  test("a later replay with sampler controls grades the pitches that actually sound", async () => {
    const p = { part: "minor", soundingNotes: true };
    const music = 'chords: note("<[d3,f3,a3] [f3,b3,d4] [b3,d4,g4] [g3,c4,e4]>")';
    await check(rule, p, `${music}.s("sine").speed(0).gain(.2)`);
    await check(rule, p, `${music}.s("piano").speed(.5)`);
    for (const effect of ['.s("white")', '.s("piano").speed(0)']) {
      await check(rule, p, music + effect, ["chords", 1, /complete chord/]);
    }
    await check(rule, p, `${music}.s("piano").speed(1.059463)`, ["chords", 2, /degree/]);
  });
  test("a minor chord and a new diatonic stack have distinct jobs in a loop", async () => {
    await check(rule, { part: "minor" }, named("C Am F G"));
    await check(rule, { part: "minor" }, named("Dm Dm Dm Dm"), ["chords", 2, /different chords/]);
    await check(rule, { part: "new" }, named("C Am F G"), ["chords", 2, /degree 2, 3 or 7/]);
    await check(rule, { part: "new" }, named("C Em F G"));
    await check(rule, { part: "new" }, named("C Dm ~ G"), ["chords", 3, /complete chord/]);
  });
  test("the answer must follow the restless triad, including C in the next song part", async () => {
    const p = { part: "restless" };
    await check(rule, p, named("C F Bo C"));
    await check(rule, p, named("C Am F Bo"));
    await check(rule, p, named("C F Bo Am"), ["chords", 3, /move straight to C/]);
    await check(rule, p, named("Bo Bo Bo Bo"), ["chords", 3, /change/]);
    await check(rule, p, 'chords: note("<[e4,g#4,c5] [f4,a4,c5] [c4,e4,g4] [f4,a4,c5]>")');
  });
  test("the chart has two free bars, while the moving bass can come from the stack or a separate part", async () => {
    await check(rule, { part: "chart" }, named("C F G Dm"));
    await check(rule, { part: "chart" }, named("C F Am C"), ["chords", 4, /Choose Dm/]);
    const p = { part: "inversion" };
    await check(rule, p, line("c2 b1 a1 f1"));
    await check(rule, p, line("c2 g1 a1 f1"), ["chords", 2, /putting B/]);
    await check(rule, p, line("c2 b2 a1 f1"), ["chords", 2, /step apart/]);
  });
  test("the four-bar close needs an away chord in its place. The eight-bar pair needs a waiting bar 4", async () => {
    const functions = { part: "functions" };
    const cadence = { part: "cadence" };
    await check(rule, functions, named("Em F G7 C"));
    await check(rule, functions, named("Am Dm G C"));
    await check(rule, functions, named("C Am G C"), ["chords", 2, /away/]);
    await check(rule, functions, named("C F G Cm"), ["chords", 4, /C major/]);
    await check(rule, cadence, named("C F C G Am Dm G7 C"));
    await check(rule, cadence, named("C F G C Am Dm G C"), ["chords", 4, /waiting/]);
    await check(rule, cadence, named("C F C G Am Dm F C"), ["chords", 7, /bar 7/]);
    await check(rule, cadence, line("c2 f2 c2 g2 a2 d2 g2 g2", named("C F C G Am Dm G C")), [
      "chords",
      8,
      /C or E/,
    ]);
  });
});

describe("The tune the learner takes into the song", () => {
  const shape = "melody-shape";
  test("joining the melody needs an actual connection on the sounding line", async () => {
    const goal = { part: "joined" };
    const line = 'mel: note("f4 e4 d4 c4").s("piano")';
    const miss: [string, number, RegExp] = ["mel", 1, /join/i];
    for (const code of [
      line,
      `${line}.legato(.2)`,
      `${line}.legato(1.5)`,
      `${line}.legato(1).clip(.4)`,
      `${line}\nbass: note("c3 g3").legato(1)`,
      'mel: note("c4 ~ d4 ~").legato(1)',
      'mel: note("c4 c4 c4 c4").legato(1)',
    ])
      await check(shape, goal, code, miss);
    await check(shape, goal, `${line}.legato(1)`);
    await check(shape, goal, 'const tune = note("c4 [e4 f4] ~ g4").legato(1)\nmel: tune.s("piano")');
    await check(shape, goal, `${line}.legato("1 .4 .4 .4")`);
  });
  test("a returning learner can use unlocked constants and ranges for scale degrees", async () => {
    const p = { part: "reach" };
    await check(shape, p, 'const up = 8\nmel: n(up).scale("G3:major")');
    await check(shape, p, 'const top = 8\nconst up = top\nmel: n(up).scale("G3:major")');
    await check(shape, p, 'const up = n(8)\nmel: up.scale("G3:major")');
    await check(shape, p, 'const phrase = "4 8 3"\nmel: n(phrase).scale("C4:major")');
    await check(shape, p, 'mel: n("8 .. 5").scale("C4:major")');
  });
  test("the opening can use the song's melody role without pooling unrelated parts", async () => {
    const p = { part: "opening" };
    const line = 'note("<[a4 b4] [a4 b4 ~]>")';
    await check(shape, p, `melody: ${line}`);
    await check(shape, p, `$0: ${line}`);
    await check(shape, p, `bass: ${line}`, ["mel", 1, /two different/]);
    await check(shape, p, 'melody: note("a4 g4")', ["melody", 2, /Answer/]);
    await check(shape, p, `mel: note("a4 g4")\nvox: ${line}`, ["mel", 2, /Answer/]);
    await check(shape, p, `mel: note("~")\nmelody: ${line}`, ["mel", 1, /two different/]);
  });
  test("a simultaneous chord repeated unchanged does not move between staff pitches", async () => {
    const p = { part: "staff" };
    await check("first-riff", p, 'mel: note("[e4,g4] [g4,e4]")', ["mel", 1, /Move between/]);
    await check("first-riff", p, 'mel: note("e4 e5")');
    await check("first-riff", p, 'mel: note("[e4,a4] [g4,a4]")');
  });
  test("steps and leaps are assessed on the four requested bars", async () => {
    const p = { part: "steps" };
    // The restart at bar 5 is not a fourth move in a four-note phrase.
    await check(shape, p, 'mel: note("<g4 a4 b4 d5>")');
    await check(shape, p, 'mel: note("<g4 a4 b4 c5>")', ["mel", 2, /one leap/]);
  });
  const tune = (notes: string, key = "C4:major") => `mel: n("<${notes}>").scale("${key}").s("piano")`;
  test("a change of rhythm can answer the opening, but another instrument cannot", async () => {
    const p = { part: "opening" };
    await check(shape, p, tune("[0 2] [0 ~ 2]"));
    await check(shape, p, tune("0 1"));
    await check(shape, p, tune("[0 2] [0 2]"), ["mel", 2, /Answer/]);
    await check(shape, p, 'mel: note("<[c4 e4] [f4 ab4]>")', ["mel", 2, /white key/]);
    await check(shape, p, 'mel: s("bd*4")', ["mel", 1, /note names/]);
  });
  test("a suitable vocal span can start below do and needs real movement", async () => {
    const p = { part: "range" };
    await check(shape, p, tune("-1 4"));
    await check(shape, p, tune("0 6"), ["mel", 2, /11 half steps/]);
    await check(shape, p, tune("0 7"), ["mel", 1, /two different/]);
    await check(shape, p, tune("0 0"), ["mel", 1, /two different/]);
  });
  test("the by-numbers tune needs both steps and a leap", async () => {
    const p = { part: "steps" };
    await check(shape, p, tune("0 [1 2] 4 [3 2]"));
    await check(shape, p, tune("0 1 2 1"), ["mel", 2, /one leap/]);
    await check(shape, p, tune("0 4 5 0"), ["mel", 2, /moves are steps/]);
    await check(shape, p, tune("[0 1 2] 4 5 5"), ["mel", 3, /bars 3–4/]);
  });
  test("the unfinished half on 2, 5 or 7 can ring across bar 4, with a different opening in bar 5", async () => {
    const p = { part: "open" };
    for (const degree of [1, 4, 6]) await check(shape, p, tune(`0 2 ${degree}@2 5 3 0@2`, "G3:major"));
    await check(shape, p, tune("0 2 4 0 3 2 1 0"), ["mel", 4, /Pause/]);
    await check(shape, p, tune("0 2 4 1 3 2 1 4 0"), ["mel", 8, /home/]);
    await check(shape, p, tune("0 2 4 1 3 2 0 ~"), ["mel", 8, /hold/]);
  });
  test("the high point can fall at either edge of the second half", async () => {
    const p = { part: "high" };
    await check(shape, p, tune("0 1 2 3 4 3 2 [1 0]"));
    await check(shape, p, tune("0 1 2 3 4 5 6 7"));
    await check(shape, p, tune("0 1 2 3 4 4 3 [2 1 0]"), ["mel", 6, /highest note comes back/]);
    await check(shape, p, tune("0 1 2 3 2 1 2 [1 0]"), ["mel", 4, /highest note/]);
    await check(shape, p, tune("0 1 2 3 4 5 6 5"), ["mel", 8, /degree 1/]);
  });
  test("the tritone can resolve across the loop, into a third or sixth in either register", async () => {
    const keys = (notes: string) => `keys: note("<${notes}>")`;
    await check("clash-release", {}, keys("[c4,e4] [b3,f4]"));
    await check("clash-release", {}, keys("[f3,b3] [e3,c4]"));
    await check("clash-release", {}, keys("[b3,f4] [c4,d4]"), ["keys", 1, /rest/]);
    await check("clash-release", {}, keys("[b3 f4] [c4,e4]"), ["keys", 2, /same moment/]);
  });
  test("doubling a note by an octave cannot disguise an unresolved clash", async () => {
    const pair = (after: string) => `keys: note("[f4,b4] [${after}]")`;
    await check("clash-release", {}, pair("d4,a4,d5"));
    await check("clash-release", {}, pair("g3,g4"));
    await check("clash-release", {}, pair("f4,b4,f5"), ["keys", 1, /rest/]);
    await check("clash-release", {}, pair("g3,ab3,g4"), ["keys", 1, /rest/]);
  });
  test("let notes overlap for legato, but the clash must release while the answer plays", async () => {
    const overlap = (length: number) => `keys: note("[b3,f4] [e4,g4]").legato("${length} 1")`;
    await check("clash-release", {}, overlap(1.1));
    await check("clash-release", {}, overlap(2), ["keys", 1, /hold|shorten|release/i]);
  });
  test("strong landings follow the chart. The notes between them are free", async () => {
    const p = { part: "landing", chart };
    const duet = (notes: string) => `${chords}\nmel: note("<${notes}>")`;
    await check("chord-loop", p, duet("[e4 f#4 g4 ~] b4 [~ a4] f4"));
    await check("chord-loop", p, duet("c4 c4 c4 c4"), ["mel", 2, /Move/]);
    await check("chord-loop", p, duet("c4 b4 ~ f4"), ["mel", 3, /beat 1 or 3/]);
    await check("chord-loop", p, duet("c4 a4 b4 d4"), ["mel", 2, /note of G/]);
    await check("chord-loop", p, duet("c4 b4 a4 f4").replace("C G Am F", "C"), ["chords", 2, /G/]);
  });
  test("the riff may return in a new octave, but each handoff and every answer counts", async () => {
    const duet = (call: string, reply: string) => `mel: note("<${call}>")\nvox: note("<${reply}>")`;
    const call = "c3 eb3 ~ ~ c4 eb4 ~ ~ c3 eb3 ~ ~";
    const reply = "~ ~ f4 c4 ~ ~ g4 c4 ~ ~ [f4 ~] c4";
    await check("riff-replies", {}, duet(call, reply));
    await check("riff-replies", {}, duet(call, reply.replace("[f4 ~]", "f4")), [
      "vox",
      11,
      /different answer/,
    ]);
    await check("riff-replies", {}, duet("c3 eb3 ~ ~", "~ ~ ~ ~"), ["vox", 3, /answer/]);
    await check("riff-replies", {}, duet(call.replace("c4 eb4", "c4 d4"), reply), ["mel", 5, /Repeat/]);
    await check("riff-replies", {}, duet("c3 eb3 c3 ~", reply), ["mel", 3, /Rest/]);
    await check("riff-replies", {}, duet("c3 eb3@2 ~", reply), ["mel", 3, /Rest/]);
  });
});

describe("A solo in the trio", () => {
  const fn = "solo-on-chart";
  const played = (changes: string[], melody: string, voices = ".voicing()") =>
    `const changes = "<${changes.join(" ")}>"\n\nchords: chord(changes)${voices}.s("rhodes")\nbass: chord(changes).rootNotes(2).s("upright")\nmel: note("<${melody}>").s("vibes")`;
  test("guide tones can tie across changes, with a rootless hand or a full one", async () => {
    const changes = ["Cm7", "F7", "Bb^7", "Bb^7"];
    const params = { part: "guides", changes, maxMoveSemis: 2 };
    const piece = played(changes, "eb4@2 d4@2", '.dict("guidetones").voicing()');
    await check(fn, params, piece);
    await check(fn, params, played(changes, "[bb4 g4] a4 a4 a4", '.voicing().struct("~ x ~ x")'));
    await check(fn, params, piece.replace(/^bass:.*$/m, ""), ["bass", 1, /root of Cm7/]);
    await check(fn, params, piece.replace(".voicing()", '.voicing().gain("<1 0 1 1>")'), ["chords", 2, /F7/]);
    await check(fn, params, played(changes, "eb4 a4 a4 a4"), ["mel", 2, /6 half steps/]);
  });
  test("the second key has to arrive in the tune as well as the accompaniment", async () => {
    const changes = ["Am7", "D7", "G^7", "G^7", "Cm7", "F7", "Bb^7", "Bb^7"];
    const params = { part: "scales", changes };
    await check(fn, params, played(changes, "a4 f#4 b4 ~ eb4 a4 bb4 ~"));
    await check(fn, params, played(changes, "a4 f#4 b4 ~ c5 d5 g4 a4"), ["mel", 5, /Bring out B♭/]);
    await check(fn, params, played(changes, "a4 f#4 b4 ~ c5 ~ ~ ~"), ["mel", 5, /two different/]);
    await check(fn, params, played(changes, "a4 f#4 b4 ~ eb4 b4 bb4 ~"), ["mel", 6, /scale over F7/]);
    await check(fn, params, played(changes, "a4 f#4 b4 ~ eb4 a4 bb4 ~").replace("Cm7 F7", "Am7 D7"), [
      "chords",
      5,
      /Cm7/,
    ]);
  });
  test("a ballad needs two colour notes in each half, with motion between notes", async () => {
    const changes = ["Fm9", "Bb13", "Eb^9", "Eb^9", "Fm9", "Bb13", "Eb^9", "Eb^9"];
    const params = { part: "ballad", changes };
    const ballad = (line: string) => played(changes, line, '.dict("ireal-ext").voicing()');
    await check(fn, params, ballad("g4 c5 ~ eb5"));
    await check(fn, params, ballad("g4 c5 f4 c5 ab4 f4 g4 g4"), ["mel", 5, /0 of 2 colours/]);
    await check(fn, params, ballad("c5"), ["mel", 1, /second note/]);
    await check(fn, params, ballad("g4 [~ c5 ~ ~ ~ ~ ~ ~] ~ eb5"), ["mel", 1, /1 of 2/]);
  });
});

describe("Arrangement and rhythm across the phrase", () => {
  test("a middle chord is only part of the register task", async () => {
    const tune = 'mel: note("<e4 c5 e4 b4>")';
    const bass = 'bass: note("<a1 f1 c2 g1>")';
    const keys = 'chords: note("<[a3,e4] [f3,a3] [c4,e4] [g3,d4]>")';
    const trio = [bass, keys, tune].join("\n");
    await check("register-trio", {}, trio);
    await check("register-trio", {}, keys, ["bass", 1, /sounding notes/]);
    await check("register-trio", {}, trio.replace("b4", "b3"), ["mel", 4, /C4–C7/]);
    await check("register-trio", {}, trio.replace("[c4,e4] [g3,d4]", "c4 g3"), ["chords", 3, /together/]);
  });
  test("both melodic voices move even when the second voice is very slow", async () => {
    const p = { melody: "mel", counter: "vox", moving: true, minIndependence: 0.5 };
    const duet = (part: string) => `mel: note("e5 d5 c5 b4")\nvox: note("<${part}>")`;
    await check("counter-melody", p, duet("e4@2 f4@2"));
    await check("counter-melody", p, duet("e4 e3"), ["vox", 1, /two note names/]);
    await check("counter-melody", p, duet("e4 f4 ~ ~"), ["vox", 3, /bars 3–4/]);
  });
  test("the gaps must be filled with pitched notes on each part and in each bar", async () => {
    const p = { tracks: ["bass", "keys", "gtr"], minCover: 8, minOwn: 2, maxShared: 0.25, pitched: true };
    const groove =
      'bass: note("c2 ~ g2 ~ c2 ~ ~ ~")\nkeys: note("~ c4 ~ e4 ~ ~ c4 ~")\ngtr: note("~ ~ ~ ~ ~ a4 ~ c4")';
    await check("interlock", p, groove);
    await check("interlock", p, groove.replace('note("c2 ~ g2 ~ c2 ~ ~ ~")', 's("bd ~ bd ~ bd ~ ~ ~")'), [
      "bass",
      1,
      /pitched/,
    ]);
    await check("interlock", p, `${groove}.mask("<1 1 1 0>")`, ["gtr", 4, /bar 4/]);
  });
  test("both sides of every clave have to sound, not only the first three hits", async () => {
    const p = { track: "mel", clave: "perc", min: 3, voice: "tune" };
    const clave = 'perc: s("<[rim ~ ~ rim ~ ~ rim ~] [~ ~ rim ~ rim ~ ~ ~]>")';
    const tune = 'mel: note("<[e4 ~ ~ g4 ~ ~ c5 ~] [~ ~ b4 ~ g4 ~ ~ ~]>")';
    const music = [clave, tune].join("\n");
    await check("clave-aligned", p, music);
    await check("clave-aligned", p, `${music}.mask("<1!7 0>")`, ["mel", 8, /bar 8/]);
    await check("clave-aligned", p, music.replace(clave, `${clave}.mask("<1!4 0!4>")`), ["perc", 5, /bar 5/]);
    const montuno = `${music.replace("mel:", "keys:")}\nbass: note("<c2 g1>")`;
    const m = { ...p, track: "keys", voice: "montuno" };
    await check("clave-aligned", m, montuno, ["keys", 1, /together/]);
    await check("clave-aligned", m, montuno.replace(/([a-g]\d)/g, "[$1,f3]"));
  });
});

const piece = (plan: string, track = "mel", tune = "c5 d5") =>
  `const changes = "<${plan}>"\n\nchords: chord(changes).voicing().s("piano")\nbass: chord(changes).rootNotes(2).s("ebass")\n${track}: note("${tune}").s("piano")`;

describe("A colour against a home chord", () => {
  const name = "colour-phrase";
  test("Dorian works with seventh shells, full triads or inversions, but G alone has no minor home", async () => {
    const p = { home: "Dm", colour: "G" };
    await check(name, p, piece("Dm7 G7"));
    await check(
      name,
      p,
      piece("Dm G").replace("chord(changes).voicing()", 'note("<[f3,a3,d4] [b3,d4,g4]>")'),
    );
    await check(name, p, piece("G"), ["chords", 1, /home chord.*Dm/]);
    await check(
      name,
      p,
      piece("Dm G").replace('mel: note("c5 d5")', 'mel: note("c5 d5").mask("<1!4 0!4>")'),
      ["mel", 5, /bars 5–8/],
    );
    await check(name, p, piece("Dm Gm"), ["chords", 2, /Let G sound/]);
  });
  test("the modal note gets a home and a moving line", async () => {
    const p = { home: "G", track: "gtr", tone: "F", bassHome: true };
    await check(name, p, piece("G", "gtr", "f4 g4"));
    await check(name, p, piece("G", "gtr", "f4 f3"), ["gtr", 1, /two note names/]);
    await check(name, p, piece("C", "gtr", "f4 g4"), ["bass", 1, /G in the bass/]);
    const q = { home: "Em", track: "gtr", tone: "F", neighbour: true };
    await check(name, q, piece("Em", "gtr", "e4 f4 g4"));
    await check(name, q, piece("Em", "gtr", "f4 e4 d4"));
    await check(name, q, piece("Em", "gtr", "e4 g4 f4 a4"), ["gtr", 1, /half step/]);
  });
  test("B on the beat or held across it brings out F Lydian", async () => {
    const p = { home: "F", tone: "B", pad: true, accent: true };
    const lydian = (notes: string) => piece("F", "mel", notes).replace("chords:", "pad:");
    await check(name, p, lydian("c5 b4"));
    await check(name, p, lydian("c5 b4@2 a4@5"));
    await check(name, p, lydian("c5 b4 a4@6"), ["mel", 1, /on a beat/]);
  });
  test("the four-bar opening is over before a late E-flat", async () => {
    const p = { home: "C", colour: "Eb", bars: 4 };
    await check(name, p, piece("C F Eb C"));
    await check(name, p, piece("C F Am C Eb F G C"), ["chords", 2, /first 4 bars/]);
  });
  test("the chorus climb can spread over three bars or share the penultimate bar", async () => {
    const p = { home: "C", climb: true };
    await check(name, p, piece("C G Am F C Ab Bb C"));
    await check(name, p, piece("C G Am F C G [Ab Bb] C"));
    await check(name, p, piece("C G Am F C G [Bb Ab] C"), ["chords", 7, /in order/]);
    await check(name, p, piece("C G Am F C G F [Ab Bb C@14]"), ["chords", 8, /at least one beat/]);
    await check(name, p, piece("C Ab Bb C C C C C"), ["chords", 5, /second half/]);
  });
  test("a Picardy ending needs minor home earlier and a full beat of stable major at the end", async () => {
    const p = { home: "Am", picardy: true };
    await check(name, p, piece("Am Dm F E Am Dm E [E A]"));
    await check(name, p, piece("A D F E A D E A"), ["chords", 1, /Am/]);
    await check(name, p, piece("Am Dm F E Am Dm E A7"), ["chords", 8, /seventh/]);
    await check(name, p, piece("Am Dm F E Am Dm E [Am@15 A]"), ["chords", 8, /full beat/]);
  });
});

describe("A tune in the minor loop", () => {
  const name = "chart-phrase";
  test("the relative key has a moving ending, and the original first half is welcome", async () => {
    const p = { part: "relative", chart: ["Am", "Em", "F", "Dm"] };
    const track = (plan: string, mel: string) => piece(plan, "mel", mel);
    await check(name, p, track("C G Am F Am Em F Dm", "<e4 d4 c4 c4 c4 b3 a3 [d4 a3]>"));
    await check(name, p, track("Am Em F Dm", "<e4 d4 c4 a3>"));
    await check(name, p, track("C G Am F", "<e4 d4 c4 a3>"), ["chords", 5, /Am/]);
    await check(name, p, track("Am Em F Dm", "<c4 e4 c4 a3 a3 a3 a3 a3>"), ["mel", 8, /move between notes/]);
  });
  test("the three lowered degrees must be in the tune itself", async () => {
    const p = { part: "verse", chart: ["Am", "Dm", "F", "Em"] };
    await check(name, p, piece("Am Dm F Em", "mel", "c4 f4 g4"));
    await check(name, p, piece("Am Dm F Em", "mel", "c4 f4"), ["mel", 1, /G, te/]);
    await check(
      name,
      p,
      piece("Am Dm F Em", "mel", "c4 f4 g4").replace("rootNotes(2)", 'rootNotes(2).mask("<1!6 0 1>")'),
      ["bass", 7, /root of F/],
    );
  });
  test("the major lift can precede the minor chords, but one major cannot be counted twice", async () => {
    const p = { part: "major-lift" };
    await check("triad-phrase", p, piece("F C Am Dm"));
    await check("triad-phrase", p, piece("F Am F Dm"), ["chords", 3, /two different major/]);
    await check("triad-phrase", p, piece("F C G C"), ["chords", 1, /minor chord/]);
  });
  test("zero-duration arpeggiated chords fail cleanly instead of producing Infinity/NaN", async () => {
    const arpZero = 'chords: chord("<C F G C>").voicing().arp("0 1 2").clip(0).s("piano")';
    await check("triad-phrase", { part: "functions" }, arpZero, ["chords", 1, /complete chord/]);
  });
  test("the descent can double speed when both parts move together", async () => {
    const p = { part: "descent", chart: ["Am", "G", "F", "E"], bars: 4 };
    const walk = piece("[Am G] [F E]");
    await check(name, p, walk);
    await check(name, p, walk.replace("chord(changes).rootNotes(2)", 'note("<a1 g1 f1 e1>")'), [
      "bass",
      1,
      /beat 3/,
    ]);
    await check(name, p, piece("Am G F E").replace("chord(changes).rootNotes(2)", 'note("<a1 g2 f2 e2>")'), [
      "bass",
      2,
      /Walk down/,
    ]);
  });
  test("the final rise can be syncopated, but F sharp and G sharp in isolation do not resolve", async () => {
    const p = { part: "climb", chart: ["Am", "Dm", "E", "Am"], bars: 4 };
    const end = (tune: string) => piece("Am Dm E Am", "mel", tune);
    await check(name, p, end("<a3 d4 [e4 f#4 ~ g#4] [~ a4]>"));
    await check(name, p, end("<a3 d4 [e4 f#4 ~ g#4] [~ a3]>"), ["mel", 3, /half step/]);
    await check(name, p, end("<a3 d4 [g#4 f#4] a4>"), ["mel", 3, /Climb/]);
    await check(name, p, end("<a3 d4 e4 a4 a3 d4 [f#4 g#4] a4>"), ["mel", 3, /bar 3/]);
  });
  test("a blue riff can use any of the three notes over the vamp", async () => {
    const p = { part: "blues", chart: ["C", "F"], bars: 4 };
    for (const flat of ["eb4", "gb4", "bb4"]) await check(name, p, piece("C F", "gtr", `c4 ${flat}`));
    await check(name, p, piece("C F", "gtr", "eb3"), ["gtr", 1, /move/]);
    await check(name, p, piece("C F", "gtr", "<c3 f3 c3 f3 eb3>"), ["gtr", 1, /first four bars/]);
  });
  test("the leading tone pulls to minor across a loop or inside it, with the bass", async () => {
    const p = { seventh: false };
    await check("minor-turn", p, piece("Am F C E"));
    await check("minor-turn", p, piece("Am F C G Am F E Am"));
    await check(
      "minor-turn",
      p,
      piece("Am F C G Am F E Am").replace("chord(changes).rootNotes(2)", 'note("<a1 f1 c2 g1>")'),
      ["bass", 7, /E major/],
    );
    await check("minor-turn", p, piece("Am Em F G"), ["chords", 3, /E major/]);
  });
  test("a diminished seventh can change inversion. A diminished triad does not count", async () => {
    const p = { seventh: true };
    await check("minor-turn", p, piece("Am7 F^7 Bm7b5 E7"));
    await check("minor-turn", p, piece("Am7 F^7 Dm7 G#o7"));
    await check("minor-turn", p, piece("Am F^7 Dm7 G#o7"));
    await check(
      "minor-turn",
      p,
      piece("Am7 F^7 Dm7 G#o7").replace(
        "chord(changes).voicing()",
        'note("<[a3,c4,e4,g4] [f3,a3,c4,e4] [d3,f3,a3,c4] [b3,d4,f4,g#4]>")',
      ),
    );
    await check("minor-turn", p, piece("Am7 F^7 Dm7 G#o"), ["chords", 3, /first four bars/]);
    await check("minor-turn", p, piece("Am7 F^7 Bm7b5 Dm7"), ["chords", 3, /E7/]);
  });
});

describe("The first drum and piano phrases", () => {
  test("eighth-note groups are heard halfway through the beat, and equal thirds miss it", async () => {
    const split = CUSTOM_RULES["split-beat"];
    if (!split) throw new Error("Missing split-beat");
    for (const [pattern, want] of [
      ["bd [~ bd] ~ sd", true],
      ["bd [bd*2] ~ sd", true],
      ["[bd bd bd] sd bd sd", false],
      ["[bd sd bd sd]", false],
    ] as const) {
      const code = `drums: s("${pattern}")`;
      const ctx = { code, params: {}, meter: "4/4", bars: 4 } as const;
      const n = normalize(await run(code, { bars: 4 }), ctx);
      expect(split(n, ctx, { halves: true }).ok).toBe(want);
    }
  });
  test("a shorter hit and the hold must actually sound", async () => {
    for (const event of ["cr@2 bd sd", "cr _ bd sd", "bd sd [cr]@2"])
      await check("held", { contrast: true }, `drums: s("${event}")`);
    await check("bars-differ", { fourth: true }, 'drums: s("<[bd sd bd sd]!3 [bd sd bd [sd lt]]>")');
    const fill = CUSTOM_RULES["bars-differ"];
    if (!fill) throw new Error("Missing bars-differ");
    const code = 'drums: s("<bd sd>")';
    const ctx = { code, params: {}, meter: "4/4", bars: 4 } as const;
    expect(fill(normalize(await run(code, { bars: 4 }), ctx), ctx, { fourth: true })).toMatchObject({
      ok: false,
      where: { bar: 4 },
    });
  });
  test("C at three heights and four letters are different skills", async () => {
    const riff = (tune: string) => `mel: note("${tune}").s("piano")`;
    await check("first-riff", { part: "octaves" }, riff("c3 c4 c5"));
    await check("first-riff", { part: "octaves" }, riff("c4 e4 g4 a4"), ["mel", 1, /C sounds/]);
    await check("first-riff", { part: "white" }, riff("c4 e4 g4 a4"));
    await check("first-riff", { part: "white" }, riff("c3 c4 c5 c6"), ["mel", 1, /four/]);
    await check("first-riff", { part: "white" }, riff("<[c4 e4 g4 a4] eb4>"), ["mel", 2, /white key/]);
    await check("first-riff", { part: "staff" }, riff("f5 e4"));
    await check("first-riff", { part: "staff" }, riff("<[e4 g4] d4>"), ["mel", 2, /below E4/]);
  });
  test("a single line can change height, and side parts cannot supply a missing riff", async () => {
    const p = { moveRiff: true, fromTrack: "mel", rhythm: "any" };
    await check("transposed-copy", p, 'mel: note("60 64 67 ~").transpose("<0 -5>")');
    await check("transposed-copy", p, 'mel: note("c4 e4")\nvox: note("c4 ~ e4 ~").transpose(7)');
    await check("transposed-copy", p, 'mel: note("c4")\nvox: note("c4").transpose(7)', [
      "mel",
      1,
      /two different/,
    ]);
    await check(
      "transposed-copy",
      { together: true, fromTrack: "mel", otherSound: true, semis: [0, 12, -12], minRatio: 1 },
      'vox: note("c5 e5").s("sine")\nmel: note("c4 e4").s("piano")',
    );
  });
  test("each sung call leaves an entire bar on mel, even if a guide answers on vox", async () => {
    const p = { part: "echo" };
    await check("first-riff", p, 'mel: note("<[[e4,g4] [e4,g4]] ~>")', ["mel", 1, /two different/]);
    await check("first-riff", p, 'mel: note("<[e4 g4] ~>")\nvox: note("<~ [e4 g4]>")');
    await check("first-riff", p, 'mel: note("<[e4 g4] [f4 d4]>")', ["mel", 2, /echo/]);
    await check("first-riff", p, 'mel: note("<[e4 g4] ~ [d4 c4] [c4 d4]>")', ["mel", 4, /echo/]);
  });
  test("the room belongs to the opening on mel, in any key or rhythm", async () => {
    const p = { control: "room", track: "@melody", above: 0.02, share: 0.5, opening: true };
    await check("control-set", p, 'mel: note("<[d4 d4] [eb4 f4]>").s("piano").room(.2)');
    await check("control-set", p, 'mel: note("c4 e4 f4 g4").s("piano").room(.05)');
    await check("control-set", p, 'mel: note("c4").s("piano").room(.4)', ["mel", 1, /first four notes/]);
    await check("control-set", p, 'mel: note("c4 e4 f4 g4").s("piano").room("<0!8 .3!8>")', [
      "mel",
      1,
      /first eight bars/,
    ]);
  });
});

describe("A phrase becomes a section, then a song", () => {
  const arrangement = "arrangement-goal";
  test("an answer can move one scale step with unequal distances, but must bring back both bars", async () => {
    const question = (copy: string, ending = "c5") =>
      `mel: note("<[e4 g4] [a4 b4] c5 d5 ${copy} g4 ${ending}>")`;
    const p = { openingBars: 2 };
    await check("question-answer", p, question("[f4 a4] [b4 c5]"));
    await check("question-answer", p, question("[d4 f4] [g4 a4]"));
    await check("question-answer", p, question("[e4 g4] [~ a4 b4]"), ["mel", 5, /rhythm/]);
    await check("question-answer", p, question("[e4 g4] [g4 a4]"), ["mel", 5, /every note/]);
    await check("question-answer", p, question("[e4 g4] [a4 b4]", "d5"), ["mel", 8, /home/]);
  });
  const verse = `const chordsVerse = note("<[e3,g3,c4] [a3,c4,e4] [a3,c4,f4] [g3,b3,d4]>")
const chordsChorus = note("<[a3,c4,f4] [g3,b3,d4] [g3,c4,e4]@2>")
const bassVerse = note("<[c2 ~ g2 c2] a1 f2 g2>")
const bassChorus = note("<f2 g2 c2@2>")
chords: arrange([4, chordsVerse], [4, chordsChorus], [4, chordsVerse], [4, chordsChorus]).s("rhodes")
bass: arrange([4, bassVerse], [4, bassChorus], [4, bassVerse], [4, bassChorus]).s("ebass")
mel: note("<e4 c5 a4 g4>").s("piano")`;
  test("inversions, fills and held chords work from note names alone", async () => {
    const p = { part: "verse" };
    await check(arrangement, p, verse);
    await check(arrangement, p, verse.replace("<f2 g2 c2@2>", "<f2 b2 c2@2>"), ["bass", 6, /root.*bar 6/]);
    await check(arrangement, p, verse.replace("g3,b3,d4", "a3,c4,e4"), ["chords", 4, /G/]);
    await check(arrangement, p, verse.replace("e4 c5 a4 g4", "e4 e5 e4 e5"), ["mel", 1, /two different/]);
  });
  test("the bridge needs a real tune and a way home, even with correct section names", async () => {
    const bridge = `const chordsA = chord("<C F G C>").voicing()
const chordsB = chord("<Am F Dm G7>").voicing()
const melA = note("<g4 a4 b4 c5>")
const melB = note("<[c5 e5] a4 f4 d4>")
chords: arrange([4,chordsA],[4,chordsA],[4,chordsB],[4,chordsA]).s("piano")
mel: arrange([4,melA],[4,melA],[4,melB],[4,melA]).s("rhodes")`;
    const p = { part: "bridge" };
    await check(arrangement, p, bridge);
    await check(arrangement, p, bridge.replace("Dm G7", "Dm Am"), ["chords", 12, /G in bar 12/]);
    await check(arrangement, p, bridge.replace("[c5 e5] a4 f4 d4", "g4 a4 b4 c5"), ["mel", 9, /own tune/]);
    // Flexible section labels: "bridge" alias and [8, ...A] split into two 4-bar A sections.
    const bridgeFlex = `const chordsA = chord("<C F G C>").voicing()
const chordsBridge = chord("<Am F Dm G7>").voicing()
const melA = note("<g4 a4 b4 c5>")
const melBridge = note("<[c5 e5] a4 f4 d4>")
chords: arrange([8,chordsA],[4,chordsBridge],[4,chordsA]).s("piano")
mel: arrange([8,melA],[4,melBridge],[4,melA]).s("rhodes")`;
    await check(arrangement, p, bridgeFlex);
  });
  test("intro accepts inline masked/silence intro before verse -> chorus without *Intro consts", async () => {
    const introFlex = `const chordsVerse = chord("<C Am F G>").voicing()
const chordsChorus = chord("<F G C C>").voicing()
const bassVerse = note("<c2 a1 f2 g2>")
const bassChorus = note("<f2 g2 c2 c2>")
const melVerse = note("<e4 c5 a4 g4>")
const melChorus = note("<a4 b4 c5 g4>")
chords: arrange([4, chordsVerse], [4, chordsVerse], [4, chordsChorus]).s("piano")
bass: arrange([4, bassVerse.mask("<0 0 1 1>")], [4, bassVerse], [4, bassChorus]).s("ebass")
mel: arrange([4, silence], [4, melVerse], [4, melChorus]).s("rhodes")`;
    await check(arrangement, { part: "intro" }, introFlex);
    const bareVerse = introFlex
      .replace('bassVerse.mask("<0 0 1 1>")', "bassVerse")
      .replace("silence", "melVerse");
    await check(arrangement, { part: "intro" }, bareVerse, ["chords", 1, /intro → verse → chorus/]);
  });
  test("colour-phrase accepts rootless .dict('lefthand').voicing() when bass supplies the root", async () => {
    const dorian = `chords: chord("<Dm7 G7 Dm7 G7>").dict("lefthand").voicing().s("rhodes")
bass: note("<d2 g1 d2 g1>").s("ebass")
mel: note("<[d4 f4 a4 b4] [g4 b4 d5 a4]>").s("piano")`;
    await check("colour-phrase", { bars: 4, home: "Dm", tone: "B", colour: "G" }, dorian);
  });
  test("a written riser and a new line work without a gain curve or a busier drum part", async () => {
    const build = `const chordsVerse = chord("<C Am F G>").voicing()
const chordsBuild = chordsVerse
const chordsChorus = chord("<F G C C>").voicing()
const bassVerse = note("<c2 a1 f2 g2>")
const bassBuild = bassVerse
const bassChorus = note("<f2 g2 c2 c2>")
const fxBuild = note("<c4 d4 f4 a4>")
const melChorus = note("<a4 b4 e5 c5>")
chords: arrange([4,chordsVerse],[4,chordsBuild],[4,chordsChorus]).s("piano")
bass: arrange([4,bassVerse],[4,bassBuild],[4,bassChorus]).s("ebass")
fx: arrange([4,silence],[4,fxBuild],[4,silence]).s("sawtooth")
mel: arrange([4,silence],[4,silence],[4,melChorus]).s("rhodes")`;
    const p = { part: "build" };
    await check(arrangement, p, build);
    await check(arrangement, p, build.replace("c4 d4 f4 a4", "a4 f4 d4 c4"), ["fx", 5, /grow/]);
    await check(arrangement, p, build.replace(/^mel:.*$/m, ""), ["bass", 9, /Compare/]);
  });
});
