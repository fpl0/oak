import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { SketchVersion } from "@oak/api";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(new URL("../ui/kit/Dialog.tsx", import.meta.url).pathname, () => ({
  Dialog: ({ children, description, open }: { children: unknown; description?: string; open: boolean }) =>
    open ? (
      <div>
        {description ? <p data-testid="dialog-desc">{description}</p> : null}
        {children as never}
      </div>
    ) : null,
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ExportDialog } = await import("./StudioDialogs.tsx");

const version = {
  version: 2,
  code: 'setcpm(96/4)\n\ndrums: s("bd ~ sd ~")',
  bpm: 96,
  meter: "4/4",
  key: { tonic: "C", mode: "major" },
  band: null,
  analysis: null,
  note: null,
  tutorAssisted: false,
  ranOk: true,
  flags: { lockedTools: [], previewTools: [] },
  createdAt: "2026-12-01T00:00:00Z",
} as unknown as SketchVersion;

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => root?.unmount());
});

afterAll(async () => {
  container.remove();
  await GlobalRegistrator.unregister();
});

describe("ExportDialog", () => {
  test("shows an unrun-edits note only when dirty is true", () => {
    root = createRoot(container);
    act(() => {
      root.render(
        <ExportDialog
          open
          onClose={() => {}}
          sketch={{ title: "My groove" }}
          version={version}
          liner={[]}
          dirty={false}
        />,
      );
    });
    expect(container.querySelector('[data-testid="export-dirty-note"]')).toBeNull();

    act(() => {
      root.render(
        <ExportDialog
          open
          onClose={() => {}}
          sketch={{ title: "My groove" }}
          version={version}
          liner={[]}
          dirty
        />,
      );
    });
    const note = container.querySelector('[data-testid="export-dirty-note"]');
    expect(note).not.toBeNull();
    expect(note?.textContent).toContain("Play");
    expect(note?.textContent).toContain("Name version");
  });
});
