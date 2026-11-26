import type { AppDeps } from "../deps.ts";
import type { Mounter } from "./define.ts";

export function walkthroughsRoutes(mount: Mounter, d: AppDeps): void {
  const service = d.services.walkthroughs;
  mount("walkthroughs.list", ({ query }) => service.list(query.recheck === "1"));
  // Hono decodes the single path parameter once, including encoded slashes. Do not decode again.
  mount("walkthroughs.file", ({ params }, c) => service.file(params.id, params.path, c.req.raw));
  mount("walkthroughs.start", ({ params }) => service.start(params.id));
  mount("walkthroughs.step", ({ params, body }) => {
    service.step(params.id, body.step);
    return { ok: true as const };
  });
  mount("walkthroughs.finish", ({ params }) => {
    service.finish(params.id);
    return { ok: true as const };
  });
  mount("walkthroughs.release", ({ params }) => service.release(params.id));
}
