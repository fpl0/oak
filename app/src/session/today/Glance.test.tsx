import { describe, expect, mock, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

let sketchItems: { id: string; title: string }[] = [];

mock.module("@tanstack/react-router", () => ({
  Link: ({ children, to, params, ...rest }: Record<string, unknown>) => {
    const href =
      typeof to === "string" && params && typeof params === "object"
        ? to.replace("$sketchId", String((params as Record<string, unknown>).sketchId ?? ""))
        : String(to);
    return createElement("a", { href, ...rest }, children as never);
  },
}));
mock.module(new URL("../../lib/queries.ts", import.meta.url).pathname, () => ({
  useAlbum: () => ({ data: undefined, isPending: false }),
  useBootstrap: () => ({ data: undefined, isPending: false }),
  useCourseProgress: () => ({ data: undefined, isPending: false }),
  useNextUnlocks: () => ({ data: undefined, isError: false }),
  useSketches: () => ({ data: { items: sketchItems } }),
}));
mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: undefined, isPending: false }),
}));
mock.module(new URL("../../album/TrackCover.tsx", import.meta.url).pathname, () => ({
  TrackCover: () => null,
}));
mock.module(new URL("../../map/index.ts", import.meta.url).pathname, () => ({
  OakGlance: () => null,
}));
mock.module(new URL("../../song/AlbumSongs.tsx", import.meta.url).pathname, () => ({
  takeStepsOf: () => [],
}));
mock.module(new URL("../../song/hooks.ts", import.meta.url).pathname, () => ({
  useUnitSongs: () => ({ data: undefined }),
}));
mock.module(new URL("../SketchPreview.tsx", import.meta.url).pathname, () => ({
  default: ({ id, title }: { id: string; title?: string }) =>
    createElement("a", { href: `/studio/${id}` }, title?.trim() || "Your last sketch"),
}));

const { LastSketchCard } = await import("./Glance.tsx");

describe("LastSketchCard", () => {
  test("hides cleanly when there are no sketches", () => {
    sketchItems = [];
    expect(renderToStaticMarkup(createElement(LastSketchCard))).toBe("");
  });

  test("renders sketch title and link instead of a blank skeleton placeholder", () => {
    sketchItems = [{ id: "sk_a2l04", title: "Sampling" }];
    const html = renderToStaticMarkup(createElement(LastSketchCard));
    expect(html).toContain('href="/studio/sk_a2l04"');
    expect(html).toContain("Sampling");
    expect(html).not.toContain("skeleton");
  });

  test("falls back to 'Your last sketch' when title is empty or whitespace", () => {
    sketchItems = [{ id: "sk_blank", title: "   " }];
    const html = renderToStaticMarkup(createElement(LastSketchCard));
    expect(html).toContain('href="/studio/sk_blank"');
    expect(html).toContain("Your last sketch");
  });
});
