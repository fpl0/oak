import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chartLayout } from "@oak/notation";
import { renderChart } from "@oak/notation/render";
import { METERS, REGISTER_ROLES } from "@oak/theory";
import { renderToStaticMarkup } from "react-dom/server";
import { type StepHost, StepHostContext } from "../lesson/frame.tsx";
import { targetRollTracks } from "../lesson/model.ts";
import { FormMap } from "./FormMap.tsx";
import { HighlightBus } from "./highlight-bus.ts";
import { Keyboard } from "./Keyboard.tsx";
import { shouldAutoEnableTrackLens } from "./panels.ts";
import { JazzRow, RegisterBands } from "./TrackStrips.tsx";
import { rollHeight } from "./views.ts";

mock.module("@oak/audio", () => ({
  harmonicLevels: () => [],
  spectrumBands: () => [],
  steadyWave: (x: Float32Array) => x,
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => ({}),
  analyzeCode: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, locked: [], diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [] }),
  useContent: () => ({ data: undefined }),
}));

describe("FormMap repeated-phrase summary", () => {
  test("summarizes >8 identical through-composed phrases concisely instead of repeating A 16 times", () => {
    const html = renderToStaticMarkup(
      <FormMap
        form={{ kind: "through", letters: "A".repeat(16), sections: [], energy: [], totalBars: 64 } as never}
        sections={[]}
        problem={null}
        loop={null}
        onLoop={() => {}}
        currentBar={null}
        pickup={false}
      />,
    );
    expect(html).toContain("All 16 four-bar phrases repeat A.");
    expect(html).not.toContain("A A A A A A A A");

    const shortHtml = renderToStaticMarkup(
      <FormMap
        form={{ kind: "through", letters: "AABA", sections: [], energy: [], totalBars: 16 } as never}
        sections={[]}
        problem={null}
        loop={null}
        onLoop={() => {}}
        currentBar={null}
        pickup={false}
      />,
    );
    expect(shortHtml).toContain("Its four-bar phrases read A A B A.");
  });
});

describe("Keyboard octave labels and lit contrast fallback", () => {
  test("places octave labels below black keys and uses #fffdf8 fallback on lit keys without degrees", () => {
    const bus = new HighlightBus();
    const html = renderToStaticMarkup(
      <Keyboard
        model={null}
        keySpec={null}
        bus={bus}
        onAudition={() => {}}
        degrees={false}
        pressed={new Set([60])}
      />,
    );
    // C4 label sits below black key height (H * 0.6 = 48) and gets high-contrast #fffdf8 when lit without degrees.
    const match = html.match(/<text[^>]*data-octave-label="C4"[^>]*>/);
    expect(match).not.toBeNull();
    const tag = match?.[0] ?? "";
    const yMatch = tag.match(/y="(\d+(?:\.\d+)?)"/);
    expect(Number(yMatch?.[1] ?? 0)).toBeGreaterThan(48);
    expect(tag).toContain('fill="#fffdf8"');
  });
});

describe("ProbeView right-edge label alignment", () => {
  test("flips right-edge frequency marks to text-anchor=end so high cutoffs stay inside the viewBox", async () => {
    const { ProbeView } = await import("./ScopePanel.tsx");
    const html = renderToStaticMarkup(
      <ProbeView probe={{ kind: "filter", type: "lpf", cutoff: 12000, q: 1 }} kind="filter" f0={null} ran />,
    );
    expect(html).toContain('text-anchor="end"');
    expect(html).toContain("12 kHz");
  });
});

describe("RegisterBands key-aware spelling and right-edge track labels", () => {
  test("uses keySpec for enharmonic spelling and flips right-edge track names to text-anchor=end", () => {
    const registers = {
      roles: REGISTER_ROLES,
      parts: [
        { track: "pad", low: 61, high: 66 },
        { track: "lead", low: 84, high: 112 },
      ],
      clashes: [],
    };
    const flatHtml = renderToStaticMarkup(
      <RegisterBands registers={registers} keySpec={{ tonic: "Db", mode: "major" }} />,
    );
    expect(flatHtml).toContain("D♭4–G♭4");
    const sharpHtml = renderToStaticMarkup(
      <RegisterBands registers={registers} keySpec={{ tonic: "F#", mode: "major" }} />,
    );
    expect(sharpHtml).toContain("C♯4–F♯4");
    // High-register "lead" (MIDI 112 -> x1 > 0.82) flips to text-anchor="end".
    expect(sharpHtml).toMatch(/<text[^>]*text-anchor="end"[^>]*>lead<\/text>/);
    // Rightmost frequency tick "10 kHz" (specX(10000) ≈ 0.925 > 0.85) anchors left of its tick so it never clips.
    expect(sharpHtml).toMatch(/<text[^>]*dx="-3"[^>]*text-anchor="end"[^>]*>10 kHz<\/text>/);
  });
});

describe("workbench.css layout guards", () => {
  test("includes compact chord-band fit, target-roll max-height, wrapping meter cue, stimulus-code wrap, and toolbar gap", () => {
    const css = readFileSync(resolve(import.meta.dirname, "workbench.css"), "utf8");
    expect(css).toContain('.oak-chord-region[data-fit="compact"]');
    expect(css).toContain('[data-testid="target-roll"] .oak-roll');
    expect(css).toContain(".oak-view-head > .oak-roll-fact--wrap");
    expect(css).toContain('[data-testid="stimulus-code"] pre');
    expect(css).toMatch(/\.oak-wb-toolbar\s*\{[^}]*display:\s*flex[^}]*gap:/s);
    // Transport and loop step controls wrap within narrow side-by-side panes without right-edge overflow.
    expect(css).toMatch(/\.oak-transport\s*\{[^}]*max-width:\s*100%[^}]*box-sizing:\s*border-box/s);
    expect(css).toMatch(/\.oak-loop-step\s*\{[^}]*flex-wrap:\s*wrap[^}]*max-width:\s*100%/s);
    expect(css).toContain(".oak-chips-row");
    expect(css).toContain(".oak-chips-song");
    expect(css).toMatch(/\.oak-chips-row\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(css).toMatch(/\.oak-chips-strip\s*\{[^}]*flex-wrap:\s*wrap[^}]*overflow-x:\s*visible/s);
    expect(css).toContain(".oak-workbench--full:not(.oak-workbench--no-views)");
    // Two-column split is container-width gated via .oak-workbench--wide (not viewport @media 1100px) and panels span full width.
    expect(css).toContain(".oak-workbench--full:not(.oak-workbench--no-views).oak-workbench--wide");
    expect(css).not.toContain("@media (min-width: 1100px)");
    expect(css).toContain('"panels panels"');
    expect(css).not.toContain('"panels views"');
    expect(css).toContain(".oak-jazz-cell--compact");
    expect(css).toContain(".oak-two-five--compact");
    // Unresolved ii–V brackets must keep border-top disabled (never dashed across the label) and place text in an opaque chip.
    expect(css).toMatch(
      /\.oak-two-five\s*\{[^}]*border-width:\s*0 1px 1px[^}]*border-style:\s*none solid solid/s,
    );
    expect(css).toMatch(/\.oak-two-five\[data-resolves="0"\]\s*\{[^}]*border-style:\s*none dashed dashed/s);
    expect(css).toMatch(
      /\.oak-two-five-label\s*\{[^}]*position:\s*relative[^}]*z-index:\s*1[^}]*background:\s*var\(--wb-surface\)/s,
    );
    // Both view (Roll + Staff) caps roll height so Staff stays visible above the fold at 1280×800.
    expect(css).toMatch(
      /\.oak-wb-views--both \.oak-roll\s*\{[^}]*max-height:\s*min\(32vh,\s*240px\)[^}]*overflow-y:\s*auto/s,
    );
    expect(css).toMatch(
      /\.oak-wb-views--both\.oak-wb-views--with-keyboard \.oak-roll\s*\{[^}]*max-height:\s*min\(24vh,\s*180px\)/s,
    );
    // TargetRoll max-height stays compact so both TargetRoll and live PianoRoll stay visible above the 800px fold.
    expect(css).toMatch(
      /\[data-testid="target-roll"\] \.oak-roll\s*\{[^}]*max-height:\s*min\(19vh,\s*148px\)[^}]*overflow-y:\s*auto/s,
    );
    expect(css).toMatch(
      /:has\(\[data-testid="target-roll"\]\) \.oak-wb-views \.oak-roll\s*\{[^}]*max-height:\s*min\(30vh,\s*220px\)[^}]*overflow-y:\s*auto/s,
    );
    expect(css).toMatch(/\.oak-roll-plot\s*\{[^}]*padding-bottom:\s*4px/s);
    // Lesson editor caps tall Strudel arrangements (tighter on listen/investigate and target-roll steps).
    const lessonCss = readFileSync(resolve(import.meta.dirname, "../lesson/lesson.css"), "utf8");
    expect(lessonCss).toMatch(
      /\.oak-lesson-step \.oak-wb-editor \.cm-scroller\s*\{[^}]*max-height:\s*clamp\(9rem,\s*42dvh,\s*22rem\)/s,
    );
    expect(lessonCss).toMatch(
      /\.oak-lesson-step:is\(\[data-kind="listen"\],\s*\[data-kind="investigate"\]\) \.oak-wb-editor \.cm-scroller\s*\{[^}]*max-height:\s*clamp\(8rem,\s*34dvh,\s*17rem\)/s,
    );
    expect(lessonCss).toMatch(
      /\.oak-lesson-step:has\(\[data-testid="target-roll"\]\) \.oak-wb-editor \.cm-scroller\s*\{[^}]*max-height:\s*clamp\(6\.5rem,\s*22dvh,\s*11\.5rem\)/s,
    );
    const wbSrc = readFileSync(resolve(import.meta.dirname, "Workbench.tsx"), "utf8");
    expect(wbSrc).toContain('showBoth && "oak-wb-views--both"');
    expect(wbSrc).toContain("height={rollHeight(");
    const regular = { mini: false, both: false, first: false };
    expect(rollHeight(regular)).toBe(180);
    expect(rollHeight({ ...regular, first: true })).toBe(234);
    expect(rollHeight({ ...regular, both: true, first: true })).toBe(140);
    expect(rollHeight({ ...regular, mini: true, both: true })).toBe(60);
    expect(rollHeight({ ...regular, studioHeight: 852 })).toBe(446);
    expect(rollHeight({ ...regular, studioHeight: 852, both: true })).toBe(140);
    // onToggle uses synchronous busyRef guard and loopRequest cancels cleanly after await oak.unlock().
    expect(wbSrc).toContain("if (!handle || handle.disposed || busyRef.current) return;");
    expect(wbSrc).toContain("if (cancelled || handle.disposed) return;");
  });
});

describe("JazzRow scales gutter, silence extension, and non-overlapping ii–V lanes", () => {
  test("renders Scales gutter, extends cells through silence, and stacks overlapping ii–V brackets into separate lanes", () => {
    const axis = {
      width: 444,
      left: 44,
      from: 0,
      to: 4,
      xOf: (bar: number) => 44 + (bar / 4) * 400,
    };
    const html = renderToStaticMarkup(
      <JazzRow
        regions={[
          { from: 0, to: 0.5 },
          { from: 1, to: 1.5 },
        ]}
        jazz={[
          { voicing: null, scale: "Dorian", scaleId: "dorian", sub: null },
          { voicing: null, scale: "Mixolydian", scaleId: "mixolydian", sub: null },
        ]}
        show={{ voicings: false, scales: true }}
        subs={new Set()}
        twoFives={[
          { from: 0, to: 1.5, text: "ii–V → C major", resolved: true },
          { from: 0.5, to: 2, text: "ii–V → B♭ major", resolved: false },
        ]}
        axis={axis}
      />,
    );
    expect(html).toContain(">Scales<");
    // First scale extends across trailing silence from bar 0 to bar 1 (width = 98px = 100px - 2px gap).
    expect(html).toContain("width:98px");
    // Overlapping ii–V brackets stack into 2 lanes (row 0 at top:2px, row 1 at top:20px, container height:36px).
    expect(html).toContain("height:36px");
    expect(html).toContain("top:2px");
    expect(html).toContain("top:20px");
    expect(html).toContain('data-resolves="1"');
    expect(html).toContain('data-resolves="0"');
    expect(html).toContain('<span class="oak-two-five-label">ii–V → C major</span>');
    expect(html).toContain('<span class="oak-two-five-label">ii–V → B♭ major</span>');
  });
});

describe("renderChart beat alignment", () => {
  test("left-aligns .oak-chart-beat so beat-1 jazz chord symbols stay inside the barline", () => {
    const layout = chartLayout({
      chords: [{ bar: 0, beat: 1, symbol: "B♭∆7" }],
      bars: 1,
      meter: METERS["4/4"],
      key: null,
    });
    const created: { tag: string; className: string; style: { cssText: string } }[] = [];
    const makeEl = (tag: string) => {
      const node = {
        tag,
        className: "",
        textContent: "",
        style: { cssText: "", fontWeight: "", opacity: "", borderRight: "" },
        dataset: {} as Record<string, string>,
        attrs: {} as Record<string, string>,
        children: [] as unknown[],
        setAttribute(k: string, v: string) {
          this.attrs[k] = v;
        },
        removeAttribute(k: string) {
          delete this.attrs[k];
        },
        append(...xs: unknown[]) {
          this.children.push(...xs);
        },
        replaceChildren() {
          this.children.length = 0;
        },
        classList: { add() {}, remove() {} },
      };
      created.push(node);
      return node;
    };
    const doc = { createElement: makeEl };
    const host = Object.assign(makeEl("div"), { ownerDocument: doc });
    renderChart(host as unknown as HTMLElement, layout);
    const beats = created.filter((n) => n.className === "oak-chart-beat");
    expect(beats.length).toBe(4);
    for (const beat of beats) {
      expect(beat.style.cssText).toContain("align-items:flex-start");
      expect(beat.style.cssText).toContain("padding-left:2px");
    }
  });

  test("multi-chord bars (e.g. JC4 bar 15 F Bb-7 Eb7) size chorded beats to max-content with gap so chords never collide", () => {
    const layout = chartLayout({
      chords: [
        { bar: 0, beat: 1, symbol: "F" },
        { bar: 0, beat: 3, symbol: "Bb-7" },
        { bar: 0, beat: 4, symbol: "Eb7" },
      ],
      bars: 1,
      meter: METERS["4/4"],
      key: null,
    });
    const created: {
      tag: string;
      className: string;
      attrs: Record<string, string>;
      style: { cssText: string };
    }[] = [];
    const makeEl = (tag: string) => {
      const node = {
        tag,
        className: "",
        textContent: "",
        style: { cssText: "", fontWeight: "", opacity: "", borderRight: "" },
        attrs: {} as Record<string, string>,
        children: [] as unknown[],
        setAttribute(k: string, v: string) {
          this.attrs[k] = v;
        },
        removeAttribute(k: string) {
          delete this.attrs[k];
        },
        append(...xs: unknown[]) {
          this.children.push(...xs);
        },
        replaceChildren() {
          this.children.length = 0;
        },
        classList: { add() {}, remove() {} },
      };
      created.push(node);
      return node;
    };
    const doc = { createElement: makeEl };
    const host = Object.assign(makeEl("div"), { ownerDocument: doc });
    renderChart(host as unknown as HTMLElement, layout);
    const barCell = created.find((n) => n.className.includes("oak-chart-b1"));
    expect(barCell?.attrs["data-chords"]).toBe("3");
    const beatsRow = created.find((n) => n.attrs["aria-hidden"] === "true");
    expect(beatsRow?.style.cssText).toContain(
      "grid-template-columns:minmax(max-content,1fr) minmax(0.55em,1fr) minmax(max-content,1fr) minmax(max-content,1fr)",
    );
    expect(beatsRow?.style.cssText).toContain("column-gap:3px");
  });

  test("renders multiple chords within the same beat as distinct .oak-chart-chord spans instead of collapsing them", () => {
    const layout = chartLayout({
      chords: [
        { bar: 0, beat: 1, symbol: "C" },
        { bar: 0, beat: 1.667, symbol: "G7" },
        { bar: 0, beat: 2, symbol: "Am" },
      ],
      bars: 1,
      meter: METERS["6/8"],
      key: null,
    });
    const created: {
      tag: string;
      className: string;
      textContent: string;
      attrs: Record<string, string>;
      style: { cssText: string };
    }[] = [];
    const makeEl = (tag: string) => {
      const node = {
        tag,
        className: "",
        textContent: "",
        style: { cssText: "", fontWeight: "", opacity: "", borderRight: "" },
        attrs: {} as Record<string, string>,
        children: [] as unknown[],
        setAttribute(k: string, v: string) {
          this.attrs[k] = v;
        },
        removeAttribute(k: string) {
          delete this.attrs[k];
        },
        append(...xs: unknown[]) {
          this.children.push(...xs);
        },
        replaceChildren() {
          this.children.length = 0;
        },
        classList: { add() {}, remove() {} },
      };
      created.push(node);
      return node;
    };
    const doc = { createElement: makeEl };
    const host = Object.assign(makeEl("div"), { ownerDocument: doc });
    renderChart(host as unknown as HTMLElement, layout);
    const beatDivs = created.filter((n) => n.className === "oak-chart-beat");
    expect(beatDivs).toHaveLength(2);
    expect(beatDivs[0]?.attrs["data-chords"]).toBe("2");
    const chordSpans = created.filter((n) => n.className === "oak-chart-chord");
    expect(chordSpans.map((s) => s.textContent)).toEqual(["C", "G7", "Am"]);
  });
});

describe("FormMap full-width energy chart & workbench.css chart container rules", () => {
  test("FormMap energy SVG spans full width with preserveAspectRatio=none and non-scaling strokes", () => {
    const html = renderToStaticMarkup(
      <FormMap
        form={{
          kind: "sections",
          totalBars: 8,
          energy: [0.3, 0.4, 0.5, 0.6, 0.8, 0.9, 0.7, 0.5],
          sections: [],
        }}
        sections={[
          {
            tag: "a",
            letter: "A",
            text: "A",
            startBar: 0,
            bars: 4,
            tracks: ["mel"],
            energy: 0.45,
          },
          {
            tag: "b",
            letter: "B",
            text: "B",
            startBar: 4,
            bars: 4,
            tracks: ["mel", "drums"],
            energy: 0.75,
          },
        ]}
        problem={null}
        loop={null}
        onLoop={() => {}}
        currentBar={2}
        pickup={false}
      />,
    );
    expect(html).toContain('preserveAspectRatio="none"');
    expect(html).toContain('vector-effect="non-scaling-stroke"');
    const css = readFileSync(new URL("./workbench.css", import.meta.url), "utf8");
    expect(css).not.toContain("max-width: 420px;");
    expect(css).toMatch(/\.oak-form-curve\s*\{[^}]*height:\s*64px;/);
    expect(css).toContain("container-type: inline-size;");
    expect(css).toContain("@container (width < 440px)");
  });
});

describe("CodeMusic target-roll pitch-axis fallback & LessonPlayer looking-back layout", () => {
  test("CodeMusic falls back to y-axis note labels when gutterFallback='note' on rollLabels='none' steps (J1.L02 S5)", async () => {
    const { CodeMusic } = await import("../lesson/music.tsx");
    const mkHost = (rollLabels: "none" | "degree"): StepHost =>
      ({
        step: { ui: { rollLabels, staffLabels: "none" } },
        exercise: { meter: "4/4", key: { tonic: "F", mode: "major" } },
        env: { meter: "4/4", key: { tonic: "F", mode: "major" } },
      }) as unknown as StepHost;

    const targetHtml = renderToStaticMarkup(
      <StepHostContext.Provider value={mkHost("none")}>
        <CodeMusic
          code='chords: chord("<Gm7 C7 F^7 F6>").voicing()'
          bars={4}
          view="roll"
          label="Target"
          gutterFallback="note"
        />
      </StepHostContext.Provider>,
    );
    expect(targetHtml).toContain('data-roll-labels="note"');

    // Without gutterFallback, rollLabels="none" stays hidden (e.g. listening/reading questions).
    const plainHtml = renderToStaticMarkup(
      <StepHostContext.Provider value={mkHost("none")}>
        <CodeMusic code='chords: chord("<Gm7 C7 F^7 F6>").voicing()' bars={4} view="roll" label="Plain" />
      </StepHostContext.Provider>,
    );
    expect(plainHtml).toContain('data-roll-labels="none"');

    // Explicit degree labels are never overridden by gutterFallback.
    const degHtml = renderToStaticMarkup(
      <StepHostContext.Provider value={mkHost("degree")}>
        <CodeMusic
          code='mel: n("0 2 4").scale("F4:major")'
          bars={1}
          view="roll"
          label="Deg"
          gutterFallback="note"
        />
      </StepHostContext.Provider>,
    );
    expect(degHtml).toContain('data-roll-labels="degree"');

    // renderers.tsx wires compact TargetRoll (headerTitle, height={104}, compact, gutterFallback="note"), and LessonPlayer uses compact looking-back banner + uniform Next button.
    const renderersSrc = readFileSync(resolve(import.meta.dirname, "../lesson/renderers.tsx"), "utf8");
    expect(renderersSrc).toContain('gutterFallback="note"');
    expect(renderersSrc).toContain('headerTitle="The target, on the roll"');
    expect(renderersSrc).toContain("height={104}");
    const playerSrc = readFileSync(resolve(import.meta.dirname, "../lesson/LessonPlayer.tsx"), "utf8");
    expect(playerSrc).toContain('data-testid="looking-back-banner"');
    expect(playerSrc).toContain('Next<span className="sr-only"> step</span>');
  });
});

describe("Wave 7 lens bleed guard & TargetRoll track derivation", () => {
  test("shouldAutoEnableTrackLens suppresses defaulted tensions/voicings on core focused steps unless explicitly toggled on", () => {
    // Core lesson step U07.L04 S3 with explicit initialPanels ["chord-tones"]: do NOT auto-enable tensions/voicings via default prefs.
    expect(
      shouldAutoEnableTrackLens("tensions", {
        lessonId: "U07.L04",
        initialPanels: { "chord-tones": true },
        explicit: {},
      }),
    ).toBe(false);
    expect(
      shouldAutoEnableTrackLens("voicings", {
        lessonId: "U07.L04",
        initialPanels: { "chord-tones": true },
        explicit: {},
      }),
    ).toBe(false);
    // Explicit user opt-in is respected.
    expect(
      shouldAutoEnableTrackLens("tensions", {
        lessonId: "U07.L04",
        initialPanels: { "chord-tones": true },
        explicit: { tensions: true },
      }),
    ).toBe(true);
    // Jazz track lessons and Studio (no lessonId) continue to auto-enable normally.
    expect(
      shouldAutoEnableTrackLens("voicings", {
        lessonId: "J1.L05",
        initialPanels: { chords: true, "chord-tones": true },
        explicit: {},
      }),
    ).toBe(true);
    expect(shouldAutoEnableTrackLens("tensions", { explicit: {} })).toBe(true);
  });

  test("targetRollTracks derives tracks from matcher.tracks, matcher.track, matcher.rules, and starter edit markers", () => {
    expect(targetRollTracks({ matcher: { m: "exact", tracks: ["mel", "bass"] } } as never)).toEqual([
      "mel",
      "bass",
    ]);
    // Singular matcher.track (U09.L04 S4 controls matcher)
    expect(targetRollTracks({ matcher: { m: "controls", track: "hats" } } as never)).toEqual(["hats"]);
    // matcher.rules track/melody/tracks (U07.L04 S4 & R1.L03 S4–S5)
    expect(
      targetRollTracks({
        matcher: {
          m: "rubric",
          rules: [
            { rule: "chord-tones-strong", melody: "mel", harmony: "chords" },
            { rule: "non-chord-tones", track: "mel", harmony: "chords" },
          ],
        },
      } as never),
    ).toEqual(["mel"]);
    expect(
      targetRollTracks({
        matcher: { m: "rubric", rules: [{ rule: "onsets", track: "kick" }] },
      } as never),
    ).toEqual(["kick"]);
    // Fallback to editable ⟪...⟫ lines in code.starter
    expect(
      targetRollTracks({
        code: { starter: 'chords: chord("C").voicing()\nsnare: ⟪s("~ sd ~ sd")⟫\nbass: note("c2")' },
      } as never),
    ).toEqual(["snare"]);
  });
});

describe("Hour 16 Workbench, PianoRoll, Scope, and Studio layout guards", () => {
  test("heardBandTracks excludes band tracks silenced by soloing a student track", async () => {
    const { heardBandTracks } = await import("./Workbench.tsx");
    const tracks = ["drums", "bass", "chords"] as const;
    expect(heardBandTracks(tracks, { muted: new Set(["band.bass"]), solo: null })).toEqual([
      "drums",
      "chords",
    ]);
    // Soloing a student track silences all band tracks.
    expect(heardBandTracks(tracks, { muted: new Set(), solo: "mel" })).toEqual([]);
    // Soloing one band track keeps only that band track.
    expect(heardBandTracks(tracks, { muted: new Set(), solo: "band.chords" })).toEqual(["chords"]);
  });

  test("reconcileManualMutes strips temporary focus mutes from onMutes and prunes manually toggled tracks", async () => {
    const { reconcileManualMutes } = await import("./Workbench.tsx");
    const focusAdded = new Set(["drums", "keys"]);
    const prev = { muted: new Set(["bass", "drums", "keys"]), solo: null };

    // Manually muting "mel" while focus is active must NOT leak "drums" or "keys" into reported onMutes.
    const step1 = reconcileManualMutes(
      prev,
      { muted: new Set(["bass", "drums", "keys", "mel"]), solo: null },
      focusAdded,
    );
    expect([...step1.remainingAdded].sort()).toEqual(["drums", "keys"]);
    expect([...step1.reported.muted].sort()).toEqual(["bass", "mel"]);

    // Manually unmuting "drums" prunes "drums" from focusAdded while keeping "keys" hidden from onMutes.
    const step2 = reconcileManualMutes(prev, { muted: new Set(["bass", "keys"]), solo: null }, focusAdded);
    expect([...step2.remainingAdded]).toEqual(["keys"]);
    expect([...step2.reported.muted]).toEqual(["bass"]);

    // Re-muting "drums" afterward is now owned by the learner and reported cleanly.
    const step3 = reconcileManualMutes(
      { muted: new Set(["bass", "keys"]), solo: null },
      { muted: new Set(["bass", "keys", "drums"]), solo: null },
      step2.remainingAdded,
    );
    expect([...step3.remainingAdded]).toEqual(["keys"]);
    expect([...step3.reported.muted].sort()).toEqual(["bass", "drums"]);
  });

  test("reserveBadgeBox pads horizontal spacing without blocking tier-2 stacking, and placeVoicingBadgeSafe never overlaps B♭4", async () => {
    const { placeVoicingBadgeSafe, reserveBadgeBox } = await import("./PianoRoll.tsx");
    const { placeTagBadge, placeTensionBadge } = await import("./roll-layout.ts");
    const measure = (s: string) => s.length * 5.5;

    // 7/8 closely spaced notes: NCT, avoid 11, Ant must not collide horizontally.
    const n1 = { id: "n1", kind: "note" as const, x: 100, y: 60, w: 18, h: 10, track: "mel", midi: 64 };
    const n2 = { id: "n2", kind: "note" as const, x: 120, y: 60, w: 18, h: 10, track: "mel", midi: 65 };
    const n3 = { id: "n3", kind: "note" as const, x: 140, y: 60, w: 18, h: 10, track: "mel", midi: 64 };
    const rects = [n1, n2, n3];
    const placed = [];

    const nct = placeTagBadge(n1, "NCT", measure, placed, rects, 18, 44, 400);
    expect(nct).not.toBeNull();
    if (nct) placed.push(reserveBadgeBox(nct.box));

    const ant = placeTagBadge(n3, "Ant", measure, placed, rects, 18, 44, 400);
    expect(ant).not.toBeNull();
    if (ant) placed.push(reserveBadgeBox(ant.box));

    const av11 = placeTensionBadge(n2, "11", true, measure, 80, 220, placed, rects, 18);
    expect(av11).not.toBeNull();
    // Must not overlap NCT or Ant horizontally on the same vertical band.
    if (nct && ant && av11) {
      const overlaps = (a: typeof nct.box, b: typeof av11.box) =>
        a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
      expect(overlaps(nct.box, av11.box)).toBe(false);
      expect(overlaps(ant.box, av11.box)).toBe(false);
      expect(overlaps(nct.box, ant.box)).toBe(false);
    }

    // U15.L04 S3: voicing badge "close" near the top of Bar 2 must NEVER stomp on B♭4 note label or note bar.
    const bb4Rect = { id: "bb4", kind: "note" as const, x: 160, y: 31, w: 28, h: 10, track: "mel", midi: 70 };
    const bb4Label = { x: 161, y: 21, right: 182, bottom: 30.5 };
    const closeW = measure("close");
    // Narrow bar where only B♭4 fits at the top (lifted tier clips rulerHeight=18): must shift clear or skip.
    const tightBar = placeVoicingBadgeSafe(
      160,
      closeW,
      28,
      false,
      18,
      400,
      200,
      [bb4Rect],
      [bb4Label],
      195,
      158,
    );
    expect(tightBar).toBeNull();

    // Wider bar: "close" shifts right cleanly past B♭4's label without touching it.
    const widerBar = placeVoicingBadgeSafe(
      160,
      closeW,
      28,
      false,
      18,
      400,
      200,
      [bb4Rect],
      [bb4Label],
      280,
      158,
    );
    expect(widerBar).not.toBeNull();
    if (widerBar) {
      expect(widerBar.x).toBeGreaterThanOrEqual(bb4Label.right + 2);
      expect(widerBar.y - 10).toBeGreaterThanOrEqual(18);
    }
  });

  test("Scope idle overlay covers inner borders cleanly and wide workbench spans transport + toolbar", async () => {
    const css = readFileSync(resolve(import.meta.dirname, "workbench.css"), "utf8");
    expect(css).toMatch(
      /\.oak-scope-idle\s*\{[^}]*z-index:\s*1[^}]*background:\s*var\(--wb-surface\)[^}]*border:\s*1px solid var\(--wb-border\)/s,
    );
    expect(css).toContain('"transport transport"');
    expect(css).toContain('"toolbar toolbar"');

    const { PROBE_BEFORE_RUN, PROBE_HINTS } = await import("./scope-view.ts");
    for (const text of [...Object.values(PROBE_BEFORE_RUN), ...Object.values(PROBE_HINTS)]) {
      expect(text).not.toContain("Run");
      expect(text).toContain("Play");
    }

    const mdxSrc = readFileSync(resolve(import.meta.dirname, "../lesson/mdx.tsx"), "utf8");
    expect(mdxSrc).toContain(
      "whitespace-pre-wrap break-words rounded-card border border-border p-3 font-mono text-sm",
    );
  });
});
