// The same ACP v1 client speaks to agy over stdio and to Oak's Codex adapter in-process.
// No workspace, file, terminal, permission or elicitation capabilities are granted to tutors.
import * as acp from "@agentclientprotocol/sdk";
import { redactSecrets, TutorError, type TutorErrorKind } from "../../errors.ts";
import type { WireUsage } from "../../usage.ts";
import { reapProcesses, runClaude, trackSpawn } from "../cli/process.ts";

export type ExternalId = "codex-cli" | "agy-cli";
export interface Launch {
  program: string;
  env: Record<string, string>;
  cwd: string;
  timeoutMs: number;
}

const STDERR_TAIL = 16_384;
const STDERR_FLUSH_MS = 200;
const KILL_GRACE_MS = 1_500;
const EXIT_WAIT_MS = 2_000;

function waitBounded(promise: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    void promise.finally(() => {
      clearTimeout(t);
      resolve();
    });
  });
}

export function failure(text: string, stderr = ""): TutorErrorKind {
  // Inspect captured stderr first for auth/rate-limit/quota clues before generic transport errors.
  const combined = stderr ? `${stderr}\n${text}` : text;
  if (/quota|rate.?limit|too many requests|usage limit|429/i.test(combined)) return "rate_limit";
  if (/not logged|unauthori|sign in|login|authenticat|401|403/i.test(combined)) return "auth";
  // A local stdio subprocess closing unexpectedly throws "ACP connection closed", which is not a network error.
  const networkText = combined.replace(/\bacp connection closed\b/gi, "");
  if (
    /network|ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|timed? ?out|fetch failed|connection (?:refused|reset|timed? ?out|failed)/i.test(
      networkText,
    )
  )
    return "network";
  return "internal";
}

// Keep the installed CLI's login, without inheriting keys, agent sessions or Oak's server settings.
export function loginEnv(base: Record<string, string | undefined>) {
  const env: Record<string, string> = {};
  for (const k of [
    "PATH",
    "HOME",
    "USER",
    "LOGNAME",
    "LANG",
    "LC_ALL",
    "TMPDIR",
    "CODEX_HOME",
    "XDG_CONFIG_HOME",
    "XDG_DATA_HOME",
    "SSL_CERT_FILE",
    "SSL_CERT_DIR",
    "SYSTEMROOT",
  ]) {
    const v = base[k];
    if (v !== undefined) env[k] = v;
  }
  return env;
}

export interface AgentHandle {
  target: acp.AgentApp | acp.Stream;
  dispose(): void | Promise<void>;
  /** Bounded, redacted stderr tail from a subprocess peer, for error classification. */
  stderr?(): Promise<string> | string;
}

export function antigravity({ program, cwd, env }: Launch): AgentHandle {
  const proc = Bun.spawn(
    [program, "acp", "--stdio", "--sandbox", "--include-default-customizations=false", "--disable-telemetry"],
    {
      cwd,
      env,
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  let stderrTail = "";
  const stderrDone = (async () => {
    const dec = new TextDecoder();
    try {
      for await (const chunk of proc.stderr) {
        stderrTail = redactSecrets((stderrTail + dec.decode(chunk, { stream: true })).slice(-STDERR_TAIL));
      }
      stderrTail = redactSecrets((stderrTail + dec.decode()).slice(-STDERR_TAIL));
    } catch {
      // Pipe broken when subprocess exits or is killed.
    }
    return stderrTail;
  })();
  const sink = new WritableStream<Uint8Array>({
    async write(bytes) {
      await proc.stdin.write(bytes);
      await proc.stdin.flush();
    },
    async close() {
      await proc.stdin.end();
    },
  });
  let disposing: Promise<void> | undefined;
  return {
    target: acp.ndJsonStream(sink, proc.stdout, { maxMessageBytes: 4 * 1024 * 1024 }),
    async stderr() {
      await waitBounded(stderrDone, STDERR_FLUSH_MS);
      return stderrTail;
    },
    dispose() {
      disposing ??= (async () => {
        let kill: ReturnType<typeof setTimeout> | undefined;
        if (proc.exitCode === null) {
          try {
            proc.kill();
          } catch {
            // Already gone.
          }
          kill = setTimeout(() => {
            if (proc.exitCode === null) {
              try {
                proc.kill(9);
              } catch {
                // Already gone.
              }
            }
          }, KILL_GRACE_MS);
        }
        try {
          await waitBounded(proc.exited, EXIT_WAIT_MS);
        } finally {
          clearTimeout(kill);
        }
      })();
      return disposing;
    },
  };
}

const { agent, client } = acp.methods;
const MAX_REPLY_CHARS = 262_144;

// Codex provides 'exec' rather than a built-in ACP command. A session is scoped to one Oak turn;
// follow-up prompts carry previously redacted tool results. The login remains in the CLI.
export function codex({ program, cwd, env, timeoutMs }: Launch): AgentHandle {
  const controller = new AbortController();
  const { spawn, active } = trackSpawn();
  const sessionId = crypto.randomUUID();
  const history: string[] = [];
  const target = acp
    .agent({ name: "Oak Codex" })
    .onRequest(agent.initialize, () => ({ protocolVersion: acp.PROTOCOL_VERSION, agentCapabilities: {} }))
    .onRequest(agent.session.new, () => ({ sessionId }))
    .onNotification(agent.session.cancel, ({ params }) => {
      if (params.sessionId === sessionId) controller.abort();
    })
    .onRequest(agent.session.prompt, async ({ params, client: peer, signal }) => {
      if (params.sessionId !== sessionId) throw acp.RequestError.invalidParams();
      history.push(params.prompt.map((b) => (b.type === "text" ? b.text : "")).join("\n"));
      let text = "";
      let usage: WireUsage | undefined;
      let failed = "";
      let finished = false;
      const result = await runClaude({
        argv: [
          program,
          "exec",
          "--json",
          "--ephemeral",
          "--ignore-user-config",
          "--skip-git-repo-check",
          "--sandbox",
          "read-only",
          "--disable",
          "shell_tool",
          "--disable",
          "apps",
          "--disable",
          "multi_agent",
          "-c",
          'web_search="disabled"',
          "-c",
          "project_doc_max_bytes=0",
          "-",
        ],
        cwd,
        env,
        spawn,
        timeoutMs,
        killGraceMs: KILL_GRACE_MS,
        signal: AbortSignal.any([controller.signal, signal]),
        stdin: history.join("\n\n"),
        onLine(line, stop) {
          if (line.type === "item.completed" || line.type === "item.started") {
            const item = line.item as { type?: string; text?: string } | undefined;
            if (
              item?.type === "agent_message" &&
              line.type === "item.completed" &&
              typeof item.text === "string"
            ) {
              text = item.text;
              if (text.length > MAX_REPLY_CHARS) stop("too long");
            }
            if (
              item?.type &&
              [
                "command_execution",
                "file_change",
                "web_search",
                "mcp_tool_call",
                "collab_tool_call",
              ].includes(item.type)
            )
              stop("unexpected tool");
          }
          if (line.type === "turn.failed" || line.type === "error") failed = JSON.stringify(line);
          if (line.type === "turn.completed") {
            finished = true;
            const u = line.usage as
              | { input_tokens?: number; output_tokens?: number; cached_input_tokens?: number }
              | undefined;
            if (u)
              usage = {
                input_tokens: Math.max(0, (u.input_tokens ?? 0) - (u.cached_input_tokens ?? 0)),
                output_tokens: u.output_tokens ?? 0,
                cache_read_input_tokens: u.cached_input_tokens ?? 0,
              };
          }
        },
      });
      if (result.aborted) return { stopReason: "cancelled" };
      if (result.stopped === "too long" || result.stopped === "oversized line")
        return { stopReason: "max_tokens" };
      if (result.timedOut || result.exitCode !== 0 || result.stopped || !finished || !text.trim()) {
        return {
          stopReason: "refusal",
          _meta: { oakError: result.timedOut ? "network" : failure(`${failed} ${result.stderr}`) },
        };
      }
      history.push(`Previous tutor reply:\n${text}`);
      await peer.notify(client.session.update, {
        sessionId,
        update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } },
      });
      return { stopReason: "end_turn", _meta: { usage } };
    });
  return {
    target,
    async dispose() {
      controller.abort();
      await reapProcesses(active);
    },
  };
}

export interface AcpSession {
  ask(text: string): Promise<string>;
}

export async function connect<T>(
  handle: AgentHandle,
  cwd: string,
  signal: AbortSignal,
  run: (s: AcpSession) => Promise<T>,
  record: (usage: WireUsage) => void,
): Promise<T> {
  let sessionId: string | null = null;
  let answer = "";
  const overflow = new AbortController();
  const active = AbortSignal.any([signal, overflow.signal]);
  const app = acp
    .client({ name: "Oak" })
    .onRequest(client.session.requestPermission, () => ({ outcome: { outcome: "cancelled" } }))
    .onNotification(client.session.update, ({ params }) => {
      const u = params.update;
      if (
        params.sessionId !== sessionId ||
        active.aborted ||
        u.sessionUpdate !== "agent_message_chunk" ||
        u.content.type !== "text"
      )
        return;
      if (answer.length + u.content.text.length > MAX_REPLY_CHARS) return overflow.abort();
      answer += u.content.text;
    });
  try {
    return await app.connectWith(handle.target, async (peer) => {
      const options = { cancellationSignal: active, stopWaitingOnCancel: true };
      const init = await peer.request(
        agent.initialize,
        {
          protocolVersion: acp.PROTOCOL_VERSION,
          clientCapabilities: {},
          clientInfo: { name: "Oak", version: "1" },
        },
        options,
      );
      if (init.protocolVersion !== acp.PROTOCOL_VERSION) throw new TutorError("bad_request");
      const session = await peer.request(agent.session.new, { cwd, mcpServers: [] }, options);
      sessionId = session.sessionId;
      const cancel = () => {
        void peer.notify(agent.session.cancel, { sessionId: session.sessionId }).catch(() => {});
      };
      active.addEventListener("abort", cancel, { once: true });
      try {
        return await run({
          ask: async (text) => {
            active.throwIfAborted();
            answer = "";
            const result = await peer.request(
              agent.session.prompt,
              { sessionId: session.sessionId, prompt: [{ type: "text", text }] },
              options,
            );
            active.throwIfAborted();
            // Count model work even when its output was cut off. A transport or login failure
            // with no model output is not evidence of a call. Never trust a subprocess's _meta.
            const meta = "onRequest" in handle.target ? result._meta : null;
            const usage = meta?.usage as WireUsage | undefined;
            if (usage || answer || result.stopReason === "max_tokens") record(usage ?? {});
            if (result.stopReason === "max_tokens") throw new TutorError("max_tokens");
            if (result.stopReason === "cancelled") throw new TutorError("aborted");
            if (result.stopReason === "max_turn_requests") throw new TutorError("iteration_limit");
            if (result.stopReason !== "end_turn" || !answer.trim()) {
              const why = meta?.oakError;
              throw new TutorError(
                why === "auth" || why === "network" || why === "rate_limit" || why === "internal"
                  ? why
                  : "refusal",
              );
            }
            return answer.trim();
          },
        });
      } finally {
        active.removeEventListener("abort", cancel);
      }
    });
  } catch (e) {
    if (overflow.signal.aborted) {
      record({});
      throw new TutorError("max_tokens");
    }
    if (signal.aborted) throw new TutorError(signal.reason?.name === "TimeoutError" ? "network" : "aborted");
    if (e instanceof TutorError) throw e;
    if (e instanceof acp.RequestError && e.code === -32000) throw new TutorError("auth");
    const stderr = handle.stderr ? await handle.stderr() : "";
    throw new TutorError(failure(String(e), stderr));
  } finally {
    await handle.dispose();
  }
}
