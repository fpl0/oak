import { describe, expect, test } from "bun:test";
import { cleanReturnHref, isReturnTargetPath, noteReturnTarget, returnLabelOf, returnTarget } from "./nav.ts";

describe("nav return targets", () => {
  test("returnLabelOf names NavRail routes, capstone routes, and falls back to Today", () => {
    expect(returnLabelOf("/")).toBe("Today");
    expect(returnLabelOf("/oak")).toBe("The Oak");
    expect(returnLabelOf("/toolbox/stack")).toBe("Toolbox");
    expect(returnLabelOf("/song/U01")).toBe("Album");
    expect(returnLabelOf("/capstone/C7")).toBe("Capstone");
    expect(returnLabelOf("/capstone")).toBe("Capstone");
    expect(returnLabelOf("/somewhere")).toBe("Today");
  });

  test("isReturnTargetPath accepts known shell routes and rejects unknown 404 paths", () => {
    expect(isReturnTargetPath("/")).toBe(true);
    expect(isReturnTargetPath("/oak")).toBe(true);
    expect(isReturnTargetPath("/toolbox/stack")).toBe(true);
    expect(isReturnTargetPath("/song/U01")).toBe(true);
    expect(isReturnTargetPath("/capstone/C7")).toBe(true);
    expect(isReturnTargetPath("/does-not-exist")).toBe(false);
    expect(isReturnTargetPath("/somewhere")).toBe(false);
  });

  test("noteReturnTarget records capstone href with Capstone label", () => {
    noteReturnTarget("/capstone/C7", "/capstone/C7");
    expect(returnTarget()).toEqual({ href: "/capstone/C7", label: "Capstone" });
  });

  test("noteReturnTarget ignores unknown 404 paths so FocusBar back never returns to a 404", () => {
    noteReturnTarget("/oak", "/oak?view=course");
    noteReturnTarget("/does-not-exist", "/does-not-exist");
    expect(returnTarget()).toEqual({ href: "/oak?view=course", label: "The Oak" });
  });

  test("noteReturnTarget strips transient /practice?deck= params so < Practice never reopens a stale deck", () => {
    expect(cleanReturnHref("/practice", "/practice?deck=deck.int.names")).toBe("/practice");
    expect(cleanReturnHref("/practice", "/practice?deck=deck.int.names&leaf=E04")).toBe("/practice");
    expect(cleanReturnHref("/oak", "/oak?view=course")).toBe("/oak?view=course");
    noteReturnTarget("/practice", "/practice?deck=deck.int.names");
    expect(returnTarget()).toEqual({ href: "/practice", label: "Practice" });
  });
});
