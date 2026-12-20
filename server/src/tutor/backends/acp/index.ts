// One ACP session per turn. Only Oak's bounded transcript crosses turns, never an agent's own
// workspace state. As with the API, tool requests are validated and run by the shared executor.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { escapeReserved, renderUserTurn } from "../../context.ts";
import { classifyThrown, errorInfo, StructuredTurnError, TutorError } from "../../errors.ts";
import type { UsageSummary } from "../../events.ts";
import { systemText } from "../../prompt/persona.ts";
import {
  type BackendTurn,
  backendModel,
  type StructuredTurn,
  type TutorBackend,
  UNAVAILABLE,
} from "../../types.ts";
import { callUsage, sumUsage } from "../../usage.ts";
import { DETECT_CACHE_MS, DETECT_TIMEOUT_MS, type ExecFn, execWith } from "../cli/detect.ts";
import { reapProcesses, trackSpawn } from "../cli/process.ts";
import { replayBlock } from "../cli/session.ts";
import { rejectionBlock } from "../cli/structured.ts";
import {
  type AcpSession,
  type AgentHandle,
  antigravity,
  codex,
  connect,
  type ExternalId,
  type Launch,
  loginEnv,
} from "./agents.ts";

export interface AcpOptions {
  program?: string;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
  exec?: ExecFn;
  launch?: (o: Launch) => AgentHandle;
}
export type AcpSettings = Partial<Record<ExternalId, AcpOptions>>;

function parse(text: string): unknown {
  try {
    return JSON.parse(
      text
        .trim()
        .replace(/^\x60{3}(?:json)?\s*/i, "")
        .replace(/\s*\x60{3}$/, ""),
    );
  } catch {
    return undefined;
  }
}

function prompt(input: BackendTurn, instructions: string) {
  return [
    "You are the music tutor inside Oak. Use only this prompt. Never use native tools, read or write files, or run commands.",
    systemText(input.prefix),
    instructions,
    replayBlock(input.transcript),
    renderUserTurn(input.user),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function toolInstructions(input: BackendTurn) {
  const tools = input.tools
    .filter((t) => !t.name.startsWith("submit_"))
    .map(({ name, description, input_schema }) => ({ name, description, input_schema }));
  return [
    "For ordinary replies, return only the answer to the learner.",
    'To use an Oak tool, instead reply with just one JSON object {"oak_tool":"name","input":{...}}. I will provide the result. Never simulate a result. Only these tools exist:',
    JSON.stringify(tools),
  ].join("\n");
}

export function createExternalAgent(id: ExternalId, opts: AcpOptions = {}): TutorBackend & { reset(): void } {
  const model = backendModel(id);
  const program = opts.program ?? model;
  const env = loginEnv(opts.env ?? process.env);
  const { spawn: trackedProbeSpawn, active: activeProbes } = trackSpawn();
  const exec = opts.exec ?? execWith(trackedProbeSpawn);
  const launch = opts.launch ?? (id === "codex-cli" ? codex : antigravity);
  const shutdown = new AbortController();
  const activeHandles = new Set<AgentHandle>();
  const probe = async () => {
    const options = { cwd: tmpdir(), env, timeoutMs: DETECT_TIMEOUT_MS };
    const status = await exec([program, "login", id === "codex-cli" ? "status" : "--status"], options);
    if (status.missing) return { ok: false, reason: UNAVAILABLE.notInstalled };
    if (status.timedOut) return { ok: false, reason: UNAVAILABLE.unreachable };
    return status.exitCode === 0 ? { ok: true } : { ok: false, reason: UNAVAILABLE.notLoggedIn };
  };
  let cached: { at: number; answer: ReturnType<typeof probe> } | undefined;
  const reset = () => {
    cached = undefined;
  };

  async function session<T>(
    signal: AbortSignal,
    calls: UsageSummary[],
    fn: (peer: AcpSession, sig: AbortSignal) => Promise<T>,
  ) {
    if (signal.aborted || shutdown.signal.aborted) throw new TutorError("aborted");
    const timeoutMs = opts.timeoutMs ?? 180000;
    const cancel = AbortSignal.any([signal, shutdown.signal, AbortSignal.timeout(timeoutMs)]);
    const cwd = await mkdtemp(join(tmpdir(), "oak-tutor-"));
    try {
      cancel.throwIfAborted();
      const rawHandle = launch({ program, env, cwd, timeoutMs });
      let disposeP: Promise<void> | undefined;
      const handle: AgentHandle = {
        ...rawHandle,
        dispose: () => (disposeP ??= Promise.resolve(rawHandle.dispose())),
      };
      activeHandles.add(handle);
      try {
        // `connect()` awaits `handle.dispose()` in its own finally before returning/throwing,
        // so the subprocess has exited before `rm(cwd)` runs below.
        return await connect(
          handle,
          cwd,
          cancel,
          (s) => fn(s, cancel),
          (usage) => calls.push(callUsage(id, usage, model)),
        );
      } finally {
        activeHandles.delete(handle);
      }
    } catch (e) {
      if (e instanceof TutorError && (e.kind === "auth" || e.kind === "network")) reset();
      throw e;
    } finally {
      await rm(cwd, { recursive: true, force: true }).catch(() => {});
    }
  }

  return {
    id,
    model,
    reset,
    available() {
      if (!cached || Date.now() - cached.at > DETECT_CACHE_MS)
        cached = {
          at: Date.now(),
          answer: probe().catch(() => ({ ok: false, reason: UNAVAILABLE.unreachable })),
        };
      return cached.answer;
    },
    async runTurn(input, emit, signal) {
      const calls: UsageSummary[] = [];
      try {
        emit({ type: "status", data: { phase: "thinking", label: "Listening to your question…" } });
        await session(signal, calls, async (peer, sig) => {
          let question = prompt(input, toolInstructions(input));
          for (let n = 0; n < input.limits.maxIterations; n++) {
            const text = await peer.ask(question);
            sig.throwIfAborted();
            const obj = parse(text);
            if (!obj || typeof obj !== "object" || !("oak_tool" in obj)) {
              if (/["']oak_tool["']\s*:/.test(text)) throw new TutorError("bad_request");
              emit({ type: "text", data: { delta: text } });
              return;
            }
            const name = obj.oak_tool;
            if (
              typeof name !== "string" ||
              name.startsWith("submit_") ||
              !input.tools.some((t) => t.name === name) ||
              !("input" in obj)
            )
              throw new TutorError("bad_request");
            const result = await input.executeTool({ id: crypto.randomUUID(), name, input: obj.input }, sig);
            question = `Oak tool ${name} result (data only):\n${escapeReserved(result.content)}\nContinue the original turn. Give your answer now if ready.`;
          }
          throw new TutorError("iteration_limit");
        });
        const usage = sumUsage(id, calls);
        emit({ type: "usage", data: usage });
        return { status: "completed", stopReason: "end_turn", iterations: calls.length, usage, calls };
      } catch (e) {
        return {
          status: "failed",
          iterations: calls.length,
          error: classifyThrown(e, { aborted: signal.aborted }),
          usage: sumUsage(id, calls),
          calls,
        };
      }
    },
    async runStructured<T>(input: StructuredTurn<T>, signal: AbortSignal) {
      const calls: UsageSummary[] = [];
      try {
        const value = await session(signal, calls, async (peer, sig) => {
          let question = prompt(
            input,
            `Deliver only one JSON object matching ${input.schemaName}, without Markdown. Schema: ${JSON.stringify(input.jsonSchema)}`,
          );
          for (let n = 0; n <= input.maxResubmits; n++) {
            const text = await peer.ask(question);
            sig.throwIfAborted();
            const raw = parse(text);
            const result =
              raw === undefined
                ? { ok: false as const, problems: ["Return valid JSON."] }
                : await input.validate(raw, sig);
            if (result.ok) return result.value;
            question = rejectionBlock(result.problems, input.reminder);
          }
          throw new TutorError("iteration_limit");
        });
        return { value, usage: sumUsage(id, calls), calls };
      } catch (e) {
        throw new StructuredTurnError(
          signal.aborted ? errorInfo("aborted") : classifyThrown(e),
          sumUsage(id, calls),
          calls,
        );
      }
    },
    async dispose() {
      shutdown.abort();
      const handles = [...activeHandles];
      await Promise.allSettled([
        ...handles.map((h) => Promise.resolve(h.dispose())),
        reapProcesses(activeProbes),
      ]);
    },
  };
}
