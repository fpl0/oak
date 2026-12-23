import {
  BLANK_CODE,
  type Goal,
  type GoalCreate,
  type GoalCreateRequest,
  GoalCreateRequestSchema,
  type GoalUpdate,
} from "@oak/api";
import { tempoLine } from "@oak/theory";
import { tx } from "../db/index.ts";
import type { StoredGoal } from "../db/repos/goals.ts";
import { badRequest, conflict, notFound } from "../errors.ts";
import { idempotent } from "../idempotency.ts";
import { newId, type ServiceContext } from "./context.ts";
import type { LibraryService } from "./library.ts";

// Only the learner checks off a project. Automatic goals remember the original count, so same-day
// activity, frozen clocks, repeated lessons and target edits do not create or erase credit.
function progress(g: StoredGoal, count: number): Goal {
  const { fields, baseline, ...meta } = g;
  const total = fields.target ?? fields.steps.length;
  const achieved = fields.kind === "project" ? fields.steps.filter((s) => s.done).length : count - baseline;
  return {
    ...meta,
    ...fields,
    source: fields.source ?? null,
    sketchId: fields.sketchId ?? null,
    progress: Math.max(0, Math.min(achieved, total)),
    total,
  };
}

export class GoalsService {
  constructor(
    private readonly ctx: ServiceContext,
    private readonly library: Pick<LibraryService, "createSketch">,
  ) {}

  get #repo() {
    return this.ctx.repos.goals;
  }

  list(): Goal[] {
    const rows = this.#repo.list();
    if (!rows.length) return [];
    const counts = this.#repo.counts();
    return rows.map((g) => progress(g, counts[g.fields.kind]));
  }

  // createSketch joins the goal transaction. A failed checklist, pin or
  // revision write cannot leave a sketch behind. A blank earns no streak.
  #linked({ newSketch, ...fields }: GoalCreateRequest): GoalCreate {
    if (fields.sketchId && !this.ctx.repos.sketches.get(fields.sketchId)) throw notFound("Sketch");
    for (const id of new Set(fields.steps.map((s) => s.transcriptionId))) {
      if (id && this.ctx.repos.transcriptions.get(id)?.sourceKind !== "own-audio")
        throw notFound("Recording project");
    }
    if (!newSketch) return fields;
    const { bpm, meter, title } = newSketch;
    const { sketch } = this.library.createSketch({
      title,
      originKind: "free",
      originId: null,
      sessionId: null,
      code: BLANK_CODE.replace("setcpm(90/4)", tempoLine(bpm, meter)),
      bpm,
      meter,
      key: null,
      band: null,
      analysis: null,
      note: null,
      tutorAssisted: false,
      flags: { lockedTools: [], previewTools: [] },
      ranOk: false,
    });
    return { ...fields, sketchId: sketch.id };
  }

  create({ idempotencyKey, ...request }: GoalCreateRequest): Promise<Goal> {
    // One retry covers the whole transaction, including the optional sketch and pin.
    return idempotent(this.ctx, "goals.create", idempotencyKey, request, () => this.#insert(request));
  }

  #insert(request: GoalCreateRequest): Goal {
    return tx(this.ctx.repos.db, () => {
      const fields = this.#linked(request);
      const now = this.ctx.clock.now().toISOString();
      const id = newId("goal");
      const baseline = this.#repo.counts()[fields.kind];
      const g = { id, fields, baseline, revision: 1, createdAt: now, updatedAt: now };
      if (fields.pinned) this.#repo.unpinOthers(id, now);
      this.#repo.insert(g);
      return progress(g, baseline);
    });
  }

  #current(id: string, revision: number): StoredGoal {
    const g = this.#repo.get(id);
    if (!g) throw notFound("Goal");
    if (g.revision !== revision)
      throw conflict("This goal changed elsewhere. Check the latest version and try again.");
    return g;
  }

  update(id: string, { revision, ...changes }: GoalUpdate): Goal {
    return tx(this.ctx.repos.db, () => {
      const g = this.#current(id, revision);
      const merged = GoalCreateRequestSchema.safeParse({ ...g.fields, ...changes });
      if (!merged.success) throw badRequest(merged.error.issues[0]?.message ?? "Invalid goal");
      const fields = this.#linked(merged.data);
      const now = this.ctx.clock.now().toISOString();
      const next = { ...g, fields, updatedAt: now, revision: revision + 1 };
      if (next.fields.pinned) this.#repo.unpinOthers(id, now);
      this.#repo.update(next);
      return progress(next, this.#repo.counts()[next.fields.kind]);
    });
  }

  delete(id: string, revision: number): void {
    tx(this.ctx.repos.db, () => {
      this.#current(id, revision);
      this.#repo.delete(id);
    });
  }
}
