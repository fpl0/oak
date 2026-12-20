// Sound families (contracts §7.3, track A): `fam.snd.params` (what changed in the sound between bar 1 and
// bar 2: filter cutoff, resonance, attack, release, reverb, delay, or two of them) and `fam.snd.roles`
// (which instrument plays the bass, the pad or the lead; which part muddies the bass).
import { type KeySpec, R, rat } from "@oak/content-kit";
import { buildPiece, fmtNum, type TrackSpec } from "../build.ts";
import { mod, spellMidi, stepToMidi } from "../kernel.ts";
import { above, rn, voiceProgression } from "../music.ts";
import { atom, chordOf, line, type Node, rest, seq } from "../pat.ts";
import { cueOf, type GenCtx, type Generator, jitter, pickKey, pickTempo, trialOf } from "./common.ts";

// --- fam.snd.params -----------------------------------------------------------------------------

/** One audible change: the Strudel control, its superdough name, the value in bar 1 and in bar 2. */
interface Change {
  id: string;
  label: string;
  control: string;
  internal: string;
  from: number | string;
  to: number | string;
  /** Extra controls the change needs to be heard (a delay's time and feedback). */
  with?: Record<string, { internal: string; value: number }>;
}
export const SOUND_CHANGES: Readonly<Record<string, Change>> = {
  brighter: {
    id: "brighter",
    label: "Brighter (filter opened)",
    control: "lpf",
    internal: "cutoff",
    from: 700,
    to: 3200,
  },
  darker: {
    id: "darker",
    label: "Darker (filter closed)",
    control: "lpf",
    internal: "cutoff",
    from: 3200,
    to: 700,
  },
  resonance: {
    id: "resonance",
    label: "A ringing peak (resonance up)",
    control: "lpq",
    internal: "resonance",
    from: 1,
    to: 10,
  },
  "slow-attack": {
    id: "slow-attack",
    label: "Softer start (longer attack)",
    control: "attack",
    internal: "attack",
    from: 0.005,
    to: 0.25,
  },
  "long-release": {
    id: "long-release",
    label: "Longer tail (longer release)",
    control: "release",
    internal: "release",
    from: 0.05,
    to: 0.9,
  },
  room: { id: "room", label: "More room (reverb)", control: "room", internal: "room", from: 0, to: 0.8 },
  delay: {
    id: "delay",
    label: "Echoes (delay)",
    control: "delay",
    internal: "delay",
    from: 0,
    to: 0.55,
    with: {
      delaytime: { internal: "delaytime", value: 0.375 },
      delayfeedback: { internal: "delayfeedback", value: 0.45 },
    },
  },
  triangle: {
    id: "triangle",
    label: "Triangle wave (soft, woody)",
    control: "s",
    internal: "s",
    from: "sine",
    to: "triangle",
  },
  square: {
    id: "square",
    label: "Square wave (hollow, odd harmonics)",
    control: "s",
    internal: "s",
    from: "sine",
    to: "square",
  },
  sawtooth: {
    id: "sawtooth",
    label: "Sawtooth wave (bright, all harmonics)",
    control: "s",
    internal: "s",
    from: "sine",
    to: "sawtooth",
  },
  saturated: {
    id: "saturated",
    label: "Saturated (warmer, thicker)",
    control: "distort",
    internal: "distort",
    from: 0,
    to: 2,
  },
  crushed: {
    id: "crushed",
    label: "Bit-crushed (grainy, lo-fi)",
    control: "crush",
    internal: "crush",
    from: 16,
    to: 4,
  },
  vibrato: {
    id: "vibrato",
    label: "Vibrato (pitch wavers)",
    control: "vib",
    internal: "vib",
    from: 0,
    to: 5,
    with: { vibmod: { internal: "vibmod", value: 0.45 } },
  },
  tremolo: {
    id: "tremolo",
    label: "Tremolo (loudness pulses)",
    control: "tremolosync",
    internal: "tremolosync",
    from: 0,
    to: 4,
    with: { tremolodepth: { internal: "tremolodepth", value: 0.8 } },
  },
  phaser: {
    id: "phaser",
    label: "Phaser (colour sweeps)",
    control: "phaser",
    internal: "phaserrate",
    from: 0,
    to: 2,
    with: { phaserdepth: { internal: "phaserdepth", value: 0.75 } },
  },
};
/** The changes each category asks about. */
export const CHANGES_OF: Readonly<Record<string, string[]>> = {
  cutoff: ["brighter", "darker"],
  resonance: ["resonance"],
  "attack-release": ["slow-attack", "long-release"],
  "room-delay": ["room", "delay"],
  "two-changes": [],
  wave: ["triangle", "square", "sawtooth"],
  grit: ["saturated", "crushed"],
  modulation: ["vibrato", "tremolo", "phaser"],
};

/** Base values every bar starts from, so a change is the only difference between the bars. */
const BASE: Readonly<Record<string, { internal: string; value: number }>> = {
  lpf: { internal: "cutoff", value: 1800 },
  lpq: { internal: "resonance", value: 1 },
  attack: { internal: "attack", value: 0.005 },
  release: { internal: "release", value: 0.05 },
  room: { internal: "room", value: 0 },
  delay: { internal: "delay", value: 0 },
};

export const soundParams: Generator = {
  name: "sound-params",
  generate(ctx) {
    const key: KeySpec = pickKey(ctx, "major");
    const openChanges = ctx.level.categories
      .filter((c) => ctx.openCategories.includes(c) || c === ctx.category)
      .flatMap((c) => CHANGES_OF[c] ?? []);
    const distinctControls = new Set(
      openChanges.map((id) => SOUND_CHANGES[id]?.control).filter((c): c is string => Boolean(c)),
    ).size;
    let picked: Change[];
    if (ctx.category === "two-changes") {
      // Two changes on different controls.
      const pool = ctx.rng.shuffle(distinctControls >= 2 ? openChanges : Object.keys(SOUND_CHANGES));
      const first = SOUND_CHANGES[pool[0] as string] as Change;
      const second = pool
        .map((id) => SOUND_CHANGES[id] as Change)
        .find((c) => c.control !== first.control) as Change;
      picked = [first, second];
    } else {
      picked = [SOUND_CHANGES[ctx.rng.pick(CHANGES_OF[ctx.category] ?? ["brighter"])] as Change];
    }
    // The same phrase twice: bar 1 with the base sound, bar 2 with the change.
    // Modulation holds each note across two beats (4 slots with rests) so vibrato/tremolo/phaser are heard.
    const sustained =
      ctx.category === "modulation" ||
      picked.some((c) => c.id === "vibrato" || c.id === "tremolo" || c.id === "phaser");
    const waveChange = picked.find((c) => c.control === "s");
    const steps = sustained
      ? ctx.rng.pick([
          [0, null, 4, null],
          [4, null, 2, null],
          [0, null, 2, null],
        ])
      : ctx.rng.pick([
          [0, 2, 4, 2],
          [0, 4, 2, 4],
          [4, 2, 0, null],
          [0, null, 4, null],
        ]);
    const names = steps.map((s) => (s === null ? null : spellMidi(stepToMidi(s, key, 3), key).code));
    const bar1: Record<string, number | string> = {};
    const bar2: Record<string, number | string> = {};
    const controls: Record<string, number | Node> = {};
    for (const [control, b] of Object.entries(BASE)) {
      const change = picked.find((c) => c.control === control);
      const baseVal = control === "lpf" && waveChange ? 8000 : b.value;
      const v1 = change ? change.from : baseVal;
      const v2 = change ? change.to : baseVal;
      bar1[b.internal] = v1;
      bar2[b.internal] = v2;
      // Print the actual filter and envelope settings. Omit unused sends.
      if (v1 !== 0 || v2 !== 0)
        controls[control] = v1 === v2 ? (v1 as number) : { t: "alt", items: [atom(v1), atom(v2)] };
    }
    for (const c of picked) {
      if (!(c.control in BASE)) {
        if (c.from !== 0) bar1[c.internal] = c.from;
        bar2[c.internal] = c.to;
        controls[c.control] = { t: "alt", items: [atom(c.from), atom(c.to)] };
      }
      for (const [control, w] of Object.entries(c.with ?? {})) {
        controls[control] = w.value;
        if (c.from !== 0) bar1[w.internal] = w.value;
        bar2[w.internal] = w.value;
      }
    }
    const distorted = picked.some((c) => c.id === "saturated");
    const resonant = picked.some((c) => c.id === "resonance");
    const baseGain = jitter(ctx, waveChange ? 0.35 : ctx.category === "grit" ? 0.45 : 0.6);
    // Compensate loudness on bar 2 when saturated or resonant so grit/resonance is heard as timbre, not volume.
    const bar2Scale = (distorted ? 0.65 : 1) * (resonant ? 0.7 : 1);
    const gain: number | Node =
      bar2Scale < 1
        ? {
            t: "alt",
            items: [atom(fmtNum(baseGain)), atom(fmtNum(Math.round(baseGain * bar2Scale * 1000) / 1000))],
          }
        : baseGain;
    const track: TrackSpec = {
      label: "synth",
      src: "note",
      pat: line(names),
      ...(waveChange ? {} : { s: ctx.rng.pick(["sawtooth", "square"]) }),
      gain,
      controls,
    };
    const bpm = pickTempo(ctx);
    // At every tempo, let a 250 ms attack develop, then leave a gap before
    // the 375 ms echo. Both bars use the same gate, including dry trials.
    const gate = sustained ? 1800 : Math.round((0.27 * bpm * 1000) / 60);
    controls.clip = gate / 1000;
    const piece = buildPiece({ bpm, bars: 2, tracks: [track] });
    for (const e of piece.events) {
      e.clipDur = R.mul(e.dur, rat(gate, 1000));
      if (waveChange && R.toNum(e.onset) >= 1) e.s = String(waveChange.to);
    }
    const options = [
      ...new Set(
        ctx.category === "two-changes" && distinctControls < 2 ? Object.keys(SOUND_CHANGES) : openChanges,
      ),
    ];
    return trialOf(piece, { choice: picked.map((c) => c.id) }, cueOf(ctx), {
      mode: "choice",
      multi: picked.length > 1,
      options,
      optionLabels: Object.fromEntries(options.map((o) => [o, (SOUND_CHANGES[o] as Change).label])),
      controlsByBar: [bar1, bar2],
      prompt: picked.length > 1 ? "Bar 2 changed in two ways. Which two?" : "What changed in bar 2?",
    });
  },
};

// --- fam.snd.roles ------------------------------------------------------------------------------

/**
 * The instruments of each role, all unlocked by U10.CP (A2's gate, contracts §4.3): the stimulus never plays a
 * sound the learner has not met by name (no vibes before J1.L01, no trumpet before U15.L05).
 */
export const ROLE_SOUNDS = {
  bass: ["ebass", "upright", "fingerbass"],
  pad: ["pad", "strings", "organ"],
  lead: ["piano", "acgtr", "square"],
} as const;
type Role = keyof typeof ROLE_SOUNDS;
/** Fixed answers in A2.L01's words, the same on every trial (lessons and warm-ups ask the same question). */
export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  bass: "The bass (the low line)",
  pad: "The pad (the held chords)",
  lead: "The lead (the tune)",
};
export const MASK_LABELS = {
  pad: "The chords: they sit down in the bass's octave",
  lead: "The tune: it sits down in the bass's octave",
  none: "Neither: the bass has its octave to itself",
} as const;

export interface FrontEvent {
  track: string;
  t: number;
  dur: number;
  midi: number;
  gain: number;
}

/** Equal post-sound gain and a unique winner by distinct bar patterns, independent of register/rate. */
export function frontChecks(events: readonly FrontEvent[]): Record<Role, boolean> {
  const roles: Role[] = ["bass", "pad", "lead"];
  const counts = roles.map((role) => {
    const track = role === "lead" ? "mel" : role;
    const bars = Array.from({ length: 4 }, (_, b) =>
      events.filter((e) => e.track === track && Math.floor(e.t) === b),
    );
    if (bars.some((bar) => bar.length === 0)) return 0;
    return new Set(
      bars.map((bar) =>
        bar
          .map((e) => `${e.t % 1}|${e.dur}|${e.midi}`)
          .sort()
          .join(" "),
      ),
    ).size;
  });
  const gains = events.map((e) => e.gain);
  const equal = gains.length > 0 && gains.every((g) => g > 0 && Math.abs(g - (gains[0] as number)) < 1e-9);
  return Object.fromEntries(
    roles.map((role, i) => [
      role,
      equal && (counts[i] as number) > 1 && counts.every((n, j) => i === j || (counts[i] as number) > n),
    ]),
  ) as Record<Role, boolean>;
}

function frontTrial(ctx: GenCtx) {
  const key = pickKey(ctx, "major");
  const front = ctx.rng.pick(["bass", "pad", "lead"] as const);
  const highPad = ctx.rng.next() < 0.5;
  // Keep bass in its idiomatic low register (F1–E2) and place both upper parts two and three octaves above
  // the bass tonic so neither pad nor lead produces unintended low-interval mud against the bass.
  const baseOct = stepToMidi(0, key, 2) >= 41 ? 1 : 2;
  const octaves = {
    bass: baseOct,
    pad: highPad ? baseOct + 3 : baseOct + 2,
    lead: highPad ? baseOct + 2 : baseOct + 3,
  };
  const sounds = {
    bass: ctx.rng.pick(ROLE_SOUNDS.bass),
    pad: ctx.rng.pick(ROLE_SOUNDS.pad),
    lead: ctx.rng.pick(ROLE_SOUNDS.lead),
  };
  // Rate must sometimes agree with the answer and sometimes oppose it; the pad keeps held chords.
  const busy =
    front === "pad"
      ? ctx.rng.pick(["bass", "lead"])
      : ctx.rng.next() < 0.5
        ? front
        : front === "bass"
          ? "lead"
          : "bass";
  const rates = {
    bass: busy === "bass" ? 8 : ctx.rng.pick([2, 4]),
    pad: 1,
    lead: busy === "lead" ? 8 : ctx.rng.pick([2, 4]),
  };
  const changes = ctx.rng.shuffle([0, 1, 2, 3]);
  const tracks: TrackSpec[] = (["bass", "pad", "lead"] as const).map((role) => ({
    label: role === "lead" ? "mel" : role,
    src: "note",
    pat: {
      t: "alt",
      items: Array.from({ length: 4 }, (_, bar) => {
        const offset = role === front ? (changes[bar] as number) : 0;
        const name = (degree: number) => spellMidi(stepToMidi(degree + offset, key, octaves[role]), key).code;
        return role === "pad"
          ? chordOf([0, 2, 4].map(name))
          : line(Array.from({ length: rates[role] }, (_, i) => name(i % 2 === 0 ? 0 : 2)));
      }),
    },
    s: sounds[role],
    // The pack supplies each sound's own level; no role gets an additional loudness cue.
    gain: 0.55,
  }));
  const piece = buildPiece({ bpm: pickTempo(ctx), bars: 4, tracks });
  const checks = frontChecks(
    piece.events.map((e) => ({
      track: e.track,
      t: e.onset[0] / e.onset[1],
      dur: e.dur[0] / e.dur[1],
      midi: e.midi as number,
      gain: e.gain,
    })),
  );
  if (!checks[front] || Object.values(checks).filter(Boolean).length !== 1)
    throw new Error("ambiguous front part");
  return trialOf(piece, { choice: [front] }, cueOf(ctx), {
    mode: "choice",
    key,
    options: Object.keys(ROLE_LABELS),
    optionLabels: ROLE_LABELS,
    front,
    sounds,
    // W5, owner item 9: the question is only the one the answer is built on (the part with the most distinct bars);
    // "in front" also asked about the fast, high part, which rate and register set against the answer on purpose.
    prompt: "Which part changes most from bar to bar?",
  });
}

const DENSITY_OPTIONS = ["thickens", "thins", "steady"] as const;
const DENSITY_LABELS: Readonly<Record<(typeof DENSITY_OPTIONS)[number], string>> = {
  thickens: "Gets thicker (more notes and parts)",
  thins: "Gets thinner (fewer notes and parts)",
  steady: "Stays the same density",
};

function densityTrial(ctx: GenCtx) {
  const key = pickKey(ctx, "major");
  const sounds = {
    bass: ctx.rng.pick(ROLE_SOUNDS.bass),
    pad: ctx.rng.pick(ROLE_SOUNDS.pad),
    lead: ctx.rng.pick(ROLE_SOUNDS.lead),
  };
  const change = ctx.rng.pick(DENSITY_OPTIONS);
  const startThick = change === "thins" || (change === "steady" && ctx.rng.next() < 0.5);
  const endThick = change === "thickens" || (change === "steady" && startThick);
  const chords = [rn("1", "maj"), rn("6", "min"), rn("4", "maj"), rn("5", "maj")];
  const voiced = voiceProgression(chords, key);
  const bassBar = (i: number, thick: boolean): Node => {
    const r = spellMidi(above((voiced[i] as (typeof voiced)[number]).rootPc, 33), key).code;
    return thick ? line([r, r, r, r, r, r, r, r]) : line([r, null, r, null]);
  };
  const padBar = (i: number, thick: boolean): Node => {
    const c = chordOf(
      (voiced[i] as (typeof voiced)[number]).midis.slice(1).map((m) => spellMidi(m, key).code),
    );
    return thick ? seq([c, c, c, c]) : seq([c]);
  };
  const leadBar = (i: number, thick: boolean): Node => {
    if (!thick) return seq([rest]);
    const deg = [0, 5, 3, 4][i] as number;
    return line([0, 2, 4, 2].map((s) => spellMidi(stepToMidi(s + deg, key, 4), key).code));
  };
  const pair = (mk: (i: number, thick: boolean) => Node): Node => ({
    t: "alt",
    items: [mk(0, startThick), mk(1, startThick), mk(2, endThick), mk(3, endThick)],
  });
  const piece = buildPiece({
    bpm: pickTempo(ctx),
    bars: 4,
    tracks: [
      { label: "bass", src: "note", pat: pair(bassBar), s: sounds.bass, gain: jitter(ctx, 0.8) },
      { label: "pad", src: "note", pat: pair(padBar), s: sounds.pad, gain: jitter(ctx, 0.45) },
      { label: "mel", src: "note", pat: pair(leadBar), s: sounds.lead, gain: jitter(ctx, 0.65) },
    ],
  });
  return trialOf(piece, { choice: [change] }, cueOf(ctx), {
    mode: "choice",
    key,
    options: [...DENSITY_OPTIONS],
    optionLabels: DENSITY_LABELS,
    density: change,
    sounds,
    prompt: "Listen to bars 1–2, then bars 3–4. How does the texture change?",
  });
}

const CHOP_OPTIONS = ["reordered", "stuttered", "original"] as const;
const CHOP_LABELS: Readonly<Record<(typeof CHOP_OPTIONS)[number], string>> = {
  reordered: "Slices reordered (beats 2 and 3 swapped)",
  stuttered: "Slice stuttered (beat 4 repeats beat 2 in eighths)",
  original: "Original order (not chopped)",
};

function choppingTrial(ctx: GenCtx) {
  const kind = ctx.rng.pick(CHOP_OPTIONS);
  const s0 = atom("bd");
  const s1 = atom("sd");
  const s2 = seq([atom("bd"), atom("hh")]);
  const s3 = atom("oh");
  const bar1 = seq([s0, s1, s2, s3]);
  const bar2 =
    kind === "reordered"
      ? seq([s0, s2, s1, s3])
      : kind === "stuttered"
        ? seq([s0, s1, s2, seq([s1, s1])])
        : seq([s0, s1, s2, s3]);
  const piece = buildPiece({
    bpm: pickTempo(ctx),
    bars: 2,
    tracks: [{ label: "drums", src: "s", pat: { t: "alt", items: [bar1, bar2] }, gain: jitter(ctx, 0.75) }],
  });
  return trialOf(piece, { choice: [kind] }, cueOf(ctx), {
    mode: "choice",
    options: [...CHOP_OPTIONS],
    optionLabels: CHOP_LABELS,
    chopping: kind,
    prompt: "Bar 1 plays the recorded four-beat break. How was bar 2 chopped?",
  });
}

/**
 * `fam.snd.roles` (A2.L01, content/specs/A2.md). Level 1 "roles": two bars of bass, pad and lead, then two bars
 * with one of them gone; which part dropped out? Level 2 "masking": one of the upper parts dropped into the
 * bass's register (close thirds under C3, or the tune two octaves down), or neither; which one crowds the bass?
 * The clean mix is the near miss of each muddy one (the same notes, the register changed).
 */
export const soundRoles: Generator = {
  name: "sound-roles",
  generate(ctx) {
    if (ctx.category === "front") return frontTrial(ctx);
    if (ctx.category === "density") return densityTrial(ctx);
    if (ctx.category === "chopping") return choppingTrial(ctx);
    const key = pickKey(ctx, "major");
    const sounds = {
      bass: ctx.rng.pick(ROLE_SOUNDS.bass),
      pad: ctx.rng.pick(ROLE_SOUNDS.pad),
      lead: ctx.rng.pick(ROLE_SOUNDS.lead),
    };
    const chords = [rn("1", "maj"), rn("6", "min"), rn("4", "maj"), rn("5", "maj")];
    const masking = ctx.category === "masking";
    const muddy: Role | "none" = masking ? ctx.rng.pick(["pad", "lead", "none"] as const) : "none";
    const voiced = voiceProgression(chords, key);
    // A muddy part sits in the bass's own octave (C2–B2, where the bass's roots A1–A♭2 sound): every note
    // folded into it. The clean mix keeps the pad around middle C and the tune an octave above.
    const fold = (m: number): number => 36 + mod(m - 36, 12);
    const padNotes = voiced.map((v) =>
      muddy === "pad" ? [...new Set(v.midis.slice(1).map(fold))].sort((a, b) => a - b) : v.midis.slice(1),
    );
    const padBars = padNotes.map((ns) => seq([chordOf(ns.map((m) => spellMidi(m, key).code))]));
    const bassBars = voiced.map((v) =>
      line([spellMidi(above(v.rootPc, 33), key).code, null, spellMidi(above(v.rootPc, 33), key).code, null]),
    );
    const leadBars = chords.map((_c, i) =>
      line(
        [0, 2, 4, 2].map((s) => {
          const m = stepToMidi(s + ([0, 5, 3, 4][i] as number), key, 4);
          return spellMidi(muddy === "lead" ? fold(m) : m, key).code;
        }),
      ),
    );
    const dropped: Role | null = masking ? null : ctx.rng.pick(["bass", "pad", "lead"] as const);
    // Roles: bars 3–4 repeat bars 1–2 without the dropped part (a rest in its place).
    const lineOf = (role: Role, bars: Node[]): Node => {
      if (dropped !== role) return { t: "alt", items: bars };
      return { t: "alt", items: [bars[0] as Node, bars[1] as Node, seq([rest]), seq([rest])] };
    };
    const piece = buildPiece({
      bpm: pickTempo(ctx),
      bars: 4,
      tracks: [
        { label: "bass", src: "note", pat: lineOf("bass", bassBars), s: sounds.bass, gain: jitter(ctx, 0.8) },
        { label: "pad", src: "note", pat: lineOf("pad", padBars), s: sounds.pad, gain: jitter(ctx, 0.45) },
        { label: "mel", src: "note", pat: lineOf("lead", leadBars), s: sounds.lead, gain: jitter(ctx, 0.65) },
      ],
    });
    if (masking) {
      const options = Object.keys(MASK_LABELS);
      return trialOf(piece, { choice: [muddy] }, cueOf(ctx), {
        mode: "choice",
        key,
        options,
        optionLabels: MASK_LABELS,
        muddy,
        sounds,
        prompt: "Does a part crowd the bass's register? Which one?",
      });
    }
    const options = Object.keys(ROLE_LABELS);
    return trialOf(piece, { choice: [dropped as Role] }, cueOf(ctx), {
      mode: "choice",
      key,
      options,
      optionLabels: ROLE_LABELS,
      dropped,
      sounds,
      prompt: "Bars 3 and 4 lose one part. Which part dropped out?",
    });
  },
};
