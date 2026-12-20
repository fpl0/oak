import { afterAll, afterEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { ReactNode } from "react";
import type { CeremonyData } from "./Ceremony.tsx";
import type { ReleaseDialogProps } from "./ReleaseDialog.tsx";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, MediaRecorder: undefined });
let album: { tracks: { id: string }[]; shelf: { id: string }[] } | undefined;
let sent: { shelved?: boolean } | undefined;
let saved: CeremonyData | undefined;
const trackId = "trk_room";
mock.module(new URL("../lib/queries.ts", import.meta.url).pathname, () => ({
  useAlbum: () => ({ data: album }),
}));
mock.module(new URL("../album/title.ts", import.meta.url).pathname, () => ({
  DEFAULT_ALBUM_TITLE: "Oak Sessions",
  ALBUM_TITLE_MAX: 120,
  useAlbumTitle: () => ({ named: false, title: "Oak Sessions" }),
}));
mock.module(new URL("../ui/kit/Dialog.tsx", import.meta.url).pathname, () => ({
  Dialog: ({ children, footer, title }: { children: ReactNode; footer: ReactNode; title: string }) => (
    <div>
      {title}
      {children}
      {footer}
    </div>
  ),
}));
mock.module(new URL("../ui/kit/Toast.tsx", import.meta.url).pathname, () => ({
  toast: { success: () => {} },
}));
mock.module(new URL("../ui/AlbumCover.tsx", import.meta.url).pathname, () => ({ AlbumCover: () => null }));
mock.module(new URL("../workbench/services.tsx", import.meta.url).pathname, () => ({
  useWorkbenchServices: () => ({ oak: {} }),
}));
mock.module("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
mock.module(new URL("./content.ts", import.meta.url).pathname, () => ({ FLAVOUR_TITLE: {} }));
mock.module(new URL("./piece.ts", import.meta.url).pathname, () => ({ clock: () => "" }));
mock.module(new URL("./engine.ts", import.meta.url).pathname, () => ({
  recordPerformance: () => {},
  releaseTrack: async (input: { shelved?: boolean; state: { trackId: string | null } }) => {
    sent = input;
    // Existing server-side track is on the Shelf, independent of the client's album query.
    const revision = input.state.trackId !== null;
    return {
      track: {
        id: trackId,
        title: "Small room",
        side: "A",
        trackNo: 2,
        shelved: input.shelved ?? revision,
        coverSeed: "oak",
        versions: [],
      },
      version: revision ? 2 : 1,
      audioError: null,
    };
  },
}));
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ReleaseDialog } = await import("./ReleaseDialog.tsx");
const { Ceremony, releasePlace } = await import("./Ceremony.tsx");
const host = document.createElement("div");
document.body.appendChild(host);
let root: ReturnType<typeof createRoot>;

function open(id: string | null = trackId) {
  root = createRoot(host);
  const props: ReleaseDialogProps = {
    def: { id: "C1" } as unknown as ReleaseDialogProps["def"],
    state: { trackId: id } as ReleaseDialogProps["state"],
    official: { version: 2, bars: 1, code: "", n: null, key: null, analysis: null },
    review: null,
    includeReviewDefault: false,
    flavour: null,
    sketchId: "sk",
    sessionId: null,
    tags: [],
    defaultTitle: "Small room",
    notesFor: () => "",
    editor: () => null,
    onClose: () => {},
    onReleased: (data) => {
      saved = data;
    },
  };
  act(() => root.render(<ReleaseDialog {...props} />));
}

async function release() {
  const button = Array.from(host.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("Release without a recording"),
  );
  expect(button).toBeDefined();
  await act(async () => {
    button?.click();
    await Promise.resolve();
  });
  if (!saved) throw new Error(host.textContent ?? "Release failed");
  const data = saved;
  act(() => root.render(<Ceremony data={data} inSession={false} onContinue={() => {}} onClose={() => {}} />));
  return host.textContent;
}
afterEach(() => {
  act(() => root.unmount());
  album = undefined;
  saved = undefined;
  sent = undefined;
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

test("releasing with a delayed album query preserves a shelved track and shows its actual place", async () => {
  open();
  const text = await release();
  expect(sent).not.toHaveProperty("shelved");
  expect(text).toContain("On the Shelf");
  expect(text).not.toContain("Side A");
  expect(text).not.toContain("is on the album");
});

test("a stale album list cannot undo a later move to the Shelf", async () => {
  album = { tracks: [{ id: trackId }], shelf: [] };
  open();
  expect(host.querySelector("#rel-shelf")?.getAttribute("aria-checked")).toBe("false");
  const text = await release();
  expect(sent).not.toHaveProperty("shelved");
  expect(text).toContain("On the Shelf");
});

test("an explicit choice to return the track to the album is sent and confirmed", async () => {
  album = { tracks: [], shelf: [{ id: trackId }] };
  open();
  const toggle = host.querySelector<HTMLButtonElement>("#rel-shelf");
  expect(toggle?.getAttribute("aria-checked")).toBe("true");
  act(() => toggle?.click());
  const text = await release();
  expect(sent).toHaveProperty("shelved", false);
  expect(text).toContain("Side A · track 2");
  expect(text).toContain("is on the album");
});

test("a first release on the Shelf skips album naming and confirms the Shelf", async () => {
  album = { tracks: [], shelf: [] };
  open(null);
  expect(host.querySelectorAll("#rel-album")).toHaveLength(1);
  act(() => host.querySelector<HTMLButtonElement>("#rel-shelf")?.click());
  expect(host.querySelectorAll("#rel-album")).toHaveLength(0);
  expect(host.textContent).toContain("Release to the Shelf");
  const text = await release();
  expect(sent).toHaveProperty("shelved", true);
  expect(text).toContain("On the Shelf");
});

test("the workspace waits for track data before showing an album or Shelf label", () => {
  expect(releasePlace()).toBe("Released");
  expect(releasePlace({ shelved: true })).toBe("On the Shelf");
  expect(releasePlace({ shelved: false })).toBe("On the album");
});
