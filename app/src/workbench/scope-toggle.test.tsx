import { afterAll, afterEach, beforeEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { ScopeTap } from "@oak/strudel";

mock.module("@oak/audio", () => ({
  harmonicLevels: () => [],
  spectrumBands: () => [],
  steadyWave: (x: Float32Array) => x,
}));

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ScopePanel } = await import("./ScopePanel.tsx");

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

const stubTap: ScopeTap = {
  fftSize: 256,
  sampleRate: 48000,
  wave: (buf) => buf.fill(0),
  spectrum: (buf) => buf.fill(-100),
};

beforeEach(() => {
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
});

afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

test("toggling Wave or Spectrum while stopped immediately fits and draws the newly mounted canvas", () => {
  const fills: string[] = [];
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    const id = this.dataset.testid ?? "canvas";
    return {
      setTransform() {},
      fillRect() {
        fills.push(id);
      },
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      lineJoin: "miter",
    } as unknown as CanvasRenderingContext2D;
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;

  try {
    const renderShow = (show: { wave: boolean; spectrum: boolean }) => {
      act(() => {
        root.render(
          <ScopePanel
            tap={stubTap}
            show={show}
            playing={false}
            probe={null}
            probeKind={null}
            f0={null}
            sourceNote="the whole mix"
            ran={false}
          />,
        );
      });
    };

    renderShow({ wave: true, spectrum: false });
    expect(fills).toContain("scope-wave");
    expect(fills).not.toContain("scope-spectrum");

    // Toggling spectrum on while stopped must draw scope-spectrum immediately instead of leaving it blank.
    fills.length = 0;
    renderShow({ wave: true, spectrum: true });
    expect(fills).toContain("scope-spectrum");
    const specCanvas = box.querySelector<HTMLCanvasElement>('[data-testid="scope-spectrum"]');
    expect(specCanvas?.style.height).toBe("88px");

    // Toggling wave off then back on while stopped must draw scope-wave immediately.
    renderShow({ wave: false, spectrum: true });
    fills.length = 0;
    renderShow({ wave: true, spectrum: true });
    expect(fills).toContain("scope-wave");
    const waveCanvas = box.querySelector<HTMLCanvasElement>('[data-testid="scope-wave"]');
    expect(waveCanvas?.style.height).toBe("88px");
  } finally {
    HTMLCanvasElement.prototype.getContext = origGetContext;
  }
});
