import type { WalkthroughDef } from "@oak/content-kit";
import { useEffect, useState } from "react";
import {
  enterWalkthroughScope,
  scopeFingerprint,
  type WalkthroughScopeSpec,
  walkthroughPrelude,
} from "../../../packages/strudel/src/walkthrough-scope.ts";
import { getOak } from "../lib/oak.ts";
import { WORDS } from "./compare.ts";
import { readWalkthroughFile } from "./queries.ts";

// Install before the scope snapshots globals; keep it stable after leaving for the dev-only restoration check.
if (import.meta.env?.DEV && typeof window !== "undefined")
  (window as Window & { __oakScope?: () => string }).__oakScope = scopeFingerprint;

const preludes = new WeakMap<WalkthroughDef, string>();
/** Pass explicitly to readPiece; outside this scope the worker keeps its ordinary, isolated realm. */
export const getWalkthroughPrelude = (def: WalkthroughDef): string | undefined => preludes.get(def);
type ScopeState = "loading" | "ready" | { error: string };

export function useWalkthroughScope(def: WalkthroughDef | null): ScopeState {
  const [state, setState] = useState<{ def: WalkthroughDef; value: ScopeState } | null>(null);
  useEffect(() => {
    if (!def) return;
    let alive = true;
    let leave: (() => void) | undefined;
    let stop: (() => void) | undefined;
    const abort = new AbortController();
    setState({ def, value: "loading" });
    void (async () => {
      const helperSource = def.helper
        ? await readWalkthroughFile(def.id, def.helper.file, abort.signal)
        : null;
      const oak = await getOak();
      if (!alive) return;
      stop = () => oak.stopAll();
      const spec: WalkthroughScopeSpec = {
        publicRoot: `/api/walkthroughs/${encodeURIComponent(def.id)}/files/`,
        // Task 8 encodes each complete map/sample path itself. Do not double-encode here.
        sampleMaps: def.sampleMaps,
        helperSource,
        helperStubs: def.helper?.stubs.map((stub) => stub.call) ?? [],
      };
      const exit = await enterWalkthroughScope(spec);
      if (!alive) {
        exit(); // Entry may have been queued behind another scope when we unmounted.
        return;
      }
      leave = exit;
      preludes.set(def, walkthroughPrelude(spec));
      setState({ def, value: "ready" });
    })().catch((error: unknown) => {
      if (alive)
        setState({
          def,
          value: {
            error:
              error instanceof Error && error.name === "WalkthroughFileError"
                ? error.message
                : WORDS.scopeError,
          },
        });
    });
    return () => {
      alive = false;
      abort.abort();
      stop?.();
      leave?.();
      preludes.delete(def);
    };
  }, [def]);
  if (state?.def !== def || !def) return "loading";
  return state.value === "ready" && !preludes.has(def) ? "loading" : state.value;
}
