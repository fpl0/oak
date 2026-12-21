// The app's one OakStrudel (interfaces §8: `createOakStrudel` once, here). Strudel and its sound pack are heavy,
// so the adapter is created on the first gesture or when a workbench needs an editor. The editor can load
// while the browser waits for a gesture. The top bar reflects when sound itself is available.
import type { OakStrudel, PackManifest } from "@oak/strudel";
import { isDesktopApp } from "./app-update.ts";
import { loadContent } from "./content.ts";
import { getMasterVolume } from "./settings.ts";
import { useShell } from "./shell-store.ts";

interface SoundManifest extends Partial<PackManifest> {
  packVersion: string;
  publicRoot: string;
}

let instance: Promise<OakStrudel> | null = null;
let resolved: OakStrudel | null = null;

async function readManifest(): Promise<SoundManifest> {
  const res = await fetch("/sounds/manifest.json", { headers: { Accept: "application/json" } });
  if (!res.ok)
    throw new Error(`the sound pack is not installed (HTTP ${res.status}); run bun run sounds:mirror`);
  const json = (await res.json()) as Partial<SoundManifest>;
  if (typeof json.packVersion !== "string" || typeof json.publicRoot !== "string")
    throw new Error("the sound manifest has no packVersion");
  return json as SoundManifest;
}

/** Same-origin shell files this page loaded (index, chunks, CSS, fonts), for the worker's shell cache. */
export function shellUrls(): string[] {
  // The offline renderer's frame page too: an export works with the server unreachable (@oak/strudel/offline).
  const out = new Set<string>(
    ["/", "/offline-render.html"].map((path) => new URL(path, location.origin).href),
  );
  const add = (u: string | null | undefined) => {
    if (!u) return;
    const url = new URL(u, location.href);
    if (url.origin !== location.origin) return;
    if (/^\/(api|sounds)\//.test(url.pathname) || url.pathname.startsWith("/sw.js")) return;
    out.add(url.href.split("#")[0] as string);
  };
  for (const e of performance.getEntriesByType("resource")) add(e.name);
  for (const el of document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src], link[href]"))
    add(el instanceof HTMLScriptElement ? el.src : el.href);
  return [...out];
}

export function unregisterDesktopServiceWorkers(): void {
  if (!isDesktopApp()) return;
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
  }
  try {
    const store = typeof caches !== "undefined" ? caches : undefined;
    if (store && typeof store.keys === "function") {
      store
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith("oak-shell-") || k.startsWith("oak-sounds-"))
              .map((k) => store.delete(k)),
          ),
        )
        .catch(() => {});
    }
  } catch {
    /* best-effort */
  }
}

export function registerServiceWorker(packVersion: string): void {
  // Production only: the dev server must never be shadowed by a cache (app/public/sw.js, strudel owner).
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // The desktop app serves directly from its bundled local server; skip registration and unregister any
  // previously registered worker so desktop upgrades never serve stale cached shell assets (e.g. /boot.js).
  if (isDesktopApp()) {
    unregisterDesktopServiceWorkers();
    return;
  }
  navigator.serviceWorker
    .register(`/sw.js?pack=${encodeURIComponent(packVersion)}`)
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => {
      // The page was loaded before the worker existed: hand it the shell so the first offline reload works.
      reg.active?.postMessage({ type: "warm-shell", urls: shellUrls() });
    })
    .catch((e: unknown) => {
      console.warn("oak: service worker registration failed", e);
    });
}

async function create(): Promise<OakStrudel> {
  const shell = useShell.getState();
  shell.setAudio({ kind: "waking" });
  const [manifest, content, strudel, grader] = await Promise.all([
    readManifest(),
    loadContent(),
    import("@oak/strudel"),
    import("@oak/grader"),
  ]);
  registerServiceWorker(manifest.packVersion);
  const fullManifest =
    Array.isArray(manifest.sampleMaps) && typeof manifest.soundfontUrl === "string"
      ? (manifest as PackManifest)
      : undefined;
  const oak = strudel.createOakStrudel({
    soundsRoot: manifest.publicRoot,
    ...(fullManifest ? { manifest: fullManifest } : {}),
    toolbox: content.toolbox,
    lint: (code, ctx) => grader.lintOak(code, ctx, content.toolbox),
    // The app's keymap owns Ctrl/Cmd/Alt+. (it also stops non-Strudel sources); this module unlocks itself.
    panicKey: false,
    autoUnlock: false,
    // ux §7.6: reduced motion (system or setting) or the "calm highlighting" preference (prefs.ts sets both).
    calmHighlight: () => {
      const d = document.documentElement.dataset;
      return d.motion === "reduced" || d.calm === "1";
    },
  });
  try {
    oak.master.setVolume(getMasterVolume());
    // On a direct link the browser can hold resume() until a gesture. Waiting for its
    // timeout blocks the editor. Warm the pack regardless, and check again in case a
    // gesture arrived during that work. Keep the usual parallel start on an active page.
    const canStart = () => oak.ctx.state === "running" || navigator.userActivation?.isActive;
    const starting = canStart() ? oak.unlock() : null;
    await oak.ready;
    if (starting) await starting;
    else if (canStart()) await oak.unlock();
  } catch (e) {
    oak.dispose();
    throw e;
  }
  resolved = oak;
  // Dev-server test hook (e2e/platform.pw.ts reads the master-bus level); never in a production build.
  if (import.meta.env.DEV) (globalThis as { __oakStrudel?: OakStrudel }).__oakStrudel = oak;
  const reflect = () => {
    const state = oak.audio.get();
    useShell.getState().setAudio({
      kind: state === "running" ? "ready" : state === "locked" ? "asleep" : "suspended",
    });
  };
  oak.audio.subscribe(reflect);
  oak.coordinator.subscribe((state) => {
    if (state.activeId !== null && state.kind !== "external") pauseAllAudioElements();
  });
  reflect();
  return oak;
}

/** The adapter, created on first call. Call from a user gesture so the AudioContext may start. */
export function getOak(): Promise<OakStrudel> {
  instance ??= create().catch((e: unknown) => {
    instance = null;
    const message = e instanceof Error ? e.message : String(e);
    useShell.getState().setAudio({ kind: "error", message });
    console.warn("oak: audio did not start:", message);
    throw e;
  });
  return instance;
}

/** The adapter if it already exists (never creates one). */
export function peekOak(): OakStrudel | null {
  return resolved;
}

/** Wakes audio in the background; errors land in the AudioStatus, never as an unhandled rejection. */
export function wakeAudio(): void {
  if (resolved) {
    void resolved.unlock();
    return;
  }
  getOak()
    .then((oak) => {
      if (oak.audio.get() === "locked") void oak.unlock();
    })
    .catch(() => {});
}

/**
 * Installs "press any key to wake sound": the first keydown or pointerdown anywhere creates the adapter, and
 * any later one resumes a context the browser or the OS suspended. Returns an uninstall function.
 */
export function installAudioWake(target: Document = document): () => void {
  unregisterDesktopServiceWorkers();
  const onGesture = (e: Event) => {
    if (e instanceof KeyboardEvent && (e.key === "Tab" || e.key === "Shift" || e.metaKey || e.ctrlKey))
      return;
    const kind = useShell.getState().audio.kind;
    if (kind === "asleep" || kind === "suspended" || kind === "error") wakeAudio();
  };
  target.addEventListener("keydown", onGesture, true);
  target.addEventListener("pointerdown", onGesture, true);
  return () => {
    target.removeEventListener("keydown", onGesture, true);
    target.removeEventListener("pointerdown", onGesture, true);
  };
}

// A gesture can still be loading samples or between examples, with no scheduled notes to cancel.
let stop = new AbortController();
export function onAudioStop(request: AbortController, stopped: () => void): () => void {
  const panic = stop.signal;
  const cancel = () => {
    request.abort();
    stopped();
  };
  panic.addEventListener("abort", cancel, { once: true, signal: request.signal });
  return () => panic.removeEventListener("abort", cancel);
}

function pauseAllAudioElements(): void {
  if (typeof document === "undefined") return;
  for (const el of document.querySelectorAll("audio")) {
    if (!el.paused) el.pause();
  }
}

/** Panic stop (Ctrl/Cmd/Alt+.): every editor, plan and player, plus whatever registered as now playing. */
export function stopAllAudio(): void {
  const previous = stop;
  stop = new AbortController();
  resolved?.stopAll();
  previous.abort();
  const np = useShell.getState().nowPlaying;
  np?.stop();
  useShell.getState().setNowPlaying(null);
  pauseAllAudioElements();
}
