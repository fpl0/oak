import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineProposal, type ProposalDef, resolveProposal } from "../content/proposals/index.ts";
import { formatProposals, type MarkRow, readMarks } from "./proposals.ts";

const def = (id: string, base: string, find: string, replace: string): ProposalDef =>
  defineProposal({
    id: `Drills.${id}`,
    area: "Drills",
    title: `Title ${id}`,
    listenFor: "?",
    source: "test",
    base: { kind: "code", code: base, bpm: 96, key: null, meter: "4/4", bars: 1 },
    edits: [{ find, replace }],
    loop: null,
    ...(id === "a" ? { authorNote: "Stands for indie too." } : {}),
  });

const DEFS = [
  def("a", 's("bd sd")', "sd", "cp"),
  def("b", 's("bd hh")', "hh", "oh"),
  def("c", 's("bd cp")', "sd", "cp"),
];
const resolved = new Map(DEFS.map((d) => [d.id, resolveProposal(d)]));
const hash = (id: string) => {
  const r = resolved.get(id);
  return r?.status === "ready" ? r.hash : "";
};

describe("formatProposals", () => {
  test("adopted first with their edits and notes; the rest summarised", () => {
    const marks: MarkRow[] = [
      { ref: "Drills.a", hash: hash("Drills.a"), verdict: "adopt", note: "much better", at: "x" },
      { ref: "Drills.b", hash: hash("Drills.b"), verdict: "neither", note: "too bright", at: "x" },
    ];
    const md = formatProposals(DEFS, resolved, marks);
    expect(md).toContain("1 to apply, 1 neither, 0 kept, 0 still to hear, 1 already in, 0 no longer fit.");
    expect(md).toContain("### Drills.a · Title a");
    expect(md).toContain("- Owner's note: much better");
    expect(md).toContain("- Author's note: Stands for indie too.");
    expect(md).toContain("```js\nsd\n```\nto:\n```js\ncp\n```");
    expect(md).toContain('- Drills.b · Title b — "too bright"');
    expect(md).toContain("## Already in the code\n\n- Drills.c · Title c");
    expect(md.indexOf("## Adopted")).toBeLessThan(md.indexOf("## Neither"));
  });

  test("a verdict on code that changed since is still to hear, and an adopted one says so", () => {
    const md = formatProposals(DEFS, resolved, [
      { ref: "Drills.a", hash: "old", verdict: "adopt", note: "", at: "x" },
    ]);
    expect(md).toContain("The code changed after the verdict");
    expect(md).toContain(
      "## Still to hear\n\n- Drills.a · Title a (code changed since)\n- Drills.b · Title b",
    );
  });
});

describe("readMarks", () => {
  test("reads proposal_marks read-only, and nothing from a database without the table", () => {
    const dir = mkdtempSync(join(tmpdir(), "oak-proposals-"));
    try {
      const path = join(dir, "oak.db");
      const db = new Database(path);
      db.exec(readFileSync(join(import.meta.dir, "../server/src/db/migrations/0013_feedback.sql"), "utf8"));
      db.run(
        "INSERT INTO proposal_marks (ref, hash, verdict, note, at) VALUES ('Drills.a', 'h', 'adopt', 'n', 't')",
      );
      db.close();
      expect(readMarks(path)).toEqual([{ ref: "Drills.a", hash: "h", verdict: "adopt", note: "n", at: "t" }]);
      const empty = join(dir, "empty.db");
      new Database(empty).close();
      expect(readMarks(empty)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
