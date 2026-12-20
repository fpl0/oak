import { expect, test } from "bun:test";
import { rateLimited, silentGap } from "../api/cassettes/failure-scenarios.ts";
import {
  lessonRequest,
  reviewOn,
  rig,
  runOn,
  storedRecords,
  textOf,
  typesOf,
} from "../api/cassettes/harness.ts";
import { toolTurn } from "../api/cassettes/scenarios.ts";
import { viaAcp } from "./anthropic.ts";

test("ACP delivers a live text delta and Stop cancels the stalled provider", async () => {
  const r = rig(silentGap(30_000));
  r.backend = viaAcp(r.backend);
  const ac = new AbortController();
  const { events, result } = await runOn(r, lessonRequest(), {
    signal: ac.signal,
    onEvent(event) {
      if (event.type === "text") ac.abort();
    },
  });
  expect(textOf(events)).toBe("before-gap");
  expect(result.error?.kind).toBe("aborted");
  expect(r.wire[0]?.aborted).toBe(true);
  expect(storedRecords(r).every((record) => record.excluded)).toBe(true);
});

test("ACP delivers tool_start before execution and Stop prevents the next paid call", async () => {
  const r = rig(toolTurn());
  r.backend = viaAcp(r.backend);
  const ac = new AbortController();
  const { events, result } = await runOn(r, lessonRequest(), {
    signal: ac.signal,
    onEvent(event) {
      if (event.type === "tool_result") ac.abort();
    },
  });
  expect(typesOf(events).filter((t) => t.startsWith("tool_"))).toEqual(["tool_start", "tool_result"]);
  expect(result.error?.kind).toBe("aborted");
  expect(r.wire).toHaveLength(1);
  expect(r.ports.usage.rows).toHaveLength(1);
});

test("structured ACP errors retain the retry delay for the caller", async () => {
  const r = rig(rateLimited());
  r.backend = viaAcp(r.backend);
  const { result } = await reviewOn(r);
  expect(result.error).toMatchObject({ kind: "rate_limit", retryAfterSec: 17 });
});
