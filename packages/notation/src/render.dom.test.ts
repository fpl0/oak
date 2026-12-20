import { describe, expect, test } from "bun:test";
import { METERS } from "@oak/theory";
import type { GhostMark } from "./ghost.ts";
import { notate, parseNoteList } from "./index.ts";
import type { AnnotationSet, NoteAnnotation } from "./options.ts";
import type { AbcResult, Score } from "./types.ts";

interface RenderDomModule {
  loadAbcjs(): Promise<{ renderAbc: (...args: unknown[]) => unknown[] }>;
  renderStaff(
    el: unknown,
    abc: string,
    opts?: {
      onClick?: (hit: { ns: number[]; member: number | null; event: unknown }) => void;
      prefix?: string;
    },
  ): Promise<unknown>;
  measureStaff(
    el: unknown,
    abc: AbcResult,
    score: Score,
    prefix?: string,
  ): {
    notes: { n: number; box: { x: number; y: number; width: number; height: number } }[];
  };
  tagChordLabels(el: unknown, score: Score): void;
  placeAnnotations(
    el: unknown,
    annotations: readonly NoteAnnotation[],
    which: AnnotationSet,
    prefix?: string,
  ): void;
  markGhostNotes(el: unknown, marks: readonly GhostMark[], prefix?: string): unknown[];
}

// Dynamic specifier keeps the browser-only `.dom.ts` module out of packages/notation's non-DOM tsconfig
// while `tsconfig.app.json` typechecks `render.dom.ts` directly with full DOM libs.
const renderDomPath = "./render.dom.ts";
const dom = (await import(renderDomPath)) as RenderDomModule;

interface MockRect {
  x: number;
  y: number;
  width: number;
  height: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function makeRect(x: number, y: number, width: number, height: number): MockRect {
  return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height };
}

class MockNode {
  tagName: string;
  attrs = new Map<string, string>();
  children: MockNode[] = [];
  parentNode: MockNode | null = null;
  parentElement: MockNode | null = null;
  ownerSVGElement: MockNode | null = null;
  textContent = "";
  style: Record<string, string> = { paddingBottom: "" };
  rect: MockRect;
  bbox: { x: number; y: number; width: number; height: number };

  constructor(
    tagName: string,
    opts: {
      className?: string;
      attrs?: Record<string, string>;
      text?: string;
      rect?: MockRect;
      bbox?: { x: number; y: number; width: number; height: number };
    } = {},
  ) {
    this.tagName = tagName;
    if (opts.className) this.attrs.set("class", opts.className);
    for (const [k, v] of Object.entries(opts.attrs ?? {})) this.attrs.set(k, v);
    if (opts.text !== undefined) this.textContent = opts.text;
    this.rect = opts.rect ?? makeRect(0, 0, 0, 0);
    this.bbox = opts.bbox ?? {
      x: this.rect.x,
      y: this.rect.y,
      width: this.rect.width,
      height: this.rect.height,
    };
  }

  get classList() {
    const classes = () => (this.attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
    return {
      contains: (c: string) => classes().includes(c),
      add: (...cs: string[]) => {
        const set = new Set(classes());
        for (const c of cs) set.add(c);
        this.attrs.set("class", [...set].join(" "));
      },
      remove: (...cs: string[]) => {
        const drop = new Set(cs);
        this.attrs.set(
          "class",
          classes()
            .filter((c) => !drop.has(c))
            .join(" "),
        );
      },
    };
  }

  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k);
  }
  getBoundingClientRect(): MockRect {
    return this.rect;
  }
  getBBox(): { x: number; y: number; width: number; height: number } {
    return this.bbox;
  }
  getScreenCTM(): { a: number } {
    return { a: 1 };
  }
  get nextSibling(): MockNode | null {
    if (!this.parentNode) return null;
    const i = this.parentNode.children.indexOf(this);
    return i >= 0 ? (this.parentNode.children[i + 1] ?? null) : null;
  }
  append(...nodes: MockNode[]): void {
    for (const n of nodes) {
      n.parentNode = this;
      n.parentElement = this;
      n.ownerSVGElement = this.tagName === "svg" ? this : this.ownerSVGElement;
      this.children.push(n);
    }
  }
  insertBefore(node: MockNode, ref: MockNode | null): MockNode {
    node.parentNode = this;
    node.parentElement = this;
    node.ownerSVGElement = this.tagName === "svg" ? this : this.ownerSVGElement;
    const i = ref ? this.children.indexOf(ref) : -1;
    if (i < 0) this.children.push(node);
    else this.children.splice(i, 0, node);
    return node;
  }
  remove(): void {
    if (!this.parentNode) return;
    const i = this.parentNode.children.indexOf(this);
    if (i >= 0) this.parentNode.children.splice(i, 1);
    this.parentNode = null;
    this.parentElement = null;
  }

  private descendants(): MockNode[] {
    const out: MockNode[] = [];
    const walk = (n: MockNode) => {
      for (const c of n.children) {
        out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }

  private matchesSimple(sel: string): boolean {
    const s = sel.trim();
    if (!s) return false;
    // Handle :is(.a, .b) suffix used by measureStaff.
    const isMatch = /:is\(([^)]+)\)$/.exec(s);
    if (isMatch) {
      const base = s.slice(0, isMatch.index);
      const alts = (isMatch[1] as string).split(",").map((a) => a.trim());
      return (!base || this.matchesSimple(base)) && alts.some((a) => this.matchesSimple(a));
    }
    let rest = s;
    const tagMatch = /^([a-zA-Z0-9_-]+)/.exec(rest);
    if (tagMatch) {
      if (this.tagName.toLowerCase() !== (tagMatch[1] as string).toLowerCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    const tokenRe = /\.([a-zA-Z0-9_-]+)|\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g;
    let matchedLen = 0;
    for (const m of rest.matchAll(tokenRe)) {
      matchedLen += m[0].length;
      if (m[1]) {
        if (!this.classList.contains(m[1])) return false;
      } else if (m[2]) {
        const val = this.getAttribute(m[2]);
        if (val === null) return false;
        if (m[3] !== undefined && val !== m[3]) return false;
      }
    }
    return matchedLen === rest.length;
  }

  private matches(selector: string): boolean {
    return selector.split(",").some((part) => this.matchesSimple(part));
  }

  querySelectorAll(selector: string): MockNode[] {
    return this.descendants().filter((n) => n.matches(selector));
  }
  querySelector(selector: string): MockNode | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

describe("render.dom.ts fixes", () => {
  test("clickListener detects multi-notehead chords for single-class toAbc chords and multi-class chords", async () => {
    const abcjs = await dom.loadAbcjs();
    const origRender = abcjs.renderAbc;
    let capturedListener: ((...args: unknown[]) => void) | undefined;
    abcjs.renderAbc = (_el: unknown, _abc: unknown, params: unknown) => {
      capturedListener = (params as { clickListener?: (...args: unknown[]) => void }).clickListener;
      return [{}];
    };
    try {
      const host = new MockNode("div");
      const hits: { ns: number[]; member: number | null; event: unknown }[] = [];
      await dom.renderStaff(host, "X:1\nK:C\n[CEG]4", {
        onClick: (hit) => hits.push(hit),
      });
      expect(capturedListener).toBeDefined();

      const group = new MockNode("g", { className: "abcjs-note oak-e5" });
      group.append(
        new MockNode("path", {
          className: "abcjs-notehead abcjs-chord-pos-1",
          rect: makeRect(10, 40, 10, 8),
        }),
        new MockNode("path", {
          className: "abcjs-notehead abcjs-chord-pos-2",
          rect: makeRect(10, 30, 10, 8),
        }),
        new MockNode("path", {
          className: "abcjs-notehead abcjs-chord-pos-3",
          rect: makeRect(10, 20, 10, 8),
        }),
      );
      // Single !class=oak-e5! emitted by toAbc: clicking middle notehead reports member = 1.
      capturedListener?.(
        { extraClass: "oak-e5", abselem: { elemset: [group] } },
        0,
        "oak-e5",
        {},
        {},
        { clientX: 15, clientY: 34 },
      );
      expect(hits[0]?.ns).toEqual([5]);
      expect(hits[0]?.member).toBe(1);

      // Multi-class chord preserves per-member n resolution.
      capturedListener?.(
        { extraClass: "oak-e10 oak-e11 oak-e12", abselem: { elemset: [group] } },
        0,
        "oak-e10 oak-e11 oak-e12",
        {},
        {},
        { clientX: 15, clientY: 24 },
      );
      expect(hits[1]?.ns).toEqual([10, 11, 12]);
      expect(hits[1]?.member).toBe(12);
    } finally {
      abcjs.renderAbc = origRender;
    }
  });

  test("measureStaff accepts optional prefix parameter like sibling DOM helpers", () => {
    const { score, abc } = notate(
      {
        events: parseNoteList("C4:1"),
        meter: METERS["4/4"],
        key: { tonic: "C", mode: "major" },
        bars: 1,
        staff: "treble",
      },
      { classPrefix: "oak-cb" },
    );
    const host = new MockNode("div");
    const svg = new MockNode("svg", { attrs: { viewBox: "0 0 200 100" } });
    const staffG = new MockNode("g", { className: "abcjs-staff abcjs-l0", rect: makeRect(10, 20, 180, 40) });
    for (let i = 0; i < 5; i++) {
      staffG.append(new MockNode("path", { rect: makeRect(10, 20 + i * 10, 180, 1) }));
    }
    const barG = new MockNode("g", { className: "abcjs-bar abcjs-l0", rect: makeRect(190, 20, 1, 40) });
    const noteG = new MockNode("g", { className: "abcjs-note oak-cb0 abcjs-v0 abcjs-mm0 abcjs-n0" });
    noteG.append(new MockNode("path", { className: "abcjs-notehead", rect: makeRect(60, 55, 10, 8) }));
    svg.append(staffG, barG, noteG);
    host.append(svg);

    expect(dom.measureStaff(host, abc, score).notes).toHaveLength(0);
    const measured = dom.measureStaff(host, abc, score, "oak-cb");
    expect(measured.notes).toHaveLength(1);
    expect(measured.notes[0]?.n).toBe(0);
    expect(measured.notes[0]?.box).toEqual({ x: 60, y: 55, width: 10, height: 8 });
  });

  test("tagChordLabels skips undrawn chords and Romans so subsequent indices do not shift", () => {
    const { score } = notate({
      events: parseNoteList("r:2. G4:4 | C4:1 | G4:1", { meter: METERS["4/4"] }),
      meter: METERS["4/4"],
      key: { tonic: "C", mode: "major" },
      bars: 3,
      pickup: { units: [1, 1] },
      staff: "treble",
      chords: [
        // Falls before the pickup onset (3/4) so no item in bar 0 starts at 0 -> never drawn.
        { bar: 0, beat: 1, symbol: "C" },
        { bar: 1, beat: 1, symbol: "C" },
        { bar: 2, beat: 1, symbol: "G" },
      ],
      romans: [
        { bar: 0, beat: 1, rn: "I" },
        { bar: 1, beat: 1, rn: "I" },
        { bar: 2, beat: 1, rn: "V" },
      ],
    });
    const host = new MockNode("div");
    const svg = new MockNode("svg");
    const cDrawn = new MockNode("text", { className: "abcjs-chord", text: "C" });
    const gDrawn = new MockNode("text", { className: "abcjs-chord", text: "G" });
    const rn1Drawn = new MockNode("text", { className: "abcjs-annotation", text: "I" });
    const rn2Drawn = new MockNode("text", { className: "abcjs-annotation", text: "V" });
    svg.append(cDrawn, gDrawn, rn1Drawn, rn2Drawn);
    host.append(svg);

    dom.tagChordLabels(host, score);
    expect(cDrawn.getAttribute("class")).toContain("oak-ann-at1");
    expect(cDrawn.getAttribute("class")).not.toContain("oak-ann-at0");
    expect(gDrawn.getAttribute("class")).toContain("oak-ann-at2");
    expect(rn1Drawn.getAttribute("class")).toContain("oak-ann-at1");
    expect(rn2Drawn.getAttribute("class")).toContain("oak-ann-at2");
  });

  test("fitDrawn expands viewBox horizontally and vertically for overhanging text, right barlines, and ghost parens", () => {
    const g = globalThis as Record<string, unknown>;
    const prevDoc = g.document;
    g.document = {
      createElementNS: (_ns: string, tag: string) => {
        const node = new MockNode(tag);
        // Simulate centered text overhang past the right edge of the SVG (x: 185, width: 40 -> right = 225).
        node.getBBox = () => {
          const x = Number(node.getAttribute("x") ?? 0);
          const y = Number(node.getAttribute("y") ?? 0);
          if (node.getAttribute("data-oak-ann") === "drawn") {
            return { x: x - 35, y: y - 10, width: 70, height: 14 };
          }
          return { x: x - 4, y: y - 10, width: 8, height: 14 };
        };
        return node;
      },
    };
    try {
      const host = new MockNode("div");
      host.style.paddingBottom = "50%";
      const svg = new MockNode("svg", { attrs: { viewBox: "0 0 200 100" } });
      const staffG = new MockNode("g", {
        className: "abcjs-staff abcjs-l0",
        bbox: { x: 10, y: 20, width: 189, height: 40 },
      });
      // Right barline sitting flush at the right edge (x = 199, width = 1 -> right = 200).
      const barG = new MockNode("g", {
        className: "abcjs-bar abcjs-l0",
        bbox: { x: 199, y: 20, width: 1, height: 40 },
      });
      const noteG = new MockNode("g", { className: "abcjs-note oak-e0 abcjs-l0" });
      const head = new MockNode("path", {
        className: "abcjs-notehead",
        bbox: { x: 180, y: 40, width: 10, height: 8 },
        rect: makeRect(180, 40, 10, 8),
      });
      noteG.append(head);
      svg.append(staffG, barG, noteG);
      host.append(svg);

      dom.placeAnnotations(host, [{ n: 0, noteName: "E♭4 G♭4 B♭4" }], {
        noteName: true,
      });
      const vb1 = (svg.getAttribute("viewBox") ?? "").split(/\s+/).map(Number);
      // Right edge expanded past 200 to cover centered "E♭4 G♭4 B♭4" (185 + 35 + 4 = 224).
      expect((vb1[0] as number) + (vb1[2] as number)).toBeGreaterThanOrEqual(224);
      expect(host.style.paddingBottom).not.toBe("50%");

      // Clearing annotations still fits right barline padding, and markGhostNotes also expands viewBox via fitDrawn.
      dom.placeAnnotations(host, [], {});
      const vbBar = (svg.getAttribute("viewBox") ?? "").split(/\s+/).map(Number);
      expect((vbBar[0] as number) + (vbBar[2] as number)).toBeGreaterThanOrEqual(204);

      // Ghost note near left edge expands x0 negatively.
      head.bbox = { x: 2, y: 40, width: 10, height: 8 };
      barG.bbox = { x: 180, y: 20, width: 1, height: 40 };
      dom.markGhostNotes(host, [{ n: 0, member: 0, eventId: "e0", onset: [0, 1], drum: "sd" }]);
      const vbGhost = (svg.getAttribute("viewBox") ?? "").split(/\s+/).map(Number);
      expect(vbGhost[0] as number).toBeLessThan(0);
    } finally {
      g.document = prevDoc;
    }
  });
});
