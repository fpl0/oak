// The browser host's code path (module Worker, postMessage protocol, kill on timeout) run under Bun,
// whose Worker implements the same web API. The in-browser run is covered by the app's e2e suite.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import type { GraderInit, GraderRequest } from "../types.ts";
import { createBrowserGraderHost } from "./browser.dom.ts";

setDefaultTimeout(30_000);

// Model browser error events, which may leave the worker thread running.
// The tests choose when a cold worker reports ready, without timing the machine.
class TestWorker extends EventTarget {
  stopped = 0;
  requests = 0;
  start() {
    this.dispatchEvent(new MessageEvent("message", { data: { kind: "ready" } }));
  }
  postMessage(msg: GraderInit | GraderRequest) {
    if (msg.kind === "init") return;
    this.requests++;
    this.dispatchEvent(
      new MessageEvent("message", {
        data: { id: msg.id, kind: msg.kind, ok: true, result: { ok: true } },
      }),
    );
  }
  terminate() {
    this.stopped++;
  }
}

function coldHost(spare = false) {
  const first = new TestWorker();
  const workers: TestWorker[] = [];
  const host = createBrowserGraderHost({
    toolbox: [],
    spare,
    spawn: () => {
      const worker = workers.length ? new TestWorker() : first;
      workers.push(worker);
      if (worker !== first) queueMicrotask(() => worker.start());
      return worker as unknown as Worker;
    },
  });
  return { host, first, workers };
}

describe("createBrowserGraderHost", () => {
  for (const event of ["error", "messageerror"] as const) {
    test(`an idle worker reporting ${event} is terminated on replacement, including the spare`, async () => {
      const { host, first, workers } = coldHost(true);
      first.start();
      await host.ready();
      expect(workers).toHaveLength(2);
      for (const w of [...workers])
        w.dispatchEvent(event === "error" ? new ErrorEvent("error") : new MessageEvent("messageerror"));
      await host.ready();
      const stopped = workers.map((w) => w.stopped);
      await host.dispose();
      expect(stopped).toEqual([1, 1, 0, 0]);
      expect(workers.map((w) => w.stopped)).toEqual([1, 1, 1, 1]);
    });
  }

  test("ready cannot resurrect a disposed grader", async () => {
    const { host, first, workers } = coldHost();
    first.start();
    await host.ready();
    await host.dispose();
    await expect(host.ready()).rejects.toThrow("disposed");
    expect(workers).toHaveLength(1);
  });

  test("a failed boot is terminated once even when both the error event and waiting request retire it", async () => {
    const { host, first } = coldHost();
    const opts = { mode: "lesson" as const, bars: 1, lint: null };
    const pending = host.analyze('note("a3")', opts);
    await Promise.resolve();
    first.dispatchEvent(new ErrorEvent("error", { message: "startup failed" }));
    const failed = await pending;
    const next = await host.analyze('note("b3")', opts);
    await host.dispose();
    expect(failed).toMatchObject({ ok: false, error: { kind: "internal", duringStartup: true } });
    expect(first.stopped).toBe(1);
    expect(next.ok).toBe(true);
  });

  test("disposing during startup settles pending ready calls", async () => {
    const { host, first } = coldHost();
    const ready = host.ready().then(
      () => "started",
      () => "stopped",
    );
    await host.dispose();
    expect(first.stopped).toBe(1);
    expect(await Promise.race([ready, Promise.resolve("pending")])).toBe("stopped");
  });

  test("analysis cancelled during worker startup never runs in the background", async () => {
    const { host, first } = coldHost();
    const ctrl = new AbortController();
    const opts = { mode: "lesson" as const, bars: 1, lint: null };
    const draft = host.analyze('note("a3")', opts, ctrl.signal);
    await Promise.resolve();
    ctrl.abort();
    first.start();
    const stale = await draft;
    const current = await host.analyze('note("b3")', opts);
    await host.dispose();
    expect(stale).toMatchObject({ ok: false, error: { message: "aborted" } });
    expect(current.ok).toBe(true);
    expect(first.requests).toBe(1);
  });

  test("module Worker backend: ready, analyze, kill at the deadline, respawn", async () => {
    const host = createBrowserGraderHost({ toolbox: [], timeoutMs: 400, spare: false });
    try {
      expect(host.backend).toBe("web-worker");
      expect((await host.ready()).scopeSize).toBeGreaterThan(900);
      const r = await host.analyze('note("c4 e4")', { mode: "lesson", bars: 1, lint: null });
      expect(r.ok && r.events.map((e) => e.midi)).toEqual([60, 64]);
      expect(
        await host.analyze("while (true) {}\ns('bd')", { mode: "lesson", bars: 1, lint: null }),
      ).toMatchObject({
        ok: false,
        error: { kind: "timeout" },
      });
      expect((await host.analyze('s("bd")', { mode: "lesson", bars: 1, lint: null })).ok).toBe(true);
      expect(host.stats).toMatchObject({ backend: "web-worker", kills: 1, spawns: 2 });
    } finally {
      await host.dispose();
    }
  });

  test("analyze with a unit song scales lesson timeout to at least 5 s", async () => {
    const worker = new (class extends TestWorker {
      override postMessage(msg: GraderInit | GraderRequest) {
        if (msg.kind === "init") return;
        this.requests++;
        setTimeout(() => {
          this.dispatchEvent(
            new MessageEvent("message", {
              data: { id: msg.id, kind: msg.kind, ok: true, result: { ok: true } },
            }),
          );
        }, 1700);
      }
    })();
    const host = createBrowserGraderHost({
      toolbox: [],
      spare: false,
      spawn: () => worker as unknown as Worker,
    });
    worker.start();
    try {
      const r = await host.analyze('s("bd")', {
        mode: "lesson",
        bars: 60,
        lint: null,
        song: { sections: [], parts: [] } as never,
      });
      expect(r.ok).toBe(true);
      expect(host.stats.kills).toBe(0);
    } finally {
      await host.dispose();
    }
  });

  test("aborting during cold start resolves immediately without waiting for ready or killing the worker", async () => {
    const { host, first } = coldHost();
    const ctrl = new AbortController();
    const pending = host.analyze('note("a3")', { mode: "lesson", bars: 1, lint: null }, ctrl.signal);
    await Promise.resolve();
    ctrl.abort();
    const res = await pending;
    expect(res).toMatchObject({ ok: false, error: { kind: "internal", message: "aborted" } });
    expect(first.stopped).toBe(0);
    expect(host.stats.kills).toBe(0);
    first.start();
    expect((await host.analyze('note("b3")', { mode: "lesson", bars: 1, lint: null })).ok).toBe(true);
    await host.dispose();
  });
});
