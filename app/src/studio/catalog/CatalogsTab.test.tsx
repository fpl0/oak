import { describe, expect, mock, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

mock.module("@tanstack/react-router", () => ({
  Link: ({ children, to, ...rest }: Record<string, unknown>) =>
    createElement("a", { href: String(to), ...rest }, children as never),
  useNavigate: () => () => {},
}));
mock.module(new URL("./catalog-queries.ts", import.meta.url).pathname, () => ({
  useCatalogs: () => ({ isPending: false, isError: false, data: { items: [] } }),
  useCatalogCreate: () => ({ mutateAsync: async () => ({}) }),
}));
mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined, isPending: false, isError: false }),
}));
mock.module(new URL("../../lib/queries.ts", import.meta.url).pathname, () => ({
  apiQuery: () => ({ queryKey: ["test"], queryFn: async () => ({}) }),
  audioUrl: () => "",
  useProfile: () => ({ data: undefined }),
  useSketchCreate: () => ({ mutateAsync: async () => ({}) }),
  useSketches: () => ({ data: { items: [] } }),
  useTranscriptions: () => ({ data: { items: [] } }),
}));

const { CatalogsTab } = await import("./CatalogsTab.tsx");
const { CATALOG_WORDS } = await import("./model.ts");

const decode = (html: string) => html.replace(/&#x27;/g, "'");

describe("CatalogsTab intro deduplication", () => {
  test("renders intro once when browsing and once (not twice) when CatalogFlow is open", () => {
    const listHtml = decode(renderToStaticMarkup(createElement(CatalogsTab, { initialMode: null })));
    expect(listHtml.split(CATALOG_WORDS.intro).length - 1).toBe(1);

    const refHtml = decode(renderToStaticMarkup(createElement(CatalogsTab, { initialMode: "reference" })));
    expect(refHtml.split(CATALOG_WORDS.intro).length - 1).toBe(1);

    const outsideHtml = decode(renderToStaticMarkup(createElement(CatalogsTab, { initialMode: "outside" })));
    expect(outsideHtml).not.toContain(CATALOG_WORDS.intro);
    expect(outsideHtml.split(CATALOG_WORDS.outsideIntro).length - 1).toBe(1);
  });
});
