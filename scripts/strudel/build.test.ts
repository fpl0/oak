import { expect, test } from "bun:test";
import { type PackageJson, rewriteVersions } from "./build.ts";

test("rewriteVersions pins workspace ranges to the -main.<sha> versions", () => {
  const pkgs: Record<string, PackageJson> = {
    core: { name: "@strudel/core", version: "1.2.6", dependencies: { "fraction.js": "^5.2.1" } },
    webaudio: {
      name: "@strudel/webaudio",
      version: "1.3.0",
      dependencies: { "@strudel/core": "workspace:*", "fraction.js": "^5.2.1", nanostores: "catalog:" },
    },
  };
  const out = rewriteVersions(pkgs, "b8b59d9");
  expect(out.core?.version).toBe("1.2.6-main.b8b59d9");
  expect(out.webaudio?.version).toBe("1.3.0-main.b8b59d9");
  expect(out.webaudio?.dependencies?.["@strudel/core"]).toBe("1.2.6-main.b8b59d9");
  expect(out.core?.dependencies).toEqual({ "fraction.js": "^5.2.1" });
  expect(out.webaudio?.dependencies?.["fraction.js"]).toBe("^5.2.1");
  expect(out.webaudio?.dependencies?.nanostores).toBe("catalog:");
  // The input is not mutated.
  expect(pkgs.core?.version).toBe("1.2.6");
});

test("rewriteVersions fails loudly on a workspace range to a package outside the set", () => {
  const pkgs: Record<string, PackageJson> = {
    webaudio: {
      name: "@strudel/webaudio",
      version: "1.3.0",
      dependencies: { "@strudel/dough": "workspace:*" },
    },
  };
  expect(() => rewriteVersions(pkgs, "b8b59d9")).toThrow("@strudel/dough");
});
