import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { Trial } from "@oak/api";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: null }),
  contentQueryOptions: () => ({}),
  loadContent: async () => null,
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { useLive } = await import("./runtime.ts");
const { SingPanel } = await import("./SingPanel.tsx");
type SingTarget = import("./SingPanel.tsx").SingTarget;

const TRIAL = {
  family: "fam.deg.sing",
  params: { mode: "sing" },
} as unknown as Trial;

describe("SingPanel", () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  const origGetCtx = HTMLCanvasElement.prototype.getContext;
  const origPerfNow = performance.now;
  let fakeNow = 1000;
  const moveTos: [number, number][] = [];
  const lineTos: [number, number][] = [];
  const fonts: string[] = [];
  let clearCount = 0;

  const fakeCtx = {
    setTransform() {},
    clearRect() {
      clearCount++;
    },
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    moveTo(x: number, y: number) {
      moveTos.push([x, y]);
    },
    lineTo(x: number, y: number) {
      lineTos.push([x, y]);
    },
    stroke() {},
    fillText() {
      fonts.push(this.font);
    },
    fillStyle: "",
    strokeStyle: "",
    font: "",
    lineWidth: 1,
    lineJoin: "",
  };

  beforeEach(() => {
    fakeNow = 1000;
    moveTos.length = 0;
    lineTos.length = 0;
    fonts.length = 0;
    clearCount = 0;
    delete document.documentElement.dataset.theme;
    useLive.getState().reset();
    performance.now = () => fakeNow;
    HTMLCanvasElement.prototype.getContext = (() => fakeCtx) as unknown as typeof origGetCtx;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    useLive.getState().reset();
    performance.now = origPerfNow;
    HTMLCanvasElement.prototype.getContext = origGetCtx;
  });

  test("memoizes labelText and keeps 250ms needle throttle across frequent levelDb renders", () => {
    const targets: SingTarget[] = [{ midi: 60, on: 0, off: 2 }];
    const origSub = useLive.subscribe;
    let subCount = 0;
    useLive.subscribe = ((...args: Parameters<typeof origSub>) => {
      subCount++;
      return origSub(...args);
    }) as typeof origSub;

    try {
      act(() => {
        root.render(
          <SingPanel
            trial={TRIAL}
            targets={targets}
            tolCents={50}
            active={true}
            micOpen={true}
            label="Sing"
          />,
        );
      });
      expect(subCount).toBe(1);

      // First voiced frame at t = 1000ms sets needle ("spot on").
      act(() => {
        useLive.setState({ frames: [{ t: 0.2, midi: 60 }], levelDb: -25 });
      });
      expect(host.querySelector('[data-testid="sing-needle"]')?.textContent).toContain("spot on");
      expect(subCount).toBe(1);

      // Rapid levelDb + pitch updates within 250ms must NOT re-subscribe or bypass the throttle.
      fakeNow = 1100;
      act(() => {
        useLive.setState({
          frames: [
            { t: 0.2, midi: 60 },
            { t: 0.3, midi: 60.8 },
          ],
          levelDb: -20,
        });
      });
      expect(subCount).toBe(1);
      expect(host.querySelector('[data-testid="sing-needle"]')?.textContent).toContain("spot on");

      // After >250ms, the needle updates to the new pitch ("high (+80¢)").
      fakeNow = 1300;
      act(() => {
        useLive.setState({
          frames: [
            { t: 0.2, midi: 60 },
            { t: 0.3, midi: 60.8 },
          ],
          levelDb: -18,
        });
      });
      expect(subCount).toBe(1);
      expect(host.querySelector('[data-testid="sing-needle"]')?.textContent).toContain("high (+80¢)");
    } finally {
      useLive.subscribe = origSub;
    }
  });

  test("breaks canvas trace stroke on jumps > 6 semitones (octave-fold wrap)", () => {
    const targets: SingTarget[] = [{ midi: 60, on: 0, off: 2 }];
    // 65 (+5) then 67 -> folded to 55 (-5): 10-semitone jump across the ±6 boundary.
    useLive.setState({
      frames: [
        { t: 0.2, midi: 65 },
        { t: 0.4, midi: 67 },
      ],
    });
    act(() => {
      root.render(
        <SingPanel trial={TRIAL} targets={targets} tolCents={50} active={true} micOpen={true} label="Sing" />,
      );
    });
    expect(moveTos).toHaveLength(2);
    expect(lineTos).toHaveLength(0);
  });

  test("guards empty targets so canvas coordinates are always finite", () => {
    useLive.setState({ frames: [{ t: 0.2, midi: 60 }] });
    act(() => {
      root.render(
        <SingPanel trial={TRIAL} targets={[]} tolCents={50} active={false} micOpen={false} label="Sing" />,
      );
    });
    expect(moveTos).toHaveLength(1);
    const [x, y] = moveTos[0] as [number, number];
    expect(Number.isFinite(x)).toBe(true);
    expect(Number.isFinite(y)).toBe(true);
  });

  test("resolves ctx.font without CSS var() and redraws immediately on Paper↔Bark theme switch", async () => {
    const targets: SingTarget[] = [{ midi: 60, on: 0, off: 2 }];
    act(() => {
      root.render(
        <SingPanel
          trial={TRIAL}
          targets={targets}
          tolCents={50}
          active={false}
          micOpen={false}
          label="Sing"
        />,
      );
    });
    expect(fonts.length).toBeGreaterThan(0);
    for (const f of fonts) expect(f).not.toContain("var(");

    const before = clearCount;
    await act(async () => {
      document.documentElement.dataset.theme = "bark";
      await Promise.resolve();
    });
    expect(clearCount).toBeGreaterThan(before);
    const afterBark = clearCount;
    await act(async () => {
      document.documentElement.dataset.theme = "paper";
      await Promise.resolve();
    });
    expect(clearCount).toBeGreaterThan(afterBark);
  });
});
