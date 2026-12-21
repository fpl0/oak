// Oak's single-page app. Run on Node, never `bunx --bun vite`:
//   node node_modules/vite/bin/vite.js --config app/vite.config.ts          (dev, 127.0.0.1:5173)
//   node node_modules/vite/bin/vite.js build --config app/vite.config.ts    (production build into dist/)
// Ports by environment (docs/design/wave2.md §2), so several stacks can run side by side:
//   OAK_VITE_PORT (default 5173) is this server's port; OAK_API_PORT (default 8787) is the Oak server it proxies
//   /api and /sounds to. A non-default port also gets its own dependency cache under `test-results/.vite-cache-<port>`,
//   so two dev servers never optimise into the same directory and `app/` stays clean.
import { fileURLToPath } from "node:url";
import mdx from "@mdx-js/rollup";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig, type PluginOption } from "vite";
import { remarkTables } from "../content/lib/remark-tables.ts";

const appRoot = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const envPort = (name: string, fallback: number): number => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : fallback;
};
const VITE_PORT = envPort("OAK_VITE_PORT", 5173);
const API = `http://127.0.0.1:${envPort("OAK_API_PORT", 8787)}`;

/** contracts §11.2. The Oak server sends it on every HTML response; `vite preview` sends it too, so the
 *  production build is exercised under the real policy (the dev server needs inline scripts and cannot). */
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-eval' data: blob:",
  "worker-src 'self' blob: data:",
  "connect-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

/** The offline renderer's frame (`/offline-render.html`, @oak/strudel/offline) is the ONE document that may be
 *  framed, and only by Oak itself (contracts §11.2 as of 1.8): `frame-ancestors 'self'`. Every other document
 *  keeps `'none'`. The Oak server applies the same exception (server/src/security.ts). */
export const OFFLINE_FRAME_PATH = "/offline-render.html";
export const FRAME_CSP = CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self'");

export default defineConfig(({ mode }) => ({
  root: appRoot,
  // Keep the default dev dependency cache inside app/ and shifted/E2E port caches in test-results/ (never node_modules/.vite).
  cacheDir: VITE_PORT === 5173 ? `${appRoot}.vite-cache` : `${repoRoot}test-results/.vite-cache-${VITE_PORT}`,
  publicDir: `${appRoot}public`,
  plugins: [
    // File routes first: the generator writes src/routeTree.gen.ts and splits route components.
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      routesDirectory: `${appRoot}src/routes`,
      generatedRouteTree: `${appRoot}src/routeTree.gen.ts`,
      quoteStyle: "double",
      semicolons: true,
    }),
    // Lesson prose (`content/core/**/lesson.mdx`) and the app's own MDX pages.
    {
      enforce: "pre",
      ...mdx({ providerImportSource: "@mdx-js/react", remarkPlugins: [remarkTables] }),
    } as PluginOption,
    react(),
    // React Compiler through Babel (React 19.3 target): memoizes components and hooks automatically. Only the
    // app's own source: never dependencies (including Vite's pre-bundled copies in cacheDir) or packages.
    babel({
      include: /[\\/]app[\\/]src[\\/].*\.[jt]sx?(?:$|\?)/,
      exclude: /[\\/]node_modules[\\/]|[\\/]\.vite-cache(?:-\d+)?[\\/]|\0rolldown\/runtime\.js/,
      presets: [reactCompilerPreset()],
    }) as PluginOption,
    tailwindcss(),
    {
      // `vite preview` (the production build and the e2e bundle): the frame exception above, nothing else.
      name: "oak-offline-frame-csp",
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          const frame = new URL(req.url ?? "/", "http://oak.local").pathname === OFFLINE_FRAME_PATH;
          res.setHeader("Content-Security-Policy", frame ? FRAME_CSP : CSP);
          res.setHeader("X-Frame-Options", frame ? "SAMEORIGIN" : "DENY");
          next();
        });
      },
    } as PluginOption,
  ],
  resolve: {
    alias: {
      "@content": `${repoRoot}content`,
      "@app": `${appRoot}src`,
    },
  },
  define: {
    // The errorLoggers of @strudel/core, superdough and @strudel/webaudio's dist read process.env.NODE_ENV (spike S1;
    // still so on the pinned Strudel main, docs/spikes.md s-main).
    "process.env.NODE_ENV": JSON.stringify(mode === "production" ? "production" : "development"),
  },
  server: {
    host: "127.0.0.1",
    port: VITE_PORT,
    strictPort: true,
    fs: { allow: [repoRoot] },
    proxy: {
      "/api": { target: API, changeOrigin: false },
      "/sounds": { target: API, changeOrigin: false },
    },
  },
  preview: {
    host: "127.0.0.1",
    port: VITE_PORT,
    strictPort: true,
    proxy: {
      "/api": { target: API, changeOrigin: false },
      "/sounds": { target: API, changeOrigin: false },
    },
  },
  worker: { format: "es" as const },
  build: {
    outDir: `${repoRoot}dist`,
    emptyOutDir: true,
    target: "es2023",
    chunkSizeWarningLimit: 2500,
    // Every emitted file, for the Service Worker's shell cache (app/public/sw.js "warm-shell"): the routes the
    // learner has not opened yet must still load offline after the first visit.
    manifest: "asset-manifest.json",
    // Two pages: the app, and the offline renderer's frame (a hidden same-origin iframe; @oak/strudel/offline).
    rolldownOptions: {
      input: { app: `${appRoot}index.html`, offline: `${appRoot}offline-render.html` },
    },
    // CSP font-src is 'self' only: never inline a (small) font subset as a data: URI.
    assetsInlineLimit: (file: string) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined),
  },
  optimizeDeps: {
    // Pre-bundle the heavy browser deps so the first page load never triggers a re-optimise reload.
    include: [
      "react",
      "react-dom/client",
      "react/jsx-runtime",
      "react/compiler-runtime",
      "@tanstack/react-router",
      "@tanstack/react-query",
      "zustand",
      "zod",
      "clsx",
      "@mdx-js/react",
      // Loaded on the first gesture through @oak/strudel; pre-bundled so that load never triggers a re-optimise.
      // Packed from the pinned Strudel main (scripts/strudel/pin.json): each is one `dist/index.mjs`. superdough
      // imports @kabelsalat/web lazily (on `.kabelsalat` code only), and the pre-bundle follows it.
      "@strudel/core",
      "@strudel/mini",
      "@strudel/tonal",
      "@strudel/transpiler",
      "@strudel/webaudio",
      "@strudel/codemirror",
      "@strudel/draw",
      "@strudel/soundfonts",
      "superdough",
      "@codemirror/state",
      "@codemirror/view",
      "@codemirror/autocomplete",
      "@codemirror/lint",
      "@codemirror/commands",
      "@codemirror/language",
      "worker-timers",
      "tonal",
      "acorn",
    ],
  },
}));
