// The service worker (app/public/sw.js) loaded in a fake worker scope: which requests it answers. W7 gate: a
// navigation to /dev/* never falls back to the cached index (contracts §11.1 rule 7: the dev screens exist only
// with OAK_DEV), in any spelling; the app's own routes still do.
import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

type Listener = (event: unknown) => void;
const origin = "http://127.0.0.1:9871";
const urlOf = (request: string | Request) =>
  new URL(typeof request === "string" ? request : request.url, origin);

function loadWorker() {
  const listeners = new Map<string, Listener>();
  const cached = new Map<string, string>();
  const server = { online: false, edition: "new", type: "text/html", status: 200, storageFull: false };
  const cache = {
    async match(request: string | Request, options?: { ignoreSearch?: boolean }) {
      const url = urlOf(request);
      for (const [key, html] of cached) {
        if (
          key === url.pathname + url.search ||
          (options?.ignoreSearch && urlOf(key).pathname === url.pathname)
        )
          return new Response(html);
      }
      return undefined;
    },
    async put(request: string | Request, response: Response) {
      if (server.storageFull) throw new Error("storage full");
      const url = urlOf(request);
      cached.set(url.pathname + url.search, await response.text());
    },
  };
  const self = {
    location: { href: `${origin}/sw.js?pack=v1`, origin },
    addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() },
  };
  const source = readFileSync(join(import.meta.dir, "../../public/sw.js"), "utf8");
  runInNewContext(source, {
    self,
    URL,
    caches: { open: async () => cache },
    fetch: async (request: Request | string) => {
      if (!server.online) throw new Error("offline");
      const frame = urlOf(request).pathname === "/offline-render.html";
      const response = new Response(`${frame ? "frame" : "app"}-${server.edition}`, {
        status: server.status,
        headers: { "content-type": server.type },
      });
      return Object.defineProperty(response, "type", { value: "basic" });
    },
    console,
  });
  const fetchListener = listeners.get("fetch");
  if (!fetchListener) throw new Error("no fetch listener");
  const pending: Promise<unknown>[] = [];
  const request = (path: string, mode = "navigate", method = "GET") => {
    let response: Promise<Response> | undefined;
    fetchListener({
      request: { method, url: new URL(path, origin).href, mode },
      respondWith: (p: Promise<Response>) => {
        response = p;
        p.catch(() => undefined);
      },
      waitUntil: (p: Promise<unknown>) => pending.push(p),
    });
    return response;
  };
  const warm = (urls: string[]) =>
    new Promise((resolve) => {
      listeners.get("message")?.({
        data: { type: "warm-shell", urls },
        ports: [{ postMessage: resolve }],
        waitUntil: (p: Promise<unknown>) => pending.push(p),
      });
    });
  return { cached, server, request, warm, pending };
}

describe("service worker routing", () => {
  const { request } = loadWorker();
  const answers = (path: string, mode?: string) => request(path, mode) !== undefined;

  test("dev screens go to the network in every spelling (the production server answers 404)", () => {
    for (const p of ["/dev", "/dev/qa", "/DEV/qa", "/%64ev/listen", "/Dev/workbench?x=1"]) {
      expect(answers(p)).toBe(false);
    }
  });

  test("the API is never intercepted; app routes and the shell are", () => {
    expect(answers("/api")).toBe(false);
    expect(answers("/api/health", "cors")).toBe(false);
    expect(request("/settings", "cors", "POST")).toBeUndefined();
    expect(answers("https://elsewhere.test/index.html")).toBe(false);
    expect(answers("/sounds/v1/tone.wav", "cors")).toBe(true);
    expect(answers("/sounds/v2/tone.wav", "cors")).toBe(false);
    expect(answers("/sounds/manifest.json", "cors")).toBe(true);
    expect(answers("/today")).toBe(true);
    expect(answers("/developer-notes")).toBe(true);
    expect(answers("/assets/index.js", "no-cors")).toBe(true);
  });
});

describe("service worker document freshness", () => {
  test("the first online deep link uses the installed build and updates the index for offline routes", async () => {
    const { request, cached, server } = loadWorker();
    cached.set("/", "app-old");
    cached.set("/settings?tab=old", "app-old");
    cached.set("/today", "app-old");
    server.online = true;
    expect(await (await request("/settings?tab=new"))?.text()).toBe("app-new");
    server.online = false;
    for (const path of ["/", "/settings?tab=new", "/today", "/unseen"]) {
      expect(await (await request(path))?.text()).toBe("app-new");
    }
  });

  test("an old cached route still opens offline if the index was never warmed", async () => {
    const { request, cached } = loadWorker();
    cached.set("/settings?tab=old", "app-old");
    expect(await (await request("/settings?tab=now"))?.text()).toBe("app-old");
  });

  test("the export frame refreshes independently and never falls back to the index", async () => {
    const { request, cached, server } = loadWorker();
    cached.set("/", "app-old");
    await expect(request("/offline-render.html")).rejects.toThrow("offline");
    cached.set("/offline-render.html", "frame-old");
    server.online = true;
    expect(await (await request("/offline-render.html?export=1"))?.text()).toBe("frame-new");
    server.online = false;
    expect(await (await request("/offline-render.html?export=2"))?.text()).toBe("frame-new");
    expect(await (await request("/"))?.text()).toBe("app-old");
  });

  test("a full cache cannot replace a successful online navigation with an old page", async () => {
    const { request, cached, server } = loadWorker();
    cached.set("/", "app-old");
    server.online = true;
    server.storageFull = true;
    expect(await (await request("/"))?.text()).toBe("app-new");
    server.type = "text/javascript";
    expect(await (await request("/assets/app-new.js", "cors"))?.text()).toBe("app-new");
  });

  test("warming refreshes both documents even if an old worker filled the cache", async () => {
    const { cached, server, warm } = loadWorker();
    cached.set("/", "app-old");
    cached.set("/offline-render.html", "frame-old");
    server.online = true;
    await warm(["/", "/offline-render.html", "/api", "/DEV/preview", "/%64ev/demo", "/sounds/v1/tone"]);
    expect([...cached.entries()]).toEqual([
      ["/", "app-new"],
      ["/offline-render.html", "frame-new"],
    ]);
  });

  test("an HTML fallback for a removed lazy script cannot overwrite the cached script", async () => {
    const { cached, server, request, pending } = loadWorker();
    const path = "/assets/lazy-old.js";
    cached.set(path, "old script");
    server.online = true;
    expect(await (await request(path, "cors"))?.text()).toBe("old script");
    await Promise.all(pending);
    expect(cached.get(path)).toBe("old script");
  });

  test("neither failed responses nor downloaded files replace the offline index", async () => {
    const { request, cached, server } = loadWorker();
    cached.set("/", "app-good");
    server.online = true;
    server.status = 404;
    expect((await request("/missing"))?.status).toBe(404);
    server.status = 200;
    server.type = "image/svg+xml";
    expect((await request("/favicon.svg"))?.status).toBe(200);
    server.online = false;
    expect(await (await request("/another"))?.text()).toBe("app-good");
  });

  test("the sound manifest refreshes online, falls back to cache offline, and ignores HTML fallbacks", async () => {
    const { request, cached, server, warm } = loadWorker();
    cached.set("/sounds/manifest.json", '{"packVersion":"v1"}');
    server.online = true;
    server.type = "text/html";
    // An HTML fallback must not overwrite the cached JSON manifest.
    await request("/sounds/manifest.json", "cors");
    expect(cached.get("/sounds/manifest.json")).toBe('{"packVersion":"v1"}');
    // A valid JSON response refreshes the cache and serves offline.
    server.type = "application/json";
    server.edition = "v2";
    expect(await (await request("/sounds/manifest.json", "cors"))?.text()).toBe("app-v2");
    server.online = false;
    expect(await (await request("/sounds/manifest.json", "cors"))?.text()).toBe("app-v2");
    // warm-shell also refreshes /sounds/manifest.json when online with JSON.
    server.online = true;
    server.edition = "v3";
    await warm([]);
    expect(cached.get("/sounds/manifest.json")).toBe("app-v3");
  });

  test("desktop app unregisters any existing service worker and clears legacy Oak caches", async () => {
    mock.module(new URL("./content.ts", import.meta.url).pathname, () => ({
      loadContent: async () => ({ toolbox: [] }),
    }));
    const { unregisterDesktopServiceWorkers } = await import("./oak.ts");
    const g = globalThis as unknown as { navigator?: unknown; caches?: unknown };
    const prevNav = g.navigator;
    const prevCaches = g.caches;
    let unregistered = 0;
    const deletedCaches: string[] = [];
    const sw = {
      getRegistrations: async () => [
        {
          unregister: async () => {
            unregistered++;
            return true;
          },
        },
      ],
    };
    const fakeCaches = {
      keys: async () => ["oak-shell-v1", "oak-sounds-v2", "unrelated-cache"],
      delete: async (k: string) => {
        deletedCaches.push(k);
        return true;
      },
    };
    try {
      g.caches = fakeCaches;
      g.navigator = { userAgent: "Mozilla/5.0 Chrome/130.0.0.0", serviceWorker: sw };
      unregisterDesktopServiceWorkers();
      await new Promise((r) => setTimeout(r, 0));
      expect(unregistered).toBe(0);
      expect(deletedCaches).toEqual([]);

      g.navigator = { userAgent: "Mozilla/5.0 Oak/1.0 Electron/34.0.0 Chrome/130.0.0.0", serviceWorker: sw };
      unregisterDesktopServiceWorkers();
      await new Promise((r) => setTimeout(r, 0));
      expect(unregistered).toBe(1);
      expect(deletedCaches).toEqual(["oak-shell-v1", "oak-sounds-v2"]);
    } finally {
      g.navigator = prevNav;
      g.caches = prevCaches;
    }
  });
});
