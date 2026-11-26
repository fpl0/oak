// The app's one API client (interfaces §8: one `createClient()`), plus typed helpers that the query hooks and
// the tutor stream build on. Same origin: the Vite proxy in dev, the Oak server in production.
import {
  type CallOptions,
  type ConfirmEndpointName,
  createClient,
  type EndpointInput,
  type EndpointOutput,
  type JsonEndpointName,
  type OakClient,
} from "@oak/api";
import { tabId } from "./tab-session.ts";

let client: OakClient = createClient();

export function api(): OakClient {
  return client;
}

/** Tests swap the client (a fake fetch) through this. */
export function setApiClient(next: OakClient): void {
  client = next;
}

type LooseCall = (name: string, input?: unknown, opts?: CallOptions) => Promise<unknown>;
type LooseDestructive = (
  name: string,
  target: string,
  input?: unknown,
  opts?: CallOptions,
) => Promise<unknown>;

/**
 * `api().call` with a uniform signature (the client's own overloads make the input optional only for endpoints
 * that take none; generic code cannot see that).
 */
export function callApi<N extends JsonEndpointName>(
  name: N,
  input?: EndpointInput<N>,
  opts?: CallOptions,
): Promise<EndpointOutput<N>> {
  return (client.call as unknown as LooseCall)(name, withTab(name, input), opts) as Promise<
    EndpointOutput<N>
  >;
}

/**
 * Wave 6 (decision d21; docs/design/wave6.md §5.6): every tab has its own session. `session.start` carries this
 * tab's id and `session.day` asks for this tab's open session, whoever calls them, so no caller can forget it. A
 * caller that passes its own `tabId` / `tab` keeps it.
 */
export function withTab(name: string, input: unknown): unknown {
  if (name === "session.start") {
    const i = (input ?? {}) as { body?: Record<string, unknown> };
    return i.body && i.body.tabId === undefined ? { ...i, body: { ...i.body, tabId: tabId() } } : input;
  }
  if (name === "session.day") {
    const i = (input ?? {}) as { query?: Record<string, unknown> };
    return i.query?.tab === undefined ? { ...i, query: { ...i.query, tab: tabId() } } : input;
  }
  return input;
}

/** Destructive call: the native confirm dialog first (it names the action), then nonce plus call. */
export async function callDestructive<N extends ConfirmEndpointName>(
  name: N,
  target: string,
  question: string,
  input?: EndpointInput<N>,
): Promise<EndpointOutput<N> | null> {
  if (typeof window !== "undefined" && !window.confirm(question)) return null;
  return (client.destructive as unknown as LooseDestructive)(name, target, input) as Promise<
    EndpointOutput<N>
  >;
}

/** URL of a media or download endpoint (`<audio src>`, backup export). */
export function apiUrl<N extends JsonEndpointName>(name: N, input?: EndpointInput<N>): string {
  return (client.url as unknown as (n: string, i?: unknown) => string)(name, input);
}
