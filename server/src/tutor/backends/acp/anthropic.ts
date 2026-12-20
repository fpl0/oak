// Oak's two Anthropic agents run inside the server. Each connection owns one prompt and just
// its tools. Conversation continuity stays with the provider across those short-lived sessions.
import {
  type AgentContext,
  agent,
  client,
  methods,
  PROTOCOL_VERSION,
  RequestError,
  type StopReason,
} from "@agentclientprotocol/sdk";
import type {
  BackendTurn,
  Emit,
  ExecuteTool,
  StructuredTurn,
  ToolCall,
  ToolResult,
  TurnOutcome,
  TutorBackend,
  WarmInput,
} from "../../backend.ts";
import { classifyThrown, StructuredTurnError, TutorError, type TutorErrorInfo } from "../../errors.ts";
import type { TutorEvent, UsageSummary } from "../../events.ts";
import { emptyUsage } from "../../usage.ts";

const META = "oak.local/tutor";
const EVENT = "_oak/event";
const TOOL = "_oak/tool";
const FAILURE = -32010;

function update(peer: AgentContext, sessionId: string, event: TutorEvent) {
  if (event.type !== "text" && event.type !== "thinking") return peer.notify(EVENT, event);
  return peer.notify(methods.client.session.update, {
    sessionId,
    update: {
      sessionUpdate: event.type === "text" ? "agent_message_chunk" : "agent_thought_chunk",
      content: { type: "text", text: event.data.delta },
    },
  });
}

function stopReason(outcome: TurnOutcome): StopReason {
  if (outcome.status === "completed") return outcome.stopReason === "max_tokens" ? "max_tokens" : "end_turn";
  switch (outcome.error.kind) {
    case "aborted":
      return "cancelled";
    case "refusal":
      return "refusal";
    case "iteration_limit":
      return "max_turn_requests";
    case "max_tokens":
      return "max_tokens";
    default:
      return "end_turn";
  }
}

interface Failure {
  error: TutorErrorInfo;
  spent?: { usage: UsageSummary; calls: UsageSummary[] };
}

interface Prompt<I, R> {
  operation: "turn" | "structured" | "warm";
  text: string;
  fields: I;
  emit?: Emit;
  executeTool?: ExecuteTool;
  run(fields: I, text: string, signal: AbortSignal, emit: Emit, execute: ExecuteTool): Promise<R>;
  stop?: (value: R) => StopReason;
}

// Only these two private, in-memory peers handle Oak's typed extensions. No externally spawned
// agent or model can supply the metadata, call the tool RPC or choose the validator.
async function exchange<I, R>(
  provider: TutorBackend,
  request: Prompt<I, R>,
  signal?: AbortSignal,
): Promise<R> {
  if (signal?.aborted) throw new TutorError("aborted");
  const sessionId = crypto.randomUUID();
  const cancel = new AbortController();
  const app = agent({ name: provider.id })
    .onRequest(methods.agent.initialize, () => ({ protocolVersion: PROTOCOL_VERSION, agentCapabilities: {} }))
    .onRequest(methods.agent.session.new, () => ({ sessionId }))
    .onNotification(methods.agent.session.cancel, ({ params }) => {
      if (params.sessionId === sessionId) cancel.abort();
    })
    .onRequest(methods.agent.session.prompt, async ({ params, client: peer, signal: connection }) => {
      const block = params.prompt[0];
      const meta = params._meta?.[META] as { operation: string; fields: I } | undefined;
      if (params.sessionId !== sessionId || block?.type !== "text" || meta?.operation !== request.operation)
        throw RequestError.invalidParams();
      const active = AbortSignal.any([cancel.signal, connection]);
      // SDK writes are ordered. A tool RPC reaches the executor after preceding updates (in
      // particular tool_start), before the provider can use the tool's answer.
      const execute: ExecuteTool = (call, cancellationSignal) =>
        peer.request<ToolResult>(TOOL, call, { cancellationSignal });
      let lastWrite = Promise.resolve();
      try {
        const value = await request.run(
          meta.fields,
          block.text,
          active,
          (event) => {
            lastWrite = update(peer, sessionId, event).catch(() => cancel.abort());
          },
          execute,
        );
        await lastWrite;
        return { stopReason: request.stop?.(value) ?? "end_turn", _meta: { [META]: { value } } };
      } catch (e) {
        const error = classifyThrown(e, { aborted: active.aborted });
        const failure: Failure = { error };
        if (e instanceof StructuredTurnError) failure.spent = { usage: e.usage, calls: e.calls };
        throw new RequestError(FAILURE, error.message, failure);
      }
    });

  const oak = client({ name: "Oak" })
    .onNotification(methods.client.session.update, ({ params }) => {
      const u = params.update;
      if (
        params.sessionId !== sessionId ||
        (u.sessionUpdate !== "agent_message_chunk" && u.sessionUpdate !== "agent_thought_chunk") ||
        u.content.type !== "text"
      )
        return;
      request.emit?.({
        type: u.sessionUpdate === "agent_message_chunk" ? "text" : "thinking",
        data: { delta: u.content.text },
      });
    })
    .onNotification(
      EVENT,
      (raw) => raw as TutorEvent,
      ({ params }) => request.emit?.(params),
    )
    .onRequest(
      TOOL,
      (raw) => raw as ToolCall,
      ({ params, signal: rpc }) => {
        if (!request.executeTool) throw RequestError.methodNotFound(TOOL);
        return request.executeTool(params, AbortSignal.any([rpc, cancel.signal]));
      },
    );
  try {
    return await oak.connectWith(app, async (peer) => {
      await peer.request(methods.agent.initialize, {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {},
      });
      const opened = await peer.request(methods.agent.session.new, { cwd: "/", mcpServers: [] });
      if (signal?.aborted) throw new TutorError("aborted");
      const stop = () => {
        void peer
          .notify(methods.agent.session.cancel, { sessionId: opened.sessionId })
          .catch(() => cancel.abort());
      };
      signal?.addEventListener("abort", stop, { once: true });
      try {
        const response = await peer.request(methods.agent.session.prompt, {
          sessionId: opened.sessionId,
          prompt: [{ type: "text", text: request.text }],
          _meta: { [META]: { operation: request.operation, fields: request.fields } },
        });
        const result = response._meta?.[META] as { value: R } | undefined;
        if (!result) throw new TutorError("internal");
        return result.value;
      } finally {
        signal?.removeEventListener("abort", stop);
      }
    });
  } catch (e) {
    if (e instanceof RequestError && e.code === FAILURE) {
      const { error, spent } = e.data as Failure;
      if (spent) throw new StructuredTurnError(error, spent.usage, spent.calls);
      throw new TutorError(error.kind, error);
    }
    const error = classifyThrown(e, { aborted: signal?.aborted === true });
    throw new TutorError(error.kind, error);
  }
}

export function viaAcp<T extends TutorBackend>(provider: T): T {
  // Keep the CLI's detector, the API's live key lookup and the provider's optional warm support.
  return Object.assign(Object.create(provider) as T, {
    available: () => provider.available(),
    async runTurn(input: BackendTurn, emit: Emit, signal: AbortSignal): Promise<TurnOutcome> {
      const {
        executeTool,
        continuity,
        user: { text, ...user },
        ...rest
      } = input;
      try {
        return await exchange(
          provider,
          {
            operation: "turn",
            text,
            fields: { ...rest, user },
            emit,
            executeTool,
            stop: stopReason,
            run: (fields, text, active, send, executeTool) =>
              provider.runTurn(
                {
                  ...fields,
                  user: { ...fields.user, text },
                  executeTool,
                  continuity,
                },
                send,
                active,
              ),
          },
          signal,
        );
      } catch (e) {
        return {
          status: "failed",
          error: classifyThrown(e, { aborted: signal.aborted }),
          iterations: 0,
          usage: emptyUsage(provider.id),
          calls: [],
        };
      }
    },
    runStructured<V>(input: StructuredTurn<V>, signal: AbortSignal) {
      const {
        executeTool,
        continuity,
        validate,
        accepted,
        user: { text, ...user },
        ...rest
      } = input;
      return exchange(
        provider,
        {
          operation: "structured",
          text,
          fields: { ...rest, user },
          executeTool,
          run: (fields, text, active, _send, executeTool) =>
            provider.runStructured(
              {
                ...fields,
                user: { ...fields.user, text },
                executeTool,
                continuity,
                validate,
                accepted,
              },
              active,
            ),
        },
        signal,
      );
    },
    ...(provider.warm && {
      warm: (input: WarmInput, signal?: AbortSignal) =>
        exchange(
          provider,
          {
            operation: "warm",
            text: "warmup",
            fields: input,
            run: async (fields, _text, active) => provider.warm?.(fields, active),
          },
          signal,
        ),
    }),
  });
}
