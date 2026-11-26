// The owner's feedback on Oak (spec docs/superpowers/specs/2026-11-26-feedback-design.md, migration 0013):
// "Felt off" notes and verdicts on proposed sound changes. Local only, every build.
import type { AppDeps } from "../deps.ts";
import { badRequest, notFound } from "../errors.ts";
import type { Mounter } from "./define.ts";

export function feedbackRoutes(mount: Mounter, d: AppDeps): void {
  const repo = d.repos.feedback;

  mount("notes.create", ({ body }) =>
    repo.addNote({
      ...body,
      at: d.clock.now().toISOString(),
      appVersion: d.config.appVersion,
      contentVersion: d.content.contentVersion,
      status: "open",
    }),
  );
  mount("notes.list", () => ({ items: repo.notes() }));
  mount("notes.update", ({ params, body }) => {
    const id = Number(params.id);
    if (!Number.isInteger(id)) throw badRequest("note id must be an integer");
    const note = repo.setNoteStatus(id, body.status);
    if (note === null) throw notFound(`note ${id}`);
    return note;
  });

  mount("proposals.marks", () => ({ items: repo.marks() }));
  mount("proposals.mark", ({ params, body }) => {
    if (params.ref.length > 200) throw badRequest("proposal reference too long");
    return repo.putMark({ ref: params.ref, ...body, at: d.clock.now().toISOString() });
  });
}
