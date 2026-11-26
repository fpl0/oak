import { describe, expect, test } from "bun:test";
import type { ProposalMark } from "@oak/api";
import { defineProposal, type ProposalDef } from "../../../../../content/proposals/index.ts";
import {
  baseLabel,
  loopLabel,
  marksByRef,
  nextOpen,
  proposalCounts,
  proposalItems,
  proposalStatus,
  visibleProposals,
} from "./proposals.ts";

const code = (id: string, base: string, find: string, replace: string, area = "Drills"): ProposalDef =>
  defineProposal({
    id: `${area}.${id}`,
    area,
    title: id,
    listenFor: "?",
    source: "test",
    base: { kind: "code", code: base, bpm: 96, key: null, meter: "4/4", bars: 2 },
    edits: [{ find, replace }],
    loop: { fromBar: 0, bars: 2 },
  });

const DEFS = [
  code("a", 's("bd sd")', "sd", "cp"),
  code("b", 's("bd hh")', "hh", "oh"),
  code("c", 's("bd cp")', "sd", "cp"), // applied: its edit is already in
  code("d", 's("bd hh")', "rim", "cp"), // broken: its text is gone
  code("e", 's("bd ~")', "~", "sd"),
];
const items = proposalItems(DEFS, new Map());
const hashOf = (id: string) => {
  const r = items.find((i) => i.def.id === id)?.resolved;
  return r?.status === "ready" ? r.hash : "";
};
const mark = (ref: string, verdict: ProposalMark["verdict"], hash = hashOf(ref)): ProposalMark => ({
  ref,
  hash,
  verdict,
  note: "",
  at: "2026-11-26T12:00:00.000Z",
});

describe("proposals list", () => {
  test("statuses: unheard, a verdict, and changed when the code moved on", () => {
    const a = items[0];
    if (!a) throw new Error("no item");
    expect(proposalStatus(a, undefined)).toBe("unheard");
    expect(proposalStatus(a, mark("Drills.a", "adopt"))).toBe("adopt");
    expect(proposalStatus(a, mark("Drills.a", "keep", "stale"))).toBe("changed");
  });

  test("counts: applied and broken are apart from the queue", () => {
    const marks = marksByRef([mark("Drills.a", "keep"), mark("Drills.b", "adopt", "stale")]);
    expect(proposalCounts(items, marks)).toEqual({ open: 2, decided: 1, ready: 3, applied: 1, broken: 1 });
  });

  test("visible: applied never; decided ones only with every item shown; broken always", () => {
    const marks = marksByRef([mark("Drills.a", "keep")]);
    expect(visibleProposals(items, marks, true).map((i) => i.def.id)).toEqual([
      "Drills.b",
      "Drills.d",
      "Drills.e",
    ]);
    expect(visibleProposals(items, marks, false).map((i) => i.def.id)).toEqual([
      "Drills.a",
      "Drills.b",
      "Drills.d",
      "Drills.e",
    ]);
  });

  test("next open: after the current one, wrapping, skipping decided, applied and broken", () => {
    const marks = marksByRef([mark("Drills.b", "neither")]);
    expect(nextOpen(items, marks, null)).toBe("Drills.a");
    expect(nextOpen(items, marks, "Drills.a")).toBe("Drills.e");
    expect(nextOpen(items, marks, "Drills.e")).toBe("Drills.a");
    const all = marksByRef([mark("Drills.a", "keep"), mark("Drills.b", "keep"), mark("Drills.e", "adopt")]);
    expect(nextOpen(items, all, "Drills.a")).toBeNull();
  });

  test("labels in the owner's counting", () => {
    expect(loopLabel({ fromBar: 4, bars: 8 })).toBe("bars 5–12");
    expect(loopLabel({ fromBar: 0, bars: 1 })).toBe("bar 1");
    expect(loopLabel(null)).toBe("from the top");
    const song = defineProposal({
      ...(DEFS[0] as ProposalDef),
      id: "U03.x",
      area: "U03",
      base: { kind: "song", song: "usong.U03", flavour: "flavour.jazz-soul" },
    });
    expect(baseLabel(song)).toBe("U03 song, jazz-soul");
  });
});
