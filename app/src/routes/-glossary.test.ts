import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isRedirect } from "@tanstack/react-router";
import { Route } from "./glossary.tsx";

describe("/glossary legacy redirect", () => {
  test("redirects to /toolbox with replace: true and is registered in routeTree.gen.ts", () => {
    const beforeLoad = Route.options.beforeLoad;
    expect(typeof beforeLoad).toBe("function");
    let caught: unknown;
    try {
      beforeLoad?.({} as never);
    } catch (e) {
      caught = e;
    }
    expect(isRedirect(caught)).toBe(true);
    expect((caught as { options: { to: string; replace?: boolean } }).options).toMatchObject({
      to: "/toolbox",
      replace: true,
    });

    const tree = readFileSync(join(import.meta.dir, "../routeTree.gen.ts"), "utf8");
    expect(tree).toContain('path: "/glossary"');
  });
});
