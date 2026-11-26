// `bun run proposals [--db <path>]`: the owner's verdicts on proposed sound changes (Settings › Listening pass ›
// Proposed changes), as Markdown for Claude. Adopted proposals come first with their exact edits: Claude applies
// them to the song builders (content/unit-songs, content/bands, …), after which they resolve as "applied" and leave
// the queue. Reads the database read-only; never writes.
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadLessons } from "../content/lib/load.bun.ts";
import {
  type ExampleCode,
  type ProposalDef,
  proposals,
  type ResolvedProposal,
  resolveProposal,
} from "../content/proposals/index.ts";

export interface MarkRow {
  ref: string;
  hash: string;
  verdict: string;
  note: string;
  at: string;
}

const fence = (code: string) => `\`\`\`js\n${code}\n\`\`\``;

function where(def: ProposalDef): string {
  const b = def.base;
  switch (b.kind) {
    case "song":
      return `${b.song} ${b.flavour}`;
    case "band":
      return `${b.band} ${b.flavour}`;
    case "example":
      return `${b.lessonId}@${b.exampleId}`;
    case "code":
      return "drill code (copied in the proposal)";
  }
}

/** The report: adopted (to apply), neither (with notes), kept, still to hear, and proposals that no longer fit. */
export function formatProposals(
  defs: readonly ProposalDef[],
  resolved: ReadonlyMap<string, ResolvedProposal>,
  marks: readonly MarkRow[],
): string {
  const byRef = new Map(marks.map((m) => [m.ref, m]));
  const rows = defs.map((def) => {
    const r = resolved.get(def.id) ?? { status: "broken" as const, id: def.id, reason: "not resolved" };
    const m = byRef.get(def.id);
    const stale = m !== undefined && r.status === "ready" && m.hash !== r.hash;
    return { def, r, m, stale };
  });
  const out: string[] = ["# Proposals", ""];
  const adopted = rows.filter((x) => x.m?.verdict === "adopt" && x.r.status === "ready");
  const neither = rows.filter((x) => x.m?.verdict === "neither" && x.r.status === "ready");
  const kept = rows.filter((x) => x.m?.verdict === "keep" && x.r.status === "ready");
  const open = rows.filter((x) => x.r.status === "ready" && (!x.m || x.stale));
  const applied = rows.filter((x) => x.r.status === "applied");
  const broken = rows.filter((x) => x.r.status === "broken");
  out.push(
    `${adopted.length} to apply, ${neither.length} neither, ${kept.length} kept, ${open.length} still to hear, ${applied.length} already in, ${broken.length} no longer fit.`,
    "",
  );
  if (adopted.length > 0) {
    out.push("## Adopted: apply these", "");
    for (const { def, m, stale } of adopted) {
      out.push(`### ${def.id} · ${def.title}`, "");
      out.push(`- In: ${where(def)}`);
      if (stale) out.push("- The code changed after the verdict: check it still applies as heard.");
      if (m?.note) out.push(`- Owner's note: ${m.note}`);
      if (def.authorNote) out.push(`- Author's note: ${def.authorNote}`);
      out.push("");
      def.edits.forEach((e, i) => {
        out.push(`Edit ${i + 1}, from:`, fence(e.find), "to:", fence(e.replace), "");
      });
    }
  }
  const short = (title: string, list: typeof rows) => {
    if (list.length === 0) return;
    out.push(`## ${title}`, "");
    for (const { def, m, stale } of list)
      out.push(
        `- ${def.id} · ${def.title}${m?.note ? ` — "${m.note}"` : ""}${stale ? " (code changed since)" : ""}`,
      );
    out.push("");
  };
  short("Neither: the owner's notes say what to try", neither);
  short("Kept as it is", kept);
  short("Still to hear", open);
  short("Already in the code", applied);
  if (broken.length > 0) {
    out.push("## No longer fit today's code", "");
    for (const { def, r } of broken) out.push(`- ${def.id} · ${r.status === "broken" ? r.reason : ""}`);
    out.push("");
  }
  return out.join("\n");
}

export function readMarks(dbPath: string): MarkRow[] {
  const db = new Database(dbPath, { readonly: true });
  try {
    const has = db
      .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'proposal_marks'")
      .get();
    if (!has) return [];
    return db
      .query("SELECT ref, hash, verdict, note, at FROM proposal_marks ORDER BY ref")
      .all() as MarkRow[];
  } finally {
    db.close();
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--db");
  const dbPath = i >= 0 && args[i + 1] ? (args[i + 1] as string) : join(homedir(), ".oak", "oak.db");
  if (!existsSync(dbPath)) {
    console.error(`No database at ${dbPath}.`);
    process.exit(1);
  }
  const examples = new Map<string, ExampleCode>();
  for (const { def } of (await loadLessons()).lessons)
    for (const step of def.steps)
      if (step.example)
        examples.set(`${def.id}@${step.example.id}`, {
          code: step.example.code,
          bars: step.example.bars,
          key: def.key,
          meter: def.meter,
        });
  const lookup = (ref: string) => examples.get(ref) ?? null;
  const resolved = new Map(proposals.map((p) => [p.id, resolveProposal(p, lookup)]));
  console.log(formatProposals(proposals, resolved, readMarks(dbPath)));
}
