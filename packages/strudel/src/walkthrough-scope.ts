// The walkthrough scope (spec docs/superpowers/specs/2026-11-26-walkthroughs-design.md §5.4): inside a walkthrough the
// video's sample packs and the creator's whole helper script (Switch Angel's `prebake.strudel`) load on top of Oak's
// own pack, and the walkthrough sounds like the video (her gain curve and defaults apply). Leaving restores Oak exactly:
// the sound map, the gain curve, superdough's defaults, the window globals and the Strudel scope and Pattern methods
// the script added or changed.
//
// What Strudel main offers to snapshot (docs/spikes.md s-main, "Gain curve and defaults"):
// - the gain curve has no getter, so it is not read back: leaving sets the curve in force at entry, which is the
//   identity because nothing in Oak sets one (and learner code cannot: `setGainCurve` is superdough's, outside the
//   strict lint's names). Entry checks that by probing `applyGainCurve` at 0.25/0.5/1 and warns when it is not the
//   identity. The helper's `setGainCurve` is bound to superdough's own, so her curve applies inside.
// - defaults: `getDefaultValue(key)` per key (no listing): the module-init keys plus every key the helper names
//   through `setDefault`/`setDefaultValue`/`setDefaultValues` (bound to recording wrappers). After the helper, the
//   scope calls `resetDefaultValues()` as strudel.cc does after every evaluation, so `setDefault('gain', 1)` is
//   audible. Leaving: `resetDefaults()` + `resetDefaultValues()`, then every snapshotted value that differs is set
//   back with `setDefaultValue`.
// - globals, the Strudel scope (`strudelScope`, where `register` puts its curried function) and `Pattern.prototype`:
//   own property names at entry, and the descriptors the helper itself changed (read right before and after it runs).
//   Leaving deletes every name added since entry and puts back what the helper changed. A value changed later by someone else (the repl re-injects
//   `.p`, `cpm`, `setcps` on every evaluation) is left alone: restoring it would bring back a stale repl's closure.
// - what strudel.cc's REPL gives a prebake script and step code that Oak's realms lack (Task 14):
//   - the tempo calls (`setCpm`/`setcpm`/`setCps`/`setcps`) the helper makes at its top level, bound to the scope's
//     tempo: it is recorded (`walkthroughCps()`) and set on the tempo control a host registered
//     (`setWalkthroughTempo`, the render frame's own scheduler). Leaving sets the control back to its tempo at entry;
//   - `$:` lines in the helper (`.p('$')`): while the helper runs, `.p` is a stand-in that returns the line, as
//     strudel.cc's next evaluation hushes whatever its prebake labelled;
//   - `slider(...)` (the transpiler writes `sliderWithID`) as its initial value, when nothing else provides one. It
//     is a name added inside the scope, so leaving takes it away.
import * as core from "@strudel/core";
import { transpiler } from "@strudel/transpiler";
import * as webaudio from "@strudel/webaudio";
import { assertLocal, loadSampleMap } from "./pack.ts";

export interface WalkthroughScopeSpec {
  /** The walkthrough's files route, ending in `/`: `/api/walkthroughs/<id>/files/`. Each path is ONE encoded segment. */
  publicRoot: string;
  /** Paths relative to the walkthrough's folder (`deps/pack/strudel.json`, `deps/pack/`), as the def declares them. */
  sampleMaps: { json: string; base: string }[];
  /** Oak's pinned copy of the creator's helper script, or null. */
  helperSource: string | null;
  /** Names the helper calls that Oak binds to a no-op (`midi`, `audioin`). */
  helperStubs: string[];
}

type Curve = (value: number) => number;
type Leave = () => void;

const identity: Curve = (v) => v;
/** The values the fingerprint reads the gain curve at. */
const CURVE_PROBES = [0.25, 0.5, 1] as const;
/** superdough.mjs `defaultDefaultValues` at module init (docs/spikes.md s-main). */
const DEFAULT_KEYS = [
  "s",
  "gain",
  "postgain",
  "density",
  "channels",
  "phaserdepth",
  "shapevol",
  "distortvol",
  "distorttype",
  "delay",
  "busgain",
  "byteBeatExpression",
  "delayfeedback",
  "delaysync",
  "orbit",
  "i",
  "velocity",
  "fft",
  "tremolodepth",
  "tremolophase",
  "release",
  "fanchor",
] as const;
/** Every default key any helper has named, so the fingerprint and the snapshot read them too. */
const touchedDefaults = new Set<string>();

let prebakeHook: (() => Promise<unknown>) | null = null;
/** The adapter hands its `prebakeOnce` here: a scope loads on top of Oak's pack, never before it. */
export function setWalkthroughPrebake(fn: (() => Promise<unknown>) | null): void {
  prebakeHook = fn;
}

let active: Leave | null = null;
/**
 * Entries run one at a time: an entry snapshots, loads and runs the helper with awaits in between, so a second entry
 * that left the first mid-load would let the first finish into a scope already left, and its curve, defaults and names
 * would stay in Oak (review I1).
 */
let entering: Promise<unknown> = Promise.resolve();

/**
 * The name a helper stub binds: `midi` for `midi`, `midi(...)` or `samples('http://localhost:5432')` (a def's
 * `helper.stubs[].call` as written, or the bare name).
 */
export function helperStubName(call: string): string {
  const name = /^\s*([A-Za-z_$][\w$]*)/.exec(call)?.[1];
  if (!name) throw new Error(`A helper stub must start with the name it binds: "${call}"`);
  return name;
}
const stubNames = (stubs: readonly string[]): string[] => [...new Set(stubs.map(helperStubName))];

/** A scheduler's tempo, in cycles per second: what the helper's `setCpm(140 / 4)` sets inside a scope. */
export interface WalkthroughTempo {
  get(): number;
  set(cps: number): void;
}
let tempoControl: WalkthroughTempo | null = null;
/**
 * A host hands the scheduler the helper's tempo calls drive (a render frame: its repl). Registered before entering;
 * the scope reads it at entry and sets it back on leaving.
 */
export function setWalkthroughTempo(control: WalkthroughTempo | null): void {
  tempoControl = control;
}
/**
 * The active scope's tempo (cycles per second): the last one her helper's `setCpm` or a step's own `setcpm` set, as
 * strudel.cc's scheduler keeps it from one evaluation to the next. Null with no scope, or before anything set one.
 * The editor plays each run at it (`runCps`), and records a run's tempo back (`noteWalkthroughTempo`).
 */
let scopeCps: number | null = null;
export const walkthroughCps = (): number | null => scopeCps;
/** After a run inside a scope: the tempo it ended at (a step's own `setcpm` included) is the scope's. No scope: nothing. */
export function noteWalkthroughTempo(cps: number): void {
  if (active !== null && Number.isFinite(cps) && cps > 0) scopeCps = cps;
}

/** repl.mjs `unpure`: `setCpm(pure(140))` and `setCpm(140)` alike. */
const unpure = (value: unknown): unknown =>
  typeof value === "object" && value !== null && "_Pattern" in value
    ? (value as { __pure?: unknown }).__pure
    : value;

/** `slider(v, …)` as its initial value: the transpiler writes `sliderWithID("slider_<at>", v, min, max, step)`. */
const initialSlider = (_id: string, value: unknown) => core.pure(value);

/** The one place a walkthrough's file URL is built: the path as one `encodeURIComponent` segment. */
export function walkthroughFileUrl(publicRoot: string, path: string): string {
  return `${publicRoot.replace(/\/*$/, "/")}${encodeURIComponent(path)}`;
}

/**
 * A sample path of a walkthrough's map as `walkthrough:fetch` stored it: relative to the map's folder, decoded once,
 * without a query; an absolute URL keeps its path after the host (scripts/walkthroughs/fetch-lib.ts).
 */
export function storedSamplePath(base: string, entry: string): string {
  const raw = /^https?:\/\//i.test(entry) ? entry.replace(/^https?:\/\/[^/]+\//i, "") : entry;
  const rel = decodeURIComponent(raw.split(/[?#]/)[0] ?? "");
  const dir = base === "" || base.endsWith("/") ? base : `${base}/`;
  return `${dir}${rel}`.replace(/\/{2,}/g, "/");
}

const soundMap = webaudio.soundMap as {
  get(): Record<string, unknown>;
  set(value: Record<string, unknown>): void;
};

type Descriptors = Map<string, PropertyDescriptor>;
function descriptors(target: object): Descriptors {
  const out: Descriptors = new Map();
  for (const key of Object.getOwnPropertyNames(target)) {
    const d = Object.getOwnPropertyDescriptor(target, key);
    if (d) out.set(key, d);
  }
  return out;
}
const sameDescriptor = (a: PropertyDescriptor | undefined, b: PropertyDescriptor | undefined): boolean =>
  !!a && !!b && a.value === b.value && a.get === b.get && a.set === b.set;

/** The objects the helper can add names to: the window, Strudel's scope, the Pattern methods. */
function targets(): Record<string, unknown>[] {
  return [
    globalThis as unknown as Record<string, unknown>,
    core.strudelScope as Record<string, unknown>,
    core.Pattern.prototype as Record<string, unknown>,
  ];
}

/** Per target: the names that existed at `from` and now differ, with their descriptors at `from`. */
function changedSince(from: readonly Descriptors[]): Descriptors[] {
  return targets().map((target, i) => {
    const changed: Descriptors = new Map();
    for (const [key, d] of from[i] as Descriptors)
      if (!sameDescriptor(Object.getOwnPropertyDescriptor(target, key), d)) changed.set(key, d);
    return changed;
  });
}

function readDefaults(keys: Iterable<string>): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const k of keys) out.set(k, webaudio.getDefaultValue(k));
  return out;
}

const curveProbe = (): number[] => CURVE_PROBES.map((v) => webaudio.applyGainCurve(v) as number);
const isIdentityProbe = (probe: readonly number[]): boolean => probe.every((v, i) => v === CURVE_PROBES[i]);

/**
 * The page's state the scope touches, as one string (tests only): the sound names, the gain curve at 0.25/0.5/1, the
 * defaults, the Pattern methods, the Strudel scope's names and the window's own names.
 */
export function scopeFingerprint(): string {
  const keys = [...new Set<string>([...DEFAULT_KEYS, ...touchedDefaults])].sort();
  return JSON.stringify({
    sounds: Object.keys(soundMap.get()).sort(),
    curve: curveProbe(),
    defaults: keys.map((k) => [k, webaudio.getDefaultValue(k) ?? null]),
    methods: Object.getOwnPropertyNames(core.Pattern.prototype).sort(),
    scope: Object.keys(core.strudelScope).sort(),
    window: Object.getOwnPropertyNames(globalThis).sort(),
  });
}

/**
 * The prelude the grader worker evaluates for this walkthrough (`readPiece(code, { prelude })`): the sample maps (inert
 * in the worker, they make the prelude name its packs) and the helper with its stubs bound to no-ops, as here.
 */
export function walkthroughPrelude(spec: WalkthroughScopeSpec): string {
  // Single quotes: the transpiler reads a double-quoted string as mini-notation.
  const quote = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
  const lines = spec.sampleMaps.map(
    (m) => `samples(${quote(walkthroughFileUrl(spec.publicRoot, m.json))}, ${quote(spec.publicRoot)});`,
  );
  if (spec.helperSource !== null) {
    const names = stubNames(spec.helperStubs);
    const stubs = names.join(", ");
    const noops = names.map(() => "() => silence").join(", ");
    lines.push(`await (async (${stubs}) => {\n${spec.helperSource}\n})(${noops});`);
  }
  return `${lines.join("\n")}\n`;
}

/** Runs the helper as strudel.cc runs a prebake script (transpiled, no return), with `bindings` as its free names. */
async function runHelper(source: string, bindings: Record<string, unknown>): Promise<void> {
  const { output } = (transpiler as (code: string, options: object) => { output: string })(source, {
    addReturn: false,
    emitMiniLocations: false,
    emitWidgets: false,
  });
  const names = Object.keys(bindings);
  const body = `"use strict";return (async ()=>{${output}})()`;
  const run = new Function(...names, body) as (...args: unknown[]) => Promise<unknown>;
  // `$: …` is `….p('$')`. On strudel.cc the next evaluation hushes what a prebake labelled, so here the line is
  // evaluated and dropped; whatever `.p` was before (a repl's, or none) is put back after.
  const proto = core.Pattern.prototype as Record<string, unknown>;
  const pBefore = Object.getOwnPropertyDescriptor(proto, "p");
  const standIn = function (this: unknown) {
    return this;
  };
  Object.defineProperty(proto, "p", { value: standIn, writable: true, configurable: true });
  try {
    await run(...names.map((n) => bindings[n]));
  } finally {
    if (Object.getOwnPropertyDescriptor(proto, "p")?.value === standIn) {
      if (pBefore) Object.defineProperty(proto, "p", pBefore);
      else delete proto.p;
    }
  }
}

/**
 * Enters a walkthrough's scope on top of Oak's pack (after the adapter's prebake) and returns the way out. Leaving is
 * idempotent; entering another scope first leaves this one. Entries are serialized: one that starts while another is
 * entering waits for it, then leaves it. A failure while entering leaves nothing behind.
 */
export function enterWalkthroughScope(spec: WalkthroughScopeSpec): Promise<Leave> {
  const run = entering.then(() => enterNow(spec));
  entering = run.catch(() => undefined);
  return run;
}

async function enterNow(spec: WalkthroughScopeSpec): Promise<Leave> {
  if (prebakeHook) await prebakeHook();
  active?.();

  // --- snapshot -----------------------------------------------------------------------------------------------
  const entryProbe = curveProbe();
  if (!isIdentityProbe(entryProbe))
    console.warn(
      "[oak] the gain curve was changed outside a walkthrough; leaving will set the identity curve back",
    );
  const entryCurve: Curve = identity;
  const sounds = { ...soundMap.get() };
  const tempo = tempoControl;
  const entryCps = tempo ? tempo.get() : null;
  const defaultKeys = new Set<string>([...DEFAULT_KEYS, ...touchedDefaults]);
  const defaults = readDefaults(defaultKeys);
  const entry = targets().map(descriptors);
  let byHelper: Descriptors[] = entry.map(() => new Map());
  /** Taken right before the helper runs: page code may change names while the sample maps load. */
  let beforeHelper: Descriptors[] | null = null;

  let left = false;
  const leave: Leave = () => {
    if (left) return;
    left = true;
    if (active === leave) active = null;
    soundMap.set(sounds);
    scopeCps = null;
    if (tempo && entryCps !== null && tempo.get() !== entryCps) tempo.set(entryCps);
    webaudio.setGainCurve(entryCurve);
    webaudio.resetDefaults();
    webaudio.resetDefaultValues();
    for (const k of new Set([...defaultKeys, ...touchedDefaults])) {
      const was = defaults.get(k);
      if (webaudio.getDefaultValue(k) !== was) webaudio.setDefaultValue(k, was);
    }
    targets().forEach((target, i) => {
      const before = entry[i] as Descriptors;
      for (const key of Object.getOwnPropertyNames(target)) {
        if (before.has(key)) continue;
        try {
          delete target[key];
        } catch {
          // not configurable: nothing the helper could have made
        }
      }
      for (const [key, d] of byHelper[i] as Descriptors) {
        if (!before.has(key)) continue; // added since entry: deleted above
        try {
          Object.defineProperty(target, key, d);
        } catch {
          // a host property that refuses redefinition
        }
      }
    });
  };
  active = leave;

  try {
    // --- sounds -------------------------------------------------------------------------------------------------
    for (const m of spec.sampleMaps) {
      await loadSampleMap(walkthroughFileUrl(spec.publicRoot, m.json), spec.publicRoot, {
        tag: "walkthrough",
        path: (p) => encodeURIComponent(storedSamplePath(m.base, p)),
      });
    }

    // --- what the REPL gives step code: sliders --------------------------------------------------------------------
    const g = globalThis as Record<string, unknown>;
    if (typeof g.sliderWithID !== "function") {
      g.sliderWithID = initialSlider;
      (core.strudelScope as Record<string, unknown>).sliderWithID = initialSlider;
    }

    // --- the helper ---------------------------------------------------------------------------------------------
    if (spec.helperSource !== null) {
      const noop = () => core.silence;
      const setTempo = (cps: number) => {
        if (Number.isFinite(cps) && cps > 0) {
          scopeCps = cps;
          tempo?.set(cps);
        }
        return core.silence;
      };
      const setCps = (value: unknown) => setTempo(Number(unpure(value)));
      const setCpm = (value: unknown) => setTempo(Number(unpure(value)) / 60);
      const bindings: Record<string, unknown> = {
        window: globalThis,
        setCps,
        setcps: setCps,
        setCpm,
        setcpm: setCpm,
        setGainCurve: (fn: Curve) => webaudio.setGainCurve(fn),
        setDefault: (key: string, value: unknown) => {
          touchedDefaults.add(key);
          if (!defaults.has(key)) defaults.set(key, webaudio.getDefaultValue(key));
          return webaudio.setDefault(key, value);
        },
        setDefaultValue: (key: string, value: unknown) => {
          touchedDefaults.add(key);
          if (!defaults.has(key)) defaults.set(key, webaudio.getDefaultValue(key));
          return webaudio.setDefaultValue(key, value);
        },
        setDefaultValues: (values: Record<string, unknown>) => {
          for (const key of Object.keys(values ?? {})) {
            touchedDefaults.add(key);
            if (!defaults.has(key)) defaults.set(key, webaudio.getDefaultValue(key));
          }
          return webaudio.setDefaultValues(values);
        },
        // Base safety (§5.4): a helper's own `samples(...)` may load only from this origin.
        samples: (map: unknown, base?: unknown, options?: unknown) => {
          if (typeof map === "string") assertLocal(map);
          if (typeof base === "string" && base !== "") assertLocal(base);
          return webaudio.samples(map, base, options);
        },
      };
      for (const name of stubNames(spec.helperStubs)) bindings[name] = noop;
      beforeHelper = targets().map(descriptors);
      await runHelper(spec.helperSource, bindings);
      // What the helper itself changed among the names that existed at entry: put back on leaving.
      byHelper = changedSince(beforeHelper);
      // As strudel.cc after every evaluation: the helper's `setDefault`s take effect.
      webaudio.resetDefaultValues();
    }
  } catch (error) {
    // Whatever the helper changed before it failed.
    if (beforeHelper) byHelper = changedSince(beforeHelper);
    leave();
    throw error;
  }
  return leave;
}
