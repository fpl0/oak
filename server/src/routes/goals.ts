import type { GoalsService } from "../services/goals.ts";
import type { Mounter } from "./define.ts";

export function goalsRoutes(mount: Mounter, goals: GoalsService): void {
  mount("goals.list", () => ({ items: goals.list() }));
  mount("goals.create", ({ body }) => goals.create(body));
  mount("goals.update", ({ params, body }) => goals.update(params.id, body));
  mount("goals.delete", ({ params, query }) => {
    goals.delete(params.id, Number(query.revision));
    return { ok: true };
  });
}
