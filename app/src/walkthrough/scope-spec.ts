import type { WalkthroughDef } from "@oak/content-kit";
import type { WalkthroughScopeSpec } from "../../../packages/strudel/src/walkthrough-scope.ts";
import { readWalkthroughFile } from "./queries.ts";

/** Shared by the live Studio scope and isolated album renderer. Paths are encoded by the scope itself. */
export async function loadWalkthroughScope(
  def: WalkthroughDef,
  signal?: AbortSignal,
): Promise<WalkthroughScopeSpec> {
  const helperSource = def.helper ? await readWalkthroughFile(def.id, def.helper.file, signal) : null;
  return {
    publicRoot: `/api/walkthroughs/${encodeURIComponent(def.id)}/files/`,
    sampleMaps: def.sampleMaps,
    helperSource,
    helperStubs: [
      ...new Set(
        (def.helper?.stubs ?? []).map((stub) => {
          const name = /^\s*([A-Za-z_$][\w$]*)/.exec(stub.call)?.[1];
          if (!name) throw new Error("The walkthrough helper has an invalid stub name.");
          return name;
        }),
      ),
    ],
  };
}
