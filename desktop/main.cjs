// Oak's desktop shell. Electron supplies Chromium (Oak supports Chromium only: Web Audio, AudioWorklet and
// the mic all behave as the browser suites tested them); a bundled Bun runs Oak's own server on loopback,
// exactly as `bun run start` does. Progress stays in ~/.oak, shared with the browser version.
const {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeTheme,
  screen,
  session,
  shell,
  systemPreferences,
} = require("electron");
const { execFile, spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const FIRST_PORT = 8797; // not 8787, so the desktop app and a `bun run start` server can coexist
const PORT_TRIES = 10;
const MAX_LOG_BYTES = 5 * 1024 * 1024;
const PATH_MARK = "__OAKPATH__";

let server = null;
let serverLog = null;
let serverPort = null;
let serverResolvedPath = null;
let win = null;
const windows = new Set();
let origin = null;
let bootToken = null;
let booted = false;
let quitting = false;
let quittingFatal = false;
let stoppingServer = false;
let restartingServer = false;
let quitAfterStopQueued = false;
let stopCallbacks = [];
let shuttingDownFromSignal = false;
let lockedDown = false;

function focusMainWindow() {
  const target = win && !win.isDestroyed?.() ? win : (BrowserWindow?.getAllWindows?.() ?? [...windows])[0];
  if (!target || target.isDestroyed?.()) return;
  if (target.isMinimized?.()) target.restore();
  target.show?.();
  target.focus?.();
}

function focusOrCreateWindow() {
  const open = BrowserWindow?.getAllWindows?.() ?? [...windows];
  if (open.length === 0 && server && origin && !quitting) {
    win = createOakWindow(`${origin}/`);
    return;
  }
  focusMainWindow();
}

app.commandLine?.appendSwitch?.("autoplay-policy", "no-user-gesture-required");

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setName?.("Oak");
  app.setAboutPanelOptions?.({
    applicationName: "Oak",
    applicationVersion: app.getVersion(),
    copyright: "Copyright © 2026 Filipe Lima",
  });
  app.on("second-instance", () => {
    focusOrCreateWindow();
  });
  app.on("activate", () => {
    focusOrCreateWindow();
  });
  app.whenReady().then(main);
}

/** Where the runtime lives: the app bundle's Resources when packaged, the repository in development. */
function runtime() {
  if (app.isPackaged) {
    return {
      root: path.join(process.resourcesPath, "oak"),
      bun: path.join(process.resourcesPath, "bin", "bun"),
    };
  }
  return { root: path.join(__dirname, ".."), bun: "bun" };
}

function execFileAsync(file, args, opts) {
  return new Promise((resolve, reject) => {
    const cp = execFile(file, args, opts, (err, stdout) => {
      if (err) reject(err);
      else resolve(stdout);
    });
    cp?.stdin?.end?.();
  });
}

const POSIX_PATH_CMD = `printf "${PATH_MARK}%s${PATH_MARK}" "$(/usr/bin/printenv PATH 2>/dev/null || printf "%s" "$PATH")"`;

function shellPathCommands(sh) {
  const name = path.basename(sh).toLowerCase();
  if (name === "fish") {
    return [[sh, ["-lc", `printf "${PATH_MARK}%s${PATH_MARK}" (string join : $PATH)`]]];
  }
  if (name === "csh" || name === "tcsh") {
    return [[sh, ["-c", `printf "${PATH_MARK}%s${PATH_MARK}" "\`/usr/bin/printenv PATH\`"`]]];
  }
  if (name === "nu" || name === "nushell") {
    return [[sh, ["-l", "-c", `print $"${PATH_MARK}(/usr/bin/printenv PATH | str trim)${PATH_MARK}"`]]];
  }
  return [
    [sh, ["-ilc", POSIX_PATH_CMD]],
    [sh, ["-lc", POSIX_PATH_CMD]],
  ];
}

function mergePath(shellPath) {
  const extra = [path.join(os.homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"];
  const raw = (shellPath || process.env.PATH || "")
    .split(":")
    .map((p) => p.trim())
    .filter((p) => p && !/[\r\n]/.test(p));
  const parts = [...raw, ...extra, "/usr/bin", "/bin", "/usr/sbin", "/sbin"];
  return [...new Set(parts.filter(Boolean))].join(":");
}

async function probeShellPath(cmd, args) {
  const out = await execFileAsync(cmd, args, { encoding: "utf8", timeout: 5000 });
  const captured = String(out).split(PATH_MARK)[1];
  return captured ? captured.trim() : "";
}

/** GUI apps get a bare PATH; the tutor uses the learner’s installed CLIs, so take PATH from their login shell. */
async function loginPath() {
  const sh = process.env.SHELL?.trim() || "/bin/zsh";
  const attempts = [...shellPathCommands(sh)];
  if (sh !== "/bin/zsh") {
    attempts.push(["/bin/zsh", ["-lc", POSIX_PATH_CMD]]);
  }
  let shellPath = "";
  for (const [cmd, args] of attempts) {
    try {
      shellPath = await probeShellPath(cmd, args);
      if (shellPath) break;
    } catch {
      /* try fallback shell below */
    }
  }
  return mergePath(shellPath);
}

function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "127.0.0.1");
  });
}

async function pickPort() {
  for (let p = FIRST_PORT; p < FIRST_PORT + PORT_TRIES; p++) if (await portFree(p)) return p;
  throw new Error(`no free port between ${FIRST_PORT} and ${FIRST_PORT + PORT_TRIES - 1}`);
}

function logFile() {
  const custom = process.env.OAK_DATA_DIR?.trim();
  let dir;
  if (custom) {
    dir = path.join(path.resolve(custom), "logs");
  } else {
    try {
      dir = app.getPath?.("logs") || path.join(os.homedir(), "Library", "Logs", "Oak");
    } catch {
      dir = path.join(os.homedir(), "Library", "Logs", "Oak");
    }
  }
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, "server.log");
}

function rotateLogIfNeeded(logPath) {
  try {
    const stat = fs.statSync?.(logPath);
    if (stat && stat.size > MAX_LOG_BYTES) {
      try {
        fs.renameSync(logPath, `${logPath}.1`);
      } catch {
        fs.truncateSync?.(logPath, 0);
      }
    }
  } catch {
    /* log does not exist yet */
  }
}

function closeServerLog() {
  if (!serverLog) return;
  const log = serverLog;
  serverLog = null;
  try {
    log.end();
  } catch {
    /* ignore */
  }
}

function showMessageBox(parent, opts) {
  if (parent && !parent.isDestroyed?.() && parent.isVisible?.()) {
    return dialog.showMessageBoxSync(parent, opts);
  }
  return dialog.showMessageBoxSync(opts);
}

function visibleParentWindow() {
  const candidate = win && !win.isDestroyed?.() ? win : (BrowserWindow?.getAllWindows?.() ?? [...windows])[0];
  return candidate && !candidate.isDestroyed?.() && candidate.isVisible?.() ? candidate : null;
}

function showFailure(title, message, logPath) {
  if (quitting) return;
  quitting = true;
  quittingFatal = true;
  dialog.showErrorBox(title, message + (logPath ? `\n\nThe log is at ${logPath}.` : ""));
  app.quit();
}

async function handleServerCrash(reason, logPath) {
  if (quitting || restartingServer) return;
  const choice = showMessageBox(visibleParentWindow(), {
    type: "error",
    buttons: ["Restart server", "Keep window open", "Quit"],
    defaultId: 0,
    cancelId: 1,
    title: "Oak's server stopped",
    message: `Oak's local server exited unexpectedly (${reason}).`,
    detail: `Restart the server to keep working, keep this window open to copy any unsaved work, or quit.${logPath ? `\n\nThe log is at ${logPath}.` : ""}`,
  });
  if (choice === 0) {
    if (quitting || !serverPort) return;
    restartingServer = true;
    try {
      const nextToken = randomBytes(16).toString("hex");
      startServer(serverPort, serverResolvedPath ?? mergePath(""), nextToken);
      await waitForServer(`${origin}/api/health?ready=1`, nextToken);
    } catch (err) {
      await new Promise((r) => stopServer(r));
      if (!quitting) {
        const failChoice = showMessageBox(visibleParentWindow(), {
          type: "error",
          buttons: ["Keep window open", "Quit"],
          defaultId: 0,
          cancelId: 0,
          title: "Oak's server could not restart",
          message: err instanceof Error ? err.message : String(err),
          detail: `You can keep this window open to copy any unsaved work, or quit.${logPath ? `\n\nThe log is at ${logPath}.` : ""}`,
        });
        if (failChoice === 1) {
          quittingFatal = true;
          app.quit();
        }
      }
    } finally {
      restartingServer = false;
    }
  } else if (choice === 2) {
    quittingFatal = true;
    app.quit();
  }
}

function startServer(
  port,
  resolvedPath = mergePath(""),
  token = bootToken ?? randomBytes(16).toString("hex"),
) {
  closeServerLog();
  const { root, bun } = runtime();
  const logPath = logFile();
  rotateLogIfNeeded(logPath);
  let logFailed = false;
  let child = null;
  const logStream = fs.createWriteStream(logPath, { flags: "a" });
  serverLog = logStream;
  serverPort = port;
  serverResolvedPath = resolvedPath;
  logStream.on("error", (err) => {
    if (logFailed) return;
    logFailed = true;
    const proc = child ?? server;
    if (proc) {
      try {
        proc.stdout?.unpipe?.(logStream);
        proc.stderr?.unpipe?.(logStream);
      } catch {
        /* ignore */
      }
    }
    if (serverLog === logStream) {
      closeServerLog();
    } else {
      try {
        logStream.end();
      } catch {
        /* ignore */
      }
    }
    if (!booted) {
      showFailure("Oak could not write its log", err.message);
    } else if (typeof console !== "undefined") {
      console.warn?.("Oak could not write its log:", err?.message ?? String(err));
    }
  });
  logStream.write(`\n--- ${new Date().toISOString()} Oak ${app.getVersion()} on port ${port}\n`);
  bootToken = token;
  // The version Settings › About and the ops records report (server/src/config.ts): this app's, from package.json.
  const env = {
    ...process.env,
    PATH: resolvedPath,
    OAK_PORT: String(port),
    OAK_APP_VERSION: app.getVersion(),
    OAK_BOOT_TOKEN: token,
    OAK_EXIT_ON_STDIN_EOF: "1",
  };
  delete env.OAK_DEV;
  delete env.ELECTRON_RUN_AS_NODE;
  const flags = app.isPackaged ? ["--no-install", "--no-env-file"] : [];
  server = spawn(bun, [...flags, "server/src/main.ts", "--serve-dist"], {
    cwd: root,
    env,
    stdio: ["pipe", "pipe", "pipe"],
  });
  // Keep stdin open so the server exits cleanly on EOF if Electron crashes or is SIGKILLed.
  server.stdin?.on("error", () => {});
  server.stdout.pipe(logStream, { end: false });
  server.stderr.pipe(logStream, { end: false });
  // An unavailable or damaged Bun executable can emit error without exit.
  child = server;
  child.on("error", (err) => {
    if (!child.pid && server === child) server = null;
    if (restartingServer) return;
    showFailure("Oak could not start", err.message, logPath);
  });
  child.on("exit", (code, signal) => {
    if (server === child) {
      server = null;
      if (!restartingServer) closeServerLog();
    }
    if (quitting || restartingServer) return;
    const reason = signal ?? `code ${code}`;
    if (booted && windows.size > 0) {
      void handleServerCrash(reason, logPath);
    } else {
      showFailure("Oak stopped", `Oak's server exited (${reason}).`, logPath);
    }
  });
  return logPath;
}

async function waitForServer(url, expectedToken = bootToken, ms = 45000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (!server) throw new Error("the server exited while starting");
    try {
      const res = await fetch(url, {
        headers: { "x-oak": "1" },
        signal: AbortSignal.timeout(Math.max(1, Math.min(end - Date.now(), 5000))),
        redirect: "error",
      });
      await res.body?.cancel();
      if (res.ok && (!expectedToken || res.headers.get("x-oak-boot") === expectedToken)) return;
    } catch {
      /* not listening yet */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("the server did not start in time");
}

function ours(url) {
  if (!origin || typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" && parsed.origin === origin;
  } catch {
    return false;
  }
}

function oursFrameUrl(url) {
  if (typeof url !== "string") return false;
  if (url === "about:blank") return true;
  if (ours(url)) return true;
  if (origin && url.startsWith(`blob:${origin}/`)) return true;
  return false;
}

function isExternalHttp(url) {
  if (typeof url !== "string" || ours(url)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function openExternalSafe(url) {
  if (isExternalHttp(url)) {
    Promise.resolve(shell.openExternal(url)).catch(() => {});
  }
}

function lockDown() {
  const ses = session.defaultSession;
  // The mic is for singing; nothing else is granted, and only to Oak's own pages.
  const allowed = new Set(["media", "clipboard-sanitized-write", "fullscreen", "speaker-selection"]);
  ses.setPermissionRequestHandler(async (wc, permission, callback, details) => {
    if (!allowed.has(permission) || !ours(details?.requestingUrl ?? wc?.getURL?.())) return callback(false);
    if (permission === "media") {
      if (details?.mediaTypes?.length !== 1 || details.mediaTypes[0] !== "audio") return callback(false);
      if (process.platform === "darwin") {
        return callback(await systemPreferences.askForMediaAccess("microphone").catch(() => false));
      }
      return callback(true);
    }
    callback(true);
  });
  ses.setPermissionCheckHandler((_wc, permission, requestingOrigin, details) => {
    if (!allowed.has(permission) || !ours(requestingOrigin)) return false;
    if (permission === "media") {
      if (details?.mediaType !== "audio") return false;
      if (process.platform === "darwin") {
        const status = systemPreferences.getMediaAccessStatus?.("microphone");
        if (status === "denied" || status === "restricted") return false;
      }
    }
    return true;
  });
  ses.setDevicePermissionHandler?.(() => false);
  ses.setDisplayMediaRequestHandler?.((_req, cb) => cb({}));

  if (!lockedDown) {
    lockedDown = true;
    app.on("web-contents-created", (_event, wc) => {
      wc.on("will-attach-webview", (e) => e.preventDefault());
    });
    nativeTheme.on?.("updated", () => {
      const bg = windowBackground();
      for (const w of windows) {
        if (!w.isDestroyed?.()) w.setBackgroundColor?.(bg);
      }
    });
    ses.on?.("will-download", (_event, item) => {
      if (typeof item?.setSaveDialogOptions !== "function") return;
      try {
        const downloads = app.getPath?.("downloads");
        if (downloads) {
          const raw = String(item.getFilename?.() || "").replace(/\\/g, "/");
          const base = path.basename(raw);
          const name = !base || base === "." || base === ".." ? "download" : base;
          item.setSaveDialogOptions({ defaultPath: path.join(downloads, name) });
        }
      } catch {
        /* ignore */
      }
    });
  }
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const devTools = !app.isPackaged || process.env.OAK_DEVTOOLS === "1";
  const template = [
    ...(isMac
      ? [
          {
            label: app.name || "Oak",
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [isMac ? { role: "close" } : { role: "quit" }],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        ...(isMac ? [{ role: "pasteAndMatchStyle" }] : []),
        { role: "delete" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        ...(devTools ? [{ role: "toggleDevTools" }] : []),
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        {
          role: "zoomIn",
          accelerator: "CommandOrControl+=",
          visible: false,
          acceleratorWorksWhenHidden: true,
        },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "History",
      submenu: [
        {
          label: "Back",
          click: (_item, focusedWindow) => {
            const wc = focusedWindow?.webContents;
            if (!wc) return;
            if (typeof wc.navigationHistory?.goBack === "function") {
              if (wc.navigationHistory.canGoBack?.() !== false) wc.navigationHistory.goBack();
            } else if (typeof wc.goBack === "function") {
              if (wc.canGoBack?.() !== false) wc.goBack();
            }
          },
        },
        {
          label: "Forward",
          click: (_item, focusedWindow) => {
            const wc = focusedWindow?.webContents;
            if (!wc) return;
            if (typeof wc.navigationHistory?.goForward === "function") {
              if (wc.navigationHistory.canGoForward?.() !== false) wc.navigationHistory.goForward();
            } else if (typeof wc.goForward === "function") {
              if (wc.canGoForward?.() !== false) wc.goForward();
            }
          },
        },
      ],
    },
    {
      label: "Window",
      submenu: [
        { role: "minimize" },
        { role: "zoom" },
        ...(isMac ? [{ type: "separator" }, { role: "front" }] : [{ role: "close" }]),
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}

// Use the shell header as the native drag region on macOS. Keep the first 80 px clear for the macOS
// window controls, including when a docked tutor or a narrow editor collapses the navigation.
// Scope all traffic-light accommodations to :root:not([data-oak-fullscreen]) so macOS fullscreen cleanly
// restores AppShell's native compact/wide brand logo and padding.
const FRAME_CSS = `
:root:not([data-oak-fullscreen]) [data-oak-chrome],
:root:not([data-oak-fullscreen]) [data-oak-brand] {
  -webkit-app-region: drag;
  user-select: none;
}
[data-oak-chrome] > :not([data-testid="page-title"]), [data-oak-chrome] :is(button, a, input, select),
body:has(dialog[open]) :is([data-oak-chrome], [data-oak-brand]) {
  -webkit-app-region: no-drag;
}
:root:not([data-oak-fullscreen]) [data-oak-chrome="focus"] { padding-left: 84px; }
:root:not([data-oak-fullscreen]) [data-oak-chrome="shell"] { padding-left: 36px; }
:root:not([data-oak-fullscreen]) [data-oak-brand] { height: 36px; margin-bottom: 4px; }
:root:not([data-oak-fullscreen]) [data-oak-brand] img { display: none; }
@media (min-width:1200px) {
  :root:not([data-oak-fullscreen]) [data-oak-brand="wide"] { justify-content: flex-end; padding-right: 16px; }
  :root:not([data-oak-fullscreen]) [data-mode="shell"]:has([data-oak-brand="wide"]) [data-oak-chrome] { padding-left: 16px; }
}
:root:not([data-oak-fullscreen]) #root a[href="#main"] { left: 84px; }
`;

function windowBackground() {
  return nativeTheme.shouldUseDarkColors ? "#0e0e10" : "#f4f4f2";
}

function windowStateFile() {
  try {
    const dir = app.getPath?.("userData");
    return dir ? path.join(dir, "window-state.json") : null;
  } catch {
    return null;
  }
}

function displayWorkArea(d) {
  if (d?.workArea) return d.workArea;
  const size = d?.workAreaSize ?? { width: 1440, height: 920 };
  return { x: 0, y: 0, width: size.width, height: size.height };
}

function matchDisplayForBounds(raw, displays) {
  if (!Number.isFinite(raw.x) || !Number.isFinite(raw.y) || displays.length === 0) return null;
  const w = Number.isFinite(raw.width) && raw.width > 0 ? raw.width : 1440;
  const h = Number.isFinite(raw.height) && raw.height > 0 ? raw.height : 920;
  const cx = raw.x + w / 2;
  const cy = raw.y + h / 2;
  const byCenter = displays.find((d) => {
    const wa = displayWorkArea(d);
    return cx >= wa.x && cx < wa.x + wa.width && cy >= wa.y && cy < wa.y + wa.height;
  });
  if (byCenter) return byCenter;
  return (
    displays.find((d) => {
      const wa = displayWorkArea(d);
      return raw.x + w > wa.x && raw.x < wa.x + wa.width && raw.y + h > wa.y && raw.y < wa.y + wa.height;
    }) ?? null
  );
}

function loadWindowBounds() {
  const primary = screen?.getPrimaryDisplay?.() ?? null;
  const primaryWa = displayWorkArea(primary);
  const makeFallback = (wa) => ({
    width: Math.min(1440, wa.width),
    height: Math.min(920, wa.height),
    minWidth: Math.min(960, wa.width),
    minHeight: Math.min(640, wa.height),
  });
  const fallback = makeFallback(primaryWa);
  const file = windowStateFile();
  if (!file) return fallback;
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!raw || typeof raw !== "object") return fallback;
    const displays = screen?.getAllDisplays?.() ?? [primary].filter(Boolean);
    const hasPos = Number.isFinite(raw.x) && Number.isFinite(raw.y);
    const matched = hasPos ? matchDisplayForBounds(raw, displays) : null;
    const targetDisplay = matched ?? primary;
    const wa = displayWorkArea(targetDisplay);
    const minWidth = Math.min(960, wa.width);
    const minHeight = Math.min(640, wa.height);
    const defWidth = Math.min(1440, wa.width);
    const defHeight = Math.min(920, wa.height);
    const width = Math.round(
      Number.isFinite(raw.width) ? Math.max(minWidth, Math.min(raw.width, wa.width)) : defWidth,
    );
    const height = Math.round(
      Number.isFinite(raw.height) ? Math.max(minHeight, Math.min(raw.height, wa.height)) : defHeight,
    );
    const bounds = { width, height, minWidth, minHeight };
    if (hasPos && (matched || displays.length === 0)) {
      const maxX = Math.max(wa.x, wa.x + wa.width - width);
      const maxY = Math.max(wa.y, wa.y + wa.height - 48);
      bounds.x = Math.round(Math.max(wa.x, Math.min(raw.x, maxX)));
      bounds.y = Math.round(Math.max(wa.y, Math.min(raw.y, maxY)));
    }
    return bounds;
  } catch {
    return fallback;
  }
}

function saveWindowBounds(w) {
  const file = windowStateFile();
  if (!file || !w || w.isDestroyed?.() || w.isFullScreen?.() || w.isMinimized?.() || w.isMaximized?.())
    return;
  try {
    const b = w.getBounds?.();
    if (!b || !Number.isFinite(b.width) || !Number.isFinite(b.height)) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ x: b.x, y: b.y, width: b.width, height: b.height }));
  } catch {
    /* best-effort */
  }
}

function attachWindowGuards(w) {
  const wc = w.webContents;
  const syncFullscreenAttr = (fsState) => {
    if (w.isDestroyed?.() || !ours(wc.getURL?.())) return;
    Promise.resolve(
      wc.executeJavaScript?.(
        fsState
          ? 'document.documentElement.setAttribute("data-oak-fullscreen", "1")'
          : 'document.documentElement.removeAttribute("data-oak-fullscreen")',
      ),
    ).catch(() => {});
  };

  w.once("ready-to-show", () => {
    if (!w.isDestroyed?.()) w.show();
  });
  w.on("enter-full-screen", () => syncFullscreenAttr(true));
  w.on("leave-full-screen", () => syncFullscreenAttr(false));

  wc.on("dom-ready", () => {
    if (ours(wc.getURL?.())) {
      if (process.platform === "darwin") {
        Promise.resolve(wc.insertCSS(FRAME_CSS)).catch(() => {});
      }
      if (w.isFullScreen?.()) syncFullscreenAttr(true);
    }
  });

  wc.on("will-prevent-unload", (e) => {
    if (quittingFatal) {
      e.preventDefault();
      return;
    }
    const choice = showMessageBox(w, {
      type: "question",
      buttons: ["Leave", "Stay"],
      defaultId: 1,
      cancelId: 1,
      title: "Unsaved changes",
      message: "You have unsaved changes.",
      detail: "Leave anyway and discard them?",
    });
    if (choice === 0) e.preventDefault();
  });

  // Internal new-window links (e.g. checkpoint recovery exercises) open in a controlled Oak window;
  // links that leave Oak open in the default browser.
  wc.setWindowOpenHandler(({ url }) => {
    if (ours(url)) {
      createOakWindow(url);
      return { action: "deny" };
    }
    openExternalSafe(url);
    return { action: "deny" };
  });

  wc.on("will-navigate", (e, url) => {
    const target = typeof url === "string" ? url : e?.url;
    if (!ours(target)) {
      e.preventDefault();
      openExternalSafe(target);
    }
  });

  wc.on("will-redirect", (e, url, _isInPlace, isMainFrameArg) => {
    const target = typeof url === "string" ? url : e?.url;
    const isMainFrame = e?.isMainFrame ?? isMainFrameArg;
    if (!ours(target)) {
      e.preventDefault();
      if (isMainFrame !== false) openExternalSafe(target);
    }
  });

  wc.on("will-frame-navigate", (details) => {
    if (details?.isMainFrame) return;
    if (!oursFrameUrl(details?.url)) details.preventDefault();
  });

  const reloadCurrentRoute = () => {
    const current = wc.getURL?.();
    if (ours(current)) Promise.resolve(w.loadURL(current)).catch(() => {});
    else if (origin) Promise.resolve(w.loadURL(`${origin}/`)).catch(() => {});
    else w.reload?.();
  };

  wc.on("render-process-gone", (_event, details) => {
    if (quitting || w.isDestroyed?.()) return;
    const choice = showMessageBox(w, {
      type: "error",
      buttons: ["Reload", "Close"],
      defaultId: 0,
      cancelId: 1,
      title: "Oak stopped responding",
      message: "The Oak window crashed.",
      detail: details?.reason ? `Reason: ${details.reason}.` : "Reload the window to continue.",
    });
    if (choice === 0) {
      reloadCurrentRoute();
    } else {
      w.close?.();
    }
  });

  wc.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!booted || quitting || w.isDestroyed?.()) return;
    if (errorCode === -3 || isMainFrame === false) return;
    const choice = showMessageBox(w, {
      type: "error",
      buttons: ["Reload", "Close"],
      defaultId: 0,
      cancelId: 1,
      title: "Oak could not load this page",
      message: "The page failed to load.",
      detail: `${errorDescription || `Error ${errorCode}`}${validatedURL ? ` (${validatedURL})` : ""}`,
    });
    if (choice === 0) {
      if (ours(validatedURL)) Promise.resolve(w.loadURL(validatedURL)).catch(() => {});
      else if (origin) Promise.resolve(w.loadURL(`${origin}/`)).catch(() => {});
      else w.reload?.();
    } else {
      w.close?.();
    }
  });

  w.on("unresponsive", () => {
    if (quitting || w.isDestroyed?.()) return;
    const choice = showMessageBox(w, {
      type: "warning",
      buttons: ["Wait", "Reload", "Close"],
      defaultId: 0,
      cancelId: 0,
      title: "Oak is not responding",
      message: "This window is not responding.",
      detail: "You can wait for it to recover, reload it, or close it.",
    });
    if (choice === 1) {
      reloadCurrentRoute();
    } else if (choice === 2) {
      w.close?.();
    }
  });

  wc.on("context-menu", (_event, params) => {
    const items = [];
    if (params?.isEditable) {
      items.push(
        { role: "cut", enabled: Boolean(params.editFlags?.canCut) },
        { role: "copy", enabled: Boolean(params.editFlags?.canCopy) },
        { role: "paste", enabled: Boolean(params.editFlags?.canPaste) },
        { type: "separator" },
        { role: "selectAll", enabled: Boolean(params.editFlags?.canSelectAll) },
      );
    } else if (params?.selectionText?.trim()) {
      items.push({ role: "copy" });
    }
    if (items.length > 0 && Menu?.buildFromTemplate) {
      Menu.buildFromTemplate(items).popup({ window: w });
    }
  });
}

function createOakWindow(initialUrl) {
  const isPrimary = windows.size === 0;
  const bounds = loadWindowBounds();
  const w = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    minWidth: bounds.minWidth,
    minHeight: bounds.minHeight,
    ...(isPrimary && bounds.x !== undefined && bounds.y !== undefined ? { x: bounds.x, y: bounds.y } : {}),
    title: "Oak",
    show: false,
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hidden", trafficLightPosition: { x: 14, y: 17 } }
      : {}),
    backgroundColor: windowBackground(),
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Keep the scheduler and audio running at full rate when the window is in the background.
      backgroundThrottling: false,
    },
  });
  windows.add(w);
  if (!win) win = w;
  attachWindowGuards(w);
  let saveBoundsTimer = null;
  const clearSaveTimer = () => {
    if (saveBoundsTimer) {
      clearTimeout(saveBoundsTimer);
      saveBoundsTimer = null;
    }
  };
  const scheduleSaveBounds = () => {
    if (w !== win || w.isDestroyed?.()) return;
    clearSaveTimer();
    saveBoundsTimer = setTimeout(() => {
      saveBoundsTimer = null;
      if (w === win) saveWindowBounds(w);
    }, 250);
    saveBoundsTimer.unref?.();
  };
  w.on("resize", scheduleSaveBounds);
  w.on("move", scheduleSaveBounds);
  w.on("close", () => {
    clearSaveTimer();
    if (w === win) saveWindowBounds(w);
  });
  w.on("closed", () => {
    clearSaveTimer();
    windows.delete(w);
    if (win === w) win = [...windows][0] ?? null;
  });
  if (initialUrl) {
    Promise.resolve(w.loadURL(initialUrl)).catch(() => {});
  }
  return w;
}

function stopServer(onStopped) {
  const proc = server;
  if (!proc) {
    closeServerLog();
    onStopped?.();
    return false;
  }
  if (proc.exitCode !== null || proc.signalCode !== null) {
    server = null;
    closeServerLog();
    onStopped?.();
    return false;
  }
  if (onStopped) stopCallbacks.push(onStopped);
  if (stoppingServer) return true;
  stoppingServer = true;
  let finished = false;
  let forceTimer = null;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(killTimer);
    if (forceTimer) clearTimeout(forceTimer);
    proc.removeListener?.("exit", finish);
    if (server === proc) server = null;
    stoppingServer = false;
    closeServerLog();
    const callbacks = stopCallbacks;
    stopCallbacks = [];
    for (const cb of callbacks) cb();
  };
  const killTimer = setTimeout(() => {
    try {
      proc.kill("SIGKILL");
    } catch {
      finish();
      return;
    }
    forceTimer = setTimeout(finish, 1000);
    forceTimer.unref?.();
  }, 4000);
  killTimer.unref?.();
  proc.once("exit", finish);
  try {
    proc.stdin?.end?.();
  } catch {
    /* ignore */
  }
  try {
    proc.kill("SIGTERM");
  } catch {
    finish();
  }
  return true;
}

function queueQuitAfterStop() {
  if (quitAfterStopQueued) return;
  quitAfterStopQueued = true;
  stopServer(() => {
    quitAfterStopQueued = false;
    app.quit();
  });
}

async function main() {
  let logPath;
  try {
    lockDown();
    if (Menu?.buildFromTemplate && Menu?.setApplicationMenu) {
      Menu.setApplicationMenu(buildMenu());
    }
    const w = createOakWindow();
    await w.loadFile(path.join(__dirname, "splash.html"));
    const resolvedPath = await loginPath();
    if (quitting) return;
    const port = await pickPort();
    if (quitting) return;
    origin = `http://127.0.0.1:${port}`;
    const token = randomBytes(16).toString("hex");
    logPath = startServer(port, resolvedPath, token);
    await waitForServer(`${origin}/api/health?ready=1`, token);
    if (!quitting && !w.isDestroyed?.()) {
      await w.loadURL(`${origin}/`);
      if (typeof w.webContents.navigationHistory?.clear === "function") {
        w.webContents.navigationHistory.clear();
      } else {
        w.webContents.clearHistory?.();
      }
      booted = true;
    }
  } catch (err) {
    showFailure("Oak could not start", err.message, logPath);
  }
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin" || !booted || !server) {
    app.quit();
  }
});

app.on("will-quit", (e) => {
  quitting = true;
  if (!server) {
    closeServerLog();
    return;
  }
  if (server.exitCode !== null || server.signalCode !== null) {
    server = null;
    closeServerLog();
    return;
  }
  e.preventDefault();
  queueQuitAfterStop();
});

function handleSignal() {
  if (shuttingDownFromSignal) return;
  shuttingDownFromSignal = true;
  quitting = true;
  quittingFatal = true;
  if (server && server.exitCode === null && server.signalCode === null) {
    queueQuitAfterStop();
  } else {
    closeServerLog();
    app.quit();
  }
}

for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on?.(sig, handleSignal);
}
