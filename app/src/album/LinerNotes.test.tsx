import { describe, expect, mock, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// AlbumPage transitively pulls Vite-only `?worker` and `.webp` imports; mock those boundaries for SSR test.
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  analyzeCode: async () => ({ ok: true, events: [] }),
  graderHost: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined, isPending: false, isError: false }),
}));
mock.module(new URL("./first-pressing.webp", import.meta.url).pathname, () => ({ default: "" }));

const { LinerNotes } = await import("./AlbumPage.tsx");

describe("LinerNotes", () => {
  test("single-newline lines stay separated by whitespace in rendered markup and text", () => {
    const md = [
      "60 bars at 100 BPM in C major (2:24).",
      "Parts: drums on `drums`, bass on `bass`.",
      "Form: verse chorus bridge.",
      "Moves: secondary dominant; borrowed chord.",
    ].join("\n");
    const html = renderToStaticMarkup(createElement(LinerNotes, { text: md }));
    expect(html).toContain("<br/>");
    const plain = html.replace(/<[^>]+>/g, "");
    expect(plain).not.toContain(".Parts:");
    expect(plain).not.toContain(".Form:");
    expect(plain).not.toContain(".Moves:");
    expect(plain).toContain("2:24).\nParts:");
    expect(plain).toContain("bass.\nForm:");
    expect(plain).toContain("bridge.\nMoves:");
    // Inline code followed by punctuation hugs the code span without an extra space gap.
    expect(html).toContain('<span class="whitespace-nowrap"><code');
    expect(html).toContain("bass</code>.");
    const hatsHtml = renderToStaticMarkup(createElement(LinerNotes, { text: "Parts: drums on `hats`." }));
    expect(hatsHtml).toContain('<span class="whitespace-nowrap"><code');
    expect(hatsHtml).toContain("hats</code>.");
  });
});
