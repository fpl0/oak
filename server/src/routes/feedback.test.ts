// "Felt off" notes and proposal verdicts over HTTP (migration 0013), and the data reset keeping both.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { FeltNote, ProposalMark } from "@oak/api";
import { type Harness, harness } from "../testing/harness.ts";

let h: Harness;
beforeEach(async () => {
  h = await harness({ now: "2026-11-26T12:00:00.000Z" });
});
afterEach(async () => {
  await h.close();
});

const NOTE = {
  note: "The Check button did nothing the first time.",
  route: "/learn/U01.L02?step=S3",
  pageTitle: "U01.L02 · Count to four",
  subjectTitle: "U01.L02 · Count to four",
  lessonId: "U01.L02",
  stepId: "S3",
  code: 's("bd*4")',
  lastResult: { passed: false, anything: ["kept as given"] },
  context: { theme: "bark", viewport: "1440x900" },
  errors: ["TypeError: x is undefined"],
};

describe("felt notes", () => {
  test("a note saves with where it was written and comes back newest first", async () => {
    const a = await h.json<FeltNote>("POST", "/api/notes", NOTE);
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ ...NOTE, status: "open", at: "2026-11-26T12:00:00.000Z" });
    expect(typeof a.body.appVersion).toBe("string");
    const b = await h.json<FeltNote>("POST", "/api/notes", {
      ...NOTE,
      note: "Second",
      subjectTitle: null,
      lessonId: null,
      stepId: null,
      code: null,
      lastResult: null,
      context: null,
      errors: [],
    });
    expect(b.status).toBe(200);
    const list = await h.json<{ items: FeltNote[] }>("GET", "/api/notes");
    expect(list.body.items.map((n) => n.note)).toEqual(["Second", NOTE.note]);
    expect(list.body.items[1]?.lastResult).toEqual(NOTE.lastResult);
  });

  test("an empty note is refused", async () => {
    const r = await h.json("POST", "/api/notes", { ...NOTE, note: "   " });
    expect(r.status).toBe(400);
  });

  test("a note's status can be set; an unknown note is 404", async () => {
    const a = await h.json<FeltNote>("POST", "/api/notes", NOTE);
    const r = await h.json<FeltNote>("PATCH", `/api/notes/${a.body.id}`, { status: "fixed" });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe("fixed");
    expect((await h.json("PATCH", "/api/notes/999", { status: "fixed" })).status).toBe(404);
    expect((await h.json("PATCH", `/api/notes/${a.body.id}`, { status: "triaged" })).status).toBe(400);
  });
});

describe("proposal marks", () => {
  test("a verdict is saved and replaced, never duplicated", async () => {
    const put = (verdict: string, hash = "abc") =>
      h.json<ProposalMark>("PUT", "/api/proposals/marks/U03.hats-push", { hash, verdict, note: "" });
    expect((await put("adopt")).status).toBe(200);
    expect((await put("keep", "def")).status).toBe(200);
    expect((await put("maybe")).status).toBe(400);
    const list = await h.json<{ items: ProposalMark[] }>("GET", "/api/proposals/marks");
    expect(list.body.items).toEqual([
      { ref: "U03.hats-push", hash: "def", verdict: "keep", note: "", at: "2026-11-26T12:00:00.000Z" },
    ]);
  });
});

describe("data reset", () => {
  test("keeps the owner's notes and verdicts", async () => {
    await h.json("POST", "/api/notes", NOTE);
    await h.json("PUT", "/api/proposals/marks/U03.hats-push", { hash: "abc", verdict: "adopt", note: "yes" });
    h.server.deps.services.backup.reset();
    const notes = await h.json<{ items: FeltNote[] }>("GET", "/api/notes");
    expect(notes.body.items.map((n) => n.note)).toEqual([NOTE.note]);
    const marks = await h.json<{ items: ProposalMark[] }>("GET", "/api/proposals/marks");
    expect(marks.body.items.map((m) => m.verdict)).toEqual(["adopt"]);
  });
});
