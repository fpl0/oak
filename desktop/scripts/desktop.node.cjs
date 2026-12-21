// Run with node --test desktop/scripts/desktop.node.cjs. No app, real learner or dependency installer is used.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");

function sandbox(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oak package test-")));
  t.after(() => fs.rmSync(root, { force: true, recursive: true }));
  const file = (name, data = "fixture") => {
    const p = path.join(root, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, data);
    return p;
  };
  return { root, file };
}

function stageFixture(t) {
  const { root, file } = sandbox(t);
  const scripts = path.join(root, "desktop/scripts");
  fs.cpSync(__dirname, scripts, { recursive: true });
  const pack = "synthetic audio";
  const sample = "v7/sample.bin";
  const sha256 = createHash("sha256").update(pack).digest("hex");
  file(
    "sounds/pack.lock.json",
    JSON.stringify({
      packVersion: "v7",
      files: [{ path: sample, bytes: pack.length, sha256 }],
      totalBytes: pack.length,
      fileCount: 1,
    }),
  );
  file(`sounds/pack/${sample}`, pack);
  file("content/.generated/index.json", JSON.stringify({ contentVersion: "temporary" }));
  file("dist/index.html", '<script type="module" src="/assets/app.js"></script>');
  for (const p of [
    "package.json",
    "bun.lock",
    "app/package.json",
    "server/src/main.ts",
    "packages/grader/index.ts",
    "patches/fake.patch",
    "dist/boot.js",
    "dist/offline-render.html",
    "dist/assets/app.js",
    "content/.generated/tutor/catalog.md",
    "content/.generated/tutor/syllabus.md",
  ])
    file(p, p.endsWith("package.json") ? "{}" : "fixture");
  // A local stand-in for the production dependency install. Do not fetch or build anything.
  fs.chmodSync(
    file(
      "bin/bun",
      `#!/bin/bash
if [[ "$1" == "--version" ]]; then echo 1.0.0; exit 0; fi
if [[ "$1" == "install" ]]; then mkdir -p node_modules; exit 0; fi
if [[ "$1" == "-e" ]]; then echo v7; exit 0; fi
exit 1
`,
    ),
    0o755,
  );
  const runtime = path.join(root, "desktop/stage/oak");
  const stage = () =>
    execFileSync("/bin/bash", [path.join(scripts, "stage.sh")], {
      cwd: root,
      stdio: "pipe",
      env: {
        HOME: root,
        OAK_SRC: root,
        PATH: [path.join(root, "bin"), path.dirname(process.execPath), "/usr/bin", "/bin"].join(":"),
      },
    });
  return { root, file, runtime, stage };
}

test("desktop staging keeps runtime content and excludes test and learner files", (t) => {
  const { file, stage, runtime } = stageFixture(t);
  const unwanted = [
    "server/src/content/fixture.ts",
    "server/src/testing/learner.ts",
    "server/src/__tests__/example.test.ts",
    "server/src/tutor/backends/api/cassettes/example.json",
    "server/src/tutor/backends/cli/live-smoke.ts",
    "packages/pitch/src/fixtures.test-data.ts",
    "content/unit.test.ts",
    "content/__snapshots__/unit.snap",
    "packages/grader/sample.snap",
    "content/validate/fixtures/example.ts",
    "server/.env.local",
    "content/.oak/oak.db",
    "dist/oak.db-wal",
    "dist/.env",
  ];
  for (const p of unwanted) file(p);
  file("content/keep.ts");
  stage();
  assert.ok(fs.existsSync(path.join(runtime, "content/keep.ts")));
  assert.deepEqual(
    unwanted.filter((p) => fs.existsSync(path.join(runtime, p))),
    [],
  );
});

test("desktop staging rejects a corrupted sample, missing offline assets, or broken bun shim", (t) => {
  const { root, file, stage } = stageFixture(t);
  file("sounds/pack/v7/sample.bin", "synthetic AUDIO");
  assert.throws(stage, /sample\.bin/);
  file("sounds/pack/v7/sample.bin", "synthetic audio");
  fs.unlinkSync(path.join(root, "dist/assets/app.js"));
  assert.throws(stage, /assets\/app\.js/);
  file("dist/assets/app.js", "fixture");
  fs.unlinkSync(path.join(root, "dist/offline-render.html"));
  assert.throws(stage, /offline-render\.html/);
  file("dist/offline-render.html", "fixture");
  // A broken version-manager shim fails --version after copy.
  fs.chmodSync(
    file(
      "bin/bun",
      `#!/bin/bash
if [[ "$1" == "--version" ]]; then exit 1; fi
if [[ "$1" == "install" ]]; then mkdir -p node_modules; exit 0; fi
if [[ "$1" == "-e" ]]; then echo v7; exit 0; fi
exit 1
`,
    ),
    0o755,
  );
  assert.throws(stage, /--version/);
});

test("desktop staging rejects checkout-dependent links", (t) => {
  const { root, stage } = stageFixture(t);
  fs.symlinkSync(path.join(root, "package.json"), path.join(root, "content/external.ts"));
  assert.throws(stage, /external\.ts/);
});

function makeArm64MachO() {
  const buf = Buffer.alloc(16);
  buf.writeUInt32LE(0xfeedfacf, 0);
  buf.writeUInt32LE(0x0100000c, 4);
  return buf;
}

test("the packaging hook rechecks copied assets and rejects an unlisted pack file", async (t) => {
  const { root, file, stage, runtime } = stageFixture(t);
  stage();
  const pack = require(path.join(root, "desktop/scripts/after-pack.cjs")).default;
  const appOutDir = path.join(root, "output");
  const bunPath = path.join(appOutDir, "Oak.app/Contents/Resources/bin/bun");
  fs.mkdirSync(path.dirname(bunPath), { recursive: true });
  fs.writeFileSync(bunPath, makeArm64MachO());
  fs.chmodSync(bunPath, 0o755);
  const ctx = { appOutDir, packager: { appInfo: { productFilename: "Oak" } } };
  await pack(ctx);
  assert.ok(fs.existsSync(path.join(appOutDir, "Oak.app/Contents/Resources/oak/dist/index.html")));
  file(path.relative(root, path.join(runtime, "sounds/pack/v7/unlisted.bin")));
  await assert.rejects(pack(ctx), /unlisted\.bin/);
  fs.unlinkSync(path.join(runtime, "sounds/pack/v7/unlisted.bin"));
  file("desktop/stage/oak/content/sample.test.ts");
  await assert.rejects(pack(ctx), /sample\.test\.ts/);
});

test("after-pack verifies the bundled Bun binary exists, is executable, and is valid arm64/universal Mach-O on macOS", async (t) => {
  const { root, stage } = stageFixture(t);
  stage();
  const afterPackMod = require(path.join(root, "desktop/scripts/after-pack.cjs"));
  const pack = afterPackMod.default;
  const { verifyBun } = afterPackMod;
  const appOutDir = path.join(root, "output");
  const bunPath = path.join(appOutDir, "Oak.app/Contents/Resources/bin/bun");
  fs.mkdirSync(path.dirname(bunPath), { recursive: true });
  const ctx = { appOutDir, packager: { appInfo: { productFilename: "Oak" } } };

  // Missing bin/bun fails packaging immediately.
  await assert.rejects(pack(ctx), /Missing bundled Bun binary/);

  // Non-executable bin/bun fails.
  fs.writeFileSync(bunPath, makeArm64MachO());
  fs.chmodSync(bunPath, 0o644);
  await assert.rejects(pack(ctx), /not executable/);

  // Non-Mach-O file fails on darwin, passes on linux.
  fs.writeFileSync(bunPath, "#!/bin/sh\necho hi\n");
  fs.chmodSync(bunPath, 0o755);
  assert.throws(() => verifyBun(bunPath, "darwin"), /not a macOS Mach-O/);
  assert.doesNotThrow(() => verifyBun(bunPath, "linux"));

  // Wrong-architecture (x86_64) Mach-O fails on darwin.
  const x86Buf = Buffer.alloc(16);
  x86Buf.writeUInt32LE(0xfeedfacf, 0);
  x86Buf.writeUInt32LE(0x01000007, 4);
  fs.writeFileSync(bunPath, x86Buf);
  assert.throws(() => verifyBun(bunPath, "darwin"), /expected arm64/);

  // Universal Mach-O without arm64 slice fails on darwin.
  const fatNoArm = Buffer.alloc(8 + 20);
  fatNoArm.writeUInt32BE(0xcafebabe, 0);
  fatNoArm.writeUInt32BE(1, 4);
  fatNoArm.writeUInt32BE(0x01000007, 8);
  fs.writeFileSync(bunPath, fatNoArm);
  assert.throws(() => verifyBun(bunPath, "darwin"), /arm64 slice/);

  // Universal Mach-O containing arm64 slice passes on darwin.
  const fatWithArm = Buffer.alloc(8 + 40);
  fatWithArm.writeUInt32BE(0xcafebabe, 0);
  fatWithArm.writeUInt32BE(2, 4);
  fatWithArm.writeUInt32BE(0x01000007, 8);
  fatWithArm.writeUInt32BE(0x0100000c, 28);
  fs.writeFileSync(bunPath, fatWithArm);
  assert.doesNotThrow(() => verifyBun(bunPath, "darwin"));

  // Valid arm64 Mach-O passes full afterPack hook.
  fs.writeFileSync(bunPath, makeArm64MachO());
  await pack(ctx);
});

test("splash.html matches the 48px top bar, disables text selection, and exposes status a11y", () => {
  const html = fs.readFileSync(path.join(__dirname, "../splash.html"), "utf8");
  assert.match(html, /body::before\s*\{[^}]*height:\s*48px;/);
  assert.doesNotMatch(html, /height:\s*38px/);
  assert.match(html, /user-select:\s*none;/);
  assert.match(html, /<div\s+role="status">/);
  assert.match(html, /<div\s+class="ring"\s+aria-hidden="true"><\/div>/);
});

// Exercise only the shell callbacks with a fake child, window and media prompt. Never launch Electron.
function shellFixture(options = {}) {
  const { EventEmitter } = require("node:events");
  const { PassThrough } = require("node:stream");
  const app = new EventEmitter();
  let quit = 0;
  const appPaths = {
    logs: "/temporary/Library/Logs/Oak",
    downloads: "/temporary/Downloads",
    userData: "/temporary/UserData",
    ...(options.paths ?? {}),
  };
  let appNameSet = null;
  let aboutPanelOptions = null;
  const commandLineSwitches = [];
  const warnings = [];
  Object.assign(app, {
    name: "Oak",
    commandLine: {
      appendSwitch: (key, value) => {
        commandLineSwitches.push([key, value]);
      },
    },
    setName: (name) => {
      app.name = name;
      appNameSet = name;
    },
    setAboutPanelOptions: (opts) => {
      aboutPanelOptions = opts;
    },
    requestSingleInstanceLock: () => true,
    whenReady: () => new Promise(() => {}),
    getVersion: () => "fixture",
    getPath: (name) => appPaths[name],
    isPackaged: options.isPackaged ?? true,
    quit: () => {
      quit++;
    },
  });
  const errors = [];
  const messageBoxes = [];
  const messageBoxParents = [];
  let messageBoxChoice = options.messageBoxChoice ?? 1;
  const openedExternal = [];
  const createdWindows = [];
  const menus = [];
  const kills = [];
  const execCalls = [];
  const makeChild = () =>
    Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      exitCode: null,
      signalCode: null,
      kill: (sig) => {
        kills.push(sig);
        if (options.killThrows) throw new Error("ESRCH");
        return true;
      },
    });
  const child = makeChild();
  const spawnedChildren = [];
  let logStream = null;
  const logStreams = [];
  const fsMock = {
    mkdirSync() {},
    statSync:
      options.statSync ??
      (() => {
        throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
      }),
    renameSync: options.renameSync ?? (() => {}),
    truncateSync: options.truncateSync ?? (() => {}),
    readFileSync:
      options.readFileSync ??
      (() => {
        throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
      }),
    writeFileSync: options.writeFileSync ?? (() => {}),
    createWriteStream: (file) => {
      child.logPath = file;
      const stream = new PassThrough();
      stream.endedCount = 0;
      const origEnd = stream.end.bind(stream);
      stream.end = (...args) => {
        stream.endedCount++;
        return origEnd(...args);
      };
      logStream = stream;
      logStreams.push(stream);
      return logStream;
    },
  };

  class FakeBrowserWindow extends EventEmitter {
    constructor(opts) {
      super();
      this.opts = opts;
      this.loadedUrls = [];
      this.shown = false;
      this.closed = false;
      this.destroyed = false;
      this.reloaded = 0;
      this.historyCleared = 0;
      this.insertedCss = [];
      this.executedJs = [];
      this.fullScreen = false;
      this.minimized = false;
      this.maximized = false;
      this.backgroundColors = [opts.backgroundColor];
      this.bounds = { x: opts.x ?? 100, y: opts.y ?? 80, width: opts.width, height: opts.height };
      const wc = Object.assign(new EventEmitter(), {
        url: "",
        getURL: () => wc.url,
        insertCSS: (css) => {
          this.insertedCss.push(css);
          return Promise.resolve("css-key");
        },
        executeJavaScript: (js) => {
          this.executedJs.push(js);
          return Promise.resolve();
        },
        clearHistory: () => {
          this.historyCleared++;
        },
        setWindowOpenHandler: (fn) => {
          wc.windowOpenHandler = fn;
        },
      });
      this.webContents = wc;
      createdWindows.push(this);
    }
    show() {
      this.shown = true;
    }
    isVisible() {
      return this.shown && !this.destroyed;
    }
    focus() {}
    restore() {
      this.minimized = false;
    }
    isMinimized() {
      return this.minimized;
    }
    isMaximized() {
      return this.maximized;
    }
    isFullScreen() {
      return this.fullScreen;
    }
    isDestroyed() {
      return this.destroyed;
    }
    setBackgroundColor(c) {
      this.backgroundColors.push(c);
    }
    getBounds() {
      return { ...this.bounds };
    }
    reload() {
      this.reloaded++;
    }
    close() {
      this.closed = true;
      this.emit("close");
      this.destroyed = true;
      this.emit("closed");
    }
    loadURL(u) {
      this.loadedUrls.push(u);
      this.webContents.url = u;
      return Promise.resolve();
    }
    loadFile(f) {
      this.loadedUrls.push(`file://${f}`);
      this.webContents.url = `file://${f}`;
      return Promise.resolve();
    }
  }
  FakeBrowserWindow.getAllWindows = () => createdWindows.filter((w) => !w.destroyed);

  const session = Object.assign(new EventEmitter(), {
    setPermissionRequestHandler(fn) {
      this.request = fn;
    },
    setPermissionCheckHandler(fn) {
      this.check = fn;
    },
    setDevicePermissionHandler(fn) {
      this.deviceCheck = fn;
    },
    setDisplayMediaRequestHandler(fn) {
      this.displayMedia = fn;
    },
  });
  const prompts = [];
  let mediaAccessStatus = options.mediaAccessStatus ?? "granted";
  const procEmitter = new EventEmitter();
  const fakeProcess = Object.assign(procEmitter, {
    platform: options.platform ?? "darwin",
    env: { OAK_DATA_DIR: "/temporary/isolated", OAK_DEV: "1", ...(options.env ?? {}) },
    resourcesPath: "/bundle",
  });
  const fake = {
    electron: {
      app,
      BrowserWindow: FakeBrowserWindow,
      Menu: {
        buildFromTemplate: (template) => {
          const m = {
            template,
            popped: [],
            popup(opts) {
              this.popped.push(opts);
            },
          };
          menus.push(m);
          return m;
        },
        setApplicationMenu: (menu) => {
          menus.applicationMenu = menu;
        },
      },
      nativeTheme: Object.assign(new EventEmitter(), { shouldUseDarkColors: false }),
      screen: {
        getPrimaryDisplay: () =>
          options.primaryDisplay ?? {
            workAreaSize: options.workAreaSize ?? { width: 1440, height: 920 },
            workArea: { x: 0, y: 0, ...(options.workAreaSize ?? { width: 1440, height: 920 }) },
          },
        getAllDisplays: () =>
          options.displays ?? [
            options.primaryDisplay ?? {
              workAreaSize: options.workAreaSize ?? { width: 1440, height: 920 },
              workArea: { x: 0, y: 0, ...(options.workAreaSize ?? { width: 1440, height: 920 }) },
            },
          ],
      },
      session: { defaultSession: session },
      shell: {
        openExternal: (u) => {
          openedExternal.push(u);
          return Promise.resolve();
        },
      },
      dialog: {
        showErrorBox: (title, message) => errors.push([title, message]),
        showMessageBoxSync: (winOrOpts, maybeOpts) => {
          const hasParent = maybeOpts !== undefined;
          const opts = hasParent ? maybeOpts : winOrOpts;
          messageBoxParents.push(hasParent ? winOrOpts : null);
          messageBoxes.push(opts);
          return typeof messageBoxChoice === "function" ? messageBoxChoice(opts) : messageBoxChoice;
        },
      },
      systemPreferences: {
        askForMediaAccess: async (name) => {
          prompts.push(name);
          return true;
        },
        getMediaAccessStatus: () => mediaAccessStatus,
      },
    },
    "node:child_process": {
      spawn: (bin, args, opts) => {
        const proc = spawnedChildren.length === 0 ? child : makeChild();
        Object.assign(proc, { bin, args, opts });
        spawnedChildren.push(proc);
        return proc;
      },
      execFile: (cmd, args, opts, cb) => {
        execCalls.push([cmd, args, opts]);
        if (options.execFile) return options.execFile(cmd, args, opts, cb);
        cb(null, "");
      },
    },
    "node:crypto": require("node:crypto"),
    "node:fs": fsMock,
    "node:net": {},
    "node:os": { homedir: () => "/temporary" },
    "node:path": path,
  };
  const source = fs.readFileSync(path.join(__dirname, "../main.cjs"), "utf8");
  const api = require("node:vm").runInNewContext(
    `${source}\norigin = "http://127.0.0.1:8797"; lockDown(); ({ startServer, stopServer, waitForServer, loginPath, shellPathCommands, createOakWindow, buildMenu, logFile, loadWindowBounds, saveWindowBounds, FRAME_CSS, setBooted: (v) => { booted = v; }, setWaitForServer: (fn) => { waitForServer = fn; }, getState: () => ({ server, serverLog, booted, quitting, quittingFatal, restartingServer, bootToken }) });`,
    {
      URL,
      AbortSignal,
      console: {
        warn: (...args) => warnings.push(args.join(" ")),
      },
      setTimeout: options.setTimeout ?? setTimeout,
      clearTimeout: options.clearTimeout ?? clearTimeout,
      fetch: options.fetch ?? globalThis.fetch,
      process: fakeProcess,
      require: (id) => fake[id],
    },
  );
  return {
    api,
    app,
    nativeTheme: fake.electron.nativeTheme,
    errors,
    warnings,
    commandLineSwitches,
    messageBoxes,
    messageBoxParents,
    setMessageBoxChoice: (v) => {
      messageBoxChoice = v;
    },
    setMediaAccessStatus: (v) => {
      mediaAccessStatus = v;
    },
    openedExternal,
    createdWindows,
    menus,
    kills,
    execCalls,
    prompts,
    session,
    child,
    spawnedChildren,
    fakeProcess,
    getLogStream: () => logStream,
    logStreams,
    getAppNameSet: () => appNameSet,
    getAboutPanelOptions: () => aboutPanelOptions,
    quit: () => quit,
  };
}

test("the packaged shell uses bundled dependencies and keeps custom learner logs separate", () => {
  const { api, child } = shellFixture();
  api.startServer(8797);
  assert.equal(child.bin, "/bundle/bin/bun");
  assert.equal(child.opts.cwd, "/bundle/oak");
  assert.equal(child.opts.env.OAK_DEV, undefined);
  assert.equal(child.opts.env.OAK_DATA_DIR, "/temporary/isolated");
  assert.equal(child.opts.env.OAK_EXIT_ON_STDIN_EOF, "1");
  assert.ok(child.opts.env.OAK_BOOT_TOKEN && child.opts.env.OAK_BOOT_TOKEN.length >= 32);
  assert.deepEqual([...child.opts.stdio], ["pipe", "pipe", "pipe"]);
  assert.ok(child.args.includes("--no-install"));
  assert.ok(child.args.includes("--serve-dist"));
  assert.ok(child.logPath.startsWith("/temporary/isolated/"));
});

test("the shell handles a missing bundled runtime without an unhandled child error", () => {
  const { api, errors, child, quit } = shellFixture();
  api.startServer(8797);
  child.emit("error", new Error("could not start bundled runtime"));
  child.emit("close", -1, null);
  assert.equal(quit(), 1);
  assert.equal(errors.length, 1);
  assert.match(errors[0][1], /could not start bundled runtime/);
});

test("only Oak's loopback page may ask for microphone access, and video is never granted", async () => {
  const { session, prompts, setMediaAccessStatus } = shellFixture();
  const here = "http://127.0.0.1:8797";
  const request = (requestingUrl, mediaTypes) =>
    new Promise((resolve) => session.request(null, "media", resolve, { requestingUrl, mediaTypes }));
  assert.equal(await request(`${here}/lesson`, ["audio"]), true);
  assert.equal(await request(`${here}/lesson`, ["video"]), false);
  assert.equal(await request(`${here}/lesson`, ["audio", "video"]), false);
  assert.equal(await request(`${here}/lesson`, []), false);
  assert.equal(await request(`${here}0/lesson`, ["audio"]), false);
  assert.equal(session.check(null, "media", here, { mediaType: "video" }), false);
  assert.equal(session.check(null, "media", here, {}), false);
  assert.equal(session.check(null, "media", here, { mediaType: "audio" }), true);
  setMediaAccessStatus("denied");
  assert.equal(session.check(null, "media", here, { mediaType: "audio" }), false);
  setMediaAccessStatus("restricted");
  assert.equal(session.check(null, "media", here, { mediaType: "audio" }), false);
  assert.equal(session.deviceCheck(), false);
  let displayResult = null;
  session.displayMedia({}, (res) => {
    displayResult = res;
  });
  assert.deepEqual({ ...displayResult }, {});
  assert.deepEqual(prompts, ["microphone"]);
});

test("will-prevent-unload prompts on unsaved changes and before-quit does not kill the server", () => {
  const { api, app, child, kills, messageBoxes, setMessageBoxChoice, quit } = shellFixture();
  api.startServer(8797);
  const w = api.createOakWindow();

  // Clicking "Stay" (1) keeps beforeunload active; before-quit must NOT kill the server.
  setMessageBoxChoice(1);
  const stayEv = {
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  app.emit("before-quit", { preventDefault() {} });
  w.webContents.emit("will-prevent-unload", stayEv);
  assert.equal(stayEv.prevented, false);
  assert.equal(messageBoxes.length, 1);
  assert.deepEqual([...messageBoxes[0].buttons], ["Leave", "Stay"]);
  assert.deepEqual(kills, []);
  assert.equal(api.getState().quitting, false);

  // Clicking "Leave" (0) overrides beforeunload so the window closes, and will-quit shuts down the server idempotently.
  setMessageBoxChoice(0);
  const leaveEv = {
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  w.webContents.emit("will-prevent-unload", leaveEv);
  assert.equal(leaveEv.prevented, true);

  const willQuitEv1 = {
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  app.emit("will-quit", willQuitEv1);
  assert.equal(willQuitEv1.prevented, true);
  assert.deepEqual(kills, ["SIGTERM"]);

  // A duplicate will-quit while stopping must not send a second SIGTERM.
  const willQuitEv2 = {
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  app.emit("will-quit", willQuitEv2);
  assert.equal(willQuitEv2.prevented, true);
  assert.deepEqual(kills, ["SIGTERM"]);

  child.exitCode = 0;
  child.emit("exit", 0, null);
  assert.equal(quit(), 1);
  assert.equal(api.getState().server, null);
});

test("setWindowOpenHandler opens internal Oak URLs in a guarded window and external URLs in the browser", () => {
  const { api, createdWindows, openedExternal } = shellFixture();
  const w = api.createOakWindow();
  const resInternal = w.webContents.windowOpenHandler({
    url: "http://127.0.0.1:8797/learn/U01.L01?from=today",
  });
  assert.equal(resInternal.action, "deny");
  assert.equal(createdWindows.length, 2);
  assert.deepEqual(createdWindows[1].loadedUrls, ["http://127.0.0.1:8797/learn/U01.L01?from=today"]);
  assert.equal(typeof createdWindows[1].webContents.windowOpenHandler, "function");

  const resExternal = w.webContents.windowOpenHandler({ url: "https://example.com/docs" });
  assert.equal(resExternal.action, "deny");
  assert.deepEqual(openedExternal, ["https://example.com/docs"]);

  const resBad = w.webContents.windowOpenHandler({ url: "file:///etc/passwd" });
  assert.equal(resBad.action, "deny");
  assert.deepEqual(openedExternal, ["https://example.com/docs"]);
});

test("will-redirect, will-frame-navigate, and will-attach-webview enforce navigation boundaries", () => {
  const { EventEmitter } = require("node:events");
  const { api, app, openedExternal } = shellFixture();
  const w = api.createOakWindow();

  const redirOk = {
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  w.webContents.emit("will-redirect", redirOk, "http://127.0.0.1:8797/today");
  assert.equal(redirOk.prevented, false);

  const redirExt = {
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  w.webContents.emit("will-redirect", redirExt, "https://evil.example/phish");
  assert.equal(redirExt.prevented, true);
  assert.deepEqual(openedExternal, ["https://evil.example/phish"]);

  const checkFrame = (url) => {
    const details = {
      url,
      prevented: false,
      preventDefault() {
        this.prevented = true;
      },
    };
    w.webContents.emit("will-frame-navigate", details);
    return details.prevented;
  };
  assert.equal(checkFrame("http://127.0.0.1:8797/offline-render.html"), false);
  assert.equal(checkFrame("about:blank"), false);
  assert.equal(checkFrame("blob:http://127.0.0.1:8797/abc-123"), false);
  assert.equal(checkFrame("https://evil.example/frame"), true);
  assert.equal(checkFrame("blob:https://evil.example/abc-123"), true);

  const childWc = new EventEmitter();
  app.emit("web-contents-created", {}, childWc);
  const attachEv = {
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  childWc.emit("will-attach-webview", attachEv);
  assert.equal(attachEv.prevented, true);
});

test("serverLog.on('error') unpipes streams and handles repeated errors without crashing", () => {
  const { api, child, errors, getLogStream } = shellFixture();
  api.startServer(8797);
  const stream = getLogStream();
  let unpiped = 0;
  const origStdoutUnpipe = child.stdout.unpipe.bind(child.stdout);
  child.stdout.unpipe = (dest) => {
    unpiped++;
    return origStdoutUnpipe(dest);
  };
  stream.emit("error", new Error("ENOSPC"));
  stream.emit("error", new Error("ENOSPC again"));
  assert.ok(unpiped >= 1);
  assert.equal(child.stdout.listenerCount("data"), 0);
  assert.equal(errors.length, 1);
  assert.match(errors[0][1], /ENOSPC/);
});

test("logFile resolves relative OAK_DATA_DIR and startServer rotates logs larger than 5 MB", () => {
  const renamed = [];
  const { api, child } = shellFixture({
    env: { OAK_DATA_DIR: "./relative-oak-data" },
    statSync: () => ({ size: 6 * 1024 * 1024 }),
    renameSync: (from, to) => renamed.push([from, to]),
  });
  api.startServer(8797);
  const expectedLog = path.join(path.resolve("./relative-oak-data"), "logs", "server.log");
  assert.equal(child.logPath, expectedLog);
  assert.deepEqual(renamed, [[expectedLog, `${expectedLog}.1`]]);
});

test("SIGINT triggers idempotent fatal teardown and non-darwin skips macOS TCC prompt", async () => {
  const { api, child, fakeProcess, kills, quit, session, prompts } = shellFixture({ platform: "linux" });
  api.startServer(8797);
  const w = api.createOakWindow();

  const req = await new Promise((resolve) =>
    session.request(null, "media", resolve, {
      requestingUrl: "http://127.0.0.1:8797/lesson",
      mediaTypes: ["audio"],
    }),
  );
  assert.equal(req, true);
  assert.deepEqual(prompts, []);

  fakeProcess.emit("SIGINT");
  fakeProcess.emit("SIGINT");
  assert.deepEqual(kills, ["SIGTERM"]);
  // Fatal shutdown bypasses unsaved-changes dialog.
  const unloadEv = {
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  w.webContents.emit("will-prevent-unload", unloadEv);
  assert.equal(unloadEv.prevented, true);

  child.exitCode = 0;
  child.emit("exit", 0, null);
  assert.equal(quit(), 1);
});

test("loginPath handles fish shell and colon-delimited output asynchronously", async () => {
  const { api, execCalls } = shellFixture({
    env: { SHELL: "/opt/homebrew/bin/fish", PATH: "/usr/bin" },
    execFile: (cmd, args, _opts, cb) => {
      if (cmd === "/opt/homebrew/bin/fish") {
        assert.equal(args[0], "-lc");
        assert.match(args[1], /string join : \$PATH/);
        cb(null, "welcome\n__OAKPATH__/opt/homebrew/bin:/custom/bin:  :/bad\nline__OAKPATH__\n");
        return;
      }
      cb(new Error("unexpected fallback"));
    },
  });
  const resolved = await api.loginPath();
  assert.equal(execCalls.length, 1);
  assert.ok(resolved.split(":").includes("/custom/bin"));
  assert.ok(resolved.split(":").includes("/opt/homebrew/bin"));
  assert.ok(!resolved.includes("\n"));
});

test("waitForServer sends X-Oak: 1 and requires a matching X-Oak-Boot header", async () => {
  let calls = 0;
  const seenHeaders = [];
  const { api } = shellFixture({
    fetch: async (_url, init) => {
      calls++;
      seenHeaders.push(init.headers);
      if (calls === 1) {
        // Wrong/foreign server without X-Oak-Boot
        return new Response("ok", { status: 200 });
      }
      if (calls === 2) {
        // Wrong boot token
        return new Response("ok", { status: 200, headers: { "x-oak-boot": "wrong-token" } });
      }
      return new Response('{"ok":true}', { status: 200, headers: { "x-oak-boot": "expected-token" } });
    },
  });
  api.startServer(8797, "/usr/bin", "expected-token");
  await api.waitForServer("http://127.0.0.1:8797/api/health", "expected-token", 5000);
  assert.equal(calls, 3);
  assert.equal(seenHeaders[0]["x-oak"], "1");
});

test("buildMenu omits Help/electronjs.org and hides DevTools in packaged builds unless OAK_DEVTOOLS=1", () => {
  const packaged = shellFixture({ isPackaged: true });
  const m1 = packaged.api.buildMenu();
  const labels1 = m1.template.map((item) => item.label);
  assert.ok(!labels1.includes("Help"));
  const view1 = m1.template.find((item) => item.label === "View");
  assert.ok(!view1.submenu.some((i) => i.role === "toggleDevTools"));

  const withDevTools = shellFixture({ isPackaged: true, env: { OAK_DEVTOOLS: "1" } });
  const m2 = withDevTools.api.buildMenu();
  const view2 = m2.template.find((item) => item.label === "View");
  assert.ok(view2.submenu.some((i) => i.role === "toggleDevTools"));
});

test("will-download sanitizes filenames and did-fail-load gates on booted and visible parent", () => {
  const { api, session, messageBoxes, messageBoxParents, setMessageBoxChoice } = shellFixture();
  setMessageBoxChoice(0);
  const w = api.createOakWindow();
  const resolveDownload = (filename) => {
    let saveOpts = null;
    session.emit(
      "will-download",
      {},
      {
        getFilename: () => filename,
        setSaveDialogOptions: (opts) => {
          saveOpts = opts;
        },
      },
    );
    return saveOpts.defaultPath;
  };
  assert.equal(resolveDownload("../export.wav"), "/temporary/Downloads/export.wav");
  assert.equal(resolveDownload(".."), "/temporary/Downloads/download");
  assert.equal(resolveDownload("."), "/temporary/Downloads/download");
  assert.equal(resolveDownload(""), "/temporary/Downloads/download");
  assert.equal(resolveDownload("..\\..\\evil.exe"), "/temporary/Downloads/evil.exe");
  assert.equal(resolveDownload("..\\.."), "/temporary/Downloads/download");

  // Before booted, startup did-fail-load does not open a duplicate recovery dialog.
  w.webContents.emit("did-fail-load", {}, -102, "ERR_CONNECTION_REFUSED", "http://127.0.0.1:8797/", true);
  assert.equal(messageBoxes.length, 0);

  api.setBooted(true);
  w.webContents.emit("did-fail-load", {}, -3, "ERR_ABORTED", "http://127.0.0.1:8797/", true);
  assert.equal(messageBoxes.length, 0);

  // Hidden window is not passed as parent sheet.
  w.webContents.emit("did-fail-load", {}, -102, "ERR_CONNECTION_REFUSED", "http://127.0.0.1:8797/", true);
  assert.equal(messageBoxes.length, 1);
  assert.equal(messageBoxParents[0], null);

  // Visible window is passed as parent sheet.
  w.show();
  w.webContents.emit("did-fail-load", {}, -102, "ERR_CONNECTION_REFUSED", "http://127.0.0.1:8797/", true);
  assert.equal(messageBoxes.length, 2);
  assert.equal(messageBoxParents[1], w);
});

test("loginPath trims SHELL, falls back -ilc -> -lc on /bin/zsh, avoids tcsh -l, and closes stdin", async () => {
  let stdinEnded = 0;
  const zshFallback = shellFixture({
    env: { SHELL: "   ", PATH: "/usr/bin" },
    execFile: (cmd, args, _opts, cb) => {
      if (cmd === "/bin/zsh" && args[0] === "-ilc") {
        cb(new Error("broken zshrc"));
      } else if (cmd === "/bin/zsh" && args[0] === "-lc") {
        cb(null, "__OAKPATH__/opt/custom/bin:/usr/bin__OAKPATH__");
      } else {
        cb(new Error("unexpected call"));
      }
      return {
        stdin: {
          end: () => {
            stdinEnded++;
          },
        },
      };
    },
  });
  const resolvedZsh = await zshFallback.api.loginPath();
  assert.equal(zshFallback.execCalls.length, 2);
  assert.deepEqual(
    zshFallback.execCalls.map((c) => [c[0], c[1][0]]),
    [
      ["/bin/zsh", "-ilc"],
      ["/bin/zsh", "-lc"],
    ],
  );
  assert.equal(stdinEnded, 2);
  assert.ok(resolvedZsh.split(":").includes("/opt/custom/bin"));

  const tcsh = shellFixture({
    env: { SHELL: "/bin/tcsh", PATH: "/usr/bin" },
    execFile: (cmd, args, _opts, cb) => {
      if (cmd === "/bin/tcsh") {
        assert.ok(!args.includes("-l"), "tcsh must not receive -l");
        assert.equal(args[0], "-c");
        cb(null, "__OAKPATH__/opt/tcsh/bin:/usr/bin__OAKPATH__");
        return;
      }
      cb(new Error("unexpected fallback"));
    },
  });
  const resolvedTcsh = await tcsh.api.loginPath();
  assert.equal(tcsh.execCalls.length, 1);
  assert.ok(resolvedTcsh.split(":").includes("/opt/tcsh/bin"));
});

test("will-frame-navigate skips main frame and subframe will-redirect stays silent", () => {
  const { api, openedExternal } = shellFixture();
  const w = api.createOakWindow();

  const mainFrameDetails = {
    url: "https://strudel.cc/",
    isMainFrame: true,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  w.webContents.emit("will-frame-navigate", mainFrameDetails);
  assert.equal(mainFrameDetails.prevented, false);

  const subFrameDetails = {
    url: "https://evil.example/embed",
    isMainFrame: false,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  w.webContents.emit("will-frame-navigate", subFrameDetails);
  assert.equal(subFrameDetails.prevented, true);

  // Subframe redirect prevents silently without launching external browser.
  const subRedir = {
    isMainFrame: false,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  w.webContents.emit("will-redirect", subRedir, "https://evil.example/sub-redir");
  assert.equal(subRedir.prevented, true);
  assert.deepEqual(openedExternal, []);

  // Main-frame redirect opens external browser.
  const mainRedir = {
    isMainFrame: true,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  w.webContents.emit("will-redirect", mainRedir, "https://strudel.cc/");
  assert.equal(mainRedir.prevented, true);
  assert.deepEqual(openedExternal, ["https://strudel.cc/"]);
});

test("FRAME_CSS is darwin-only and scopes all traffic-light rules to non-fullscreen", () => {
  const mac = shellFixture({ platform: "darwin" });
  const mw = mac.api.createOakWindow();
  mw.webContents.url = "http://127.0.0.1:8797/";
  mw.webContents.emit("dom-ready");
  assert.equal(mw.insertedCss.length, 1);
  const css = mac.api.FRAME_CSS;
  assert.match(css, /:root:not\(\[data-oak-fullscreen\]\)\s+\[data-oak-chrome="focus"\]/);
  assert.match(css, /:root:not\(\[data-oak-fullscreen\]\)\s+\[data-oak-chrome="shell"\]/);
  assert.match(
    css,
    /:root:not\(\[data-oak-fullscreen\]\)\s+\[data-oak-brand\]\s+img\s*\{\s*display:\s*none;/,
  );
  assert.match(css, /:root:not\(\[data-oak-fullscreen\]\)\s+\[data-oak-brand="wide"\]/);
  assert.match(css, /:root:not\(\[data-oak-fullscreen\]\)\s+#root a\[href="#main"\]/);

  const linux = shellFixture({ platform: "linux" });
  const lw = linux.api.createOakWindow();
  lw.webContents.url = "http://127.0.0.1:8797/";
  lw.webContents.emit("dom-ready");
  assert.equal(lw.insertedCss.length, 0);
});

test("multi-monitor loadWindowBounds clamps to matched display and top/bottom titlebar edges, and debounced save skips maximized", async () => {
  const primary = {
    workArea: { x: 0, y: 25, width: 1440, height: 875 },
    workAreaSize: { width: 1440, height: 875 },
  };
  const external = {
    workArea: { x: 1440, y: 0, width: 2560, height: 1400 },
    workAreaSize: { width: 2560, height: 1400 },
  };

  // Window saved on larger external monitor keeps its size instead of clamping to primary.
  const onExternal = shellFixture({
    primaryDisplay: primary,
    displays: [primary, external],
    readFileSync: () => JSON.stringify({ x: 1500, y: 50, width: 2000, height: 1200 }),
  });
  const extBounds = onExternal.api.loadWindowBounds();
  assert.equal(extBounds.width, 2000);
  assert.equal(extBounds.height, 1200);
  assert.equal(extBounds.x, 1500);
  assert.equal(extBounds.y, 50);

  // Saved y above menu bar clamps to wa.y (25); saved y near bottom clamps to wa.y + wa.height - 48 (852).
  const topClipped = shellFixture({
    primaryDisplay: primary,
    displays: [primary],
    readFileSync: () => JSON.stringify({ x: 100, y: -30, width: 1000, height: 700 }),
  });
  assert.equal(topClipped.api.loadWindowBounds().y, 25);

  const bottomClipped = shellFixture({
    primaryDisplay: primary,
    displays: [primary],
    readFileSync: () => JSON.stringify({ x: 100, y: 890, width: 1000, height: 700 }),
  });
  assert.equal(bottomClipped.api.loadWindowBounds().y, 852);

  // Disconnected external monitor falls back to primary with no x/y.
  const disconnected = shellFixture({
    primaryDisplay: primary,
    displays: [primary],
    readFileSync: () => JSON.stringify({ x: 5000, y: 100, width: 2000, height: 1200 }),
  });
  const discBounds = disconnected.api.loadWindowBounds();
  assert.equal(discBounds.width, 1440);
  assert.equal(discBounds.height, 875);
  assert.equal(discBounds.x, undefined);
  assert.equal(discBounds.y, undefined);

  // isPrimary applies saved x/y even when initialUrl is provided (e.g. activate recreate).
  const recreated = onExternal.api.createOakWindow("http://127.0.0.1:8797/");
  assert.equal(recreated.opts.x, 1500);
  assert.equal(recreated.opts.y, 50);

  // Debounced resize/move saves bounds, and skips when maximized.
  const writes = [];
  const saver = shellFixture({
    writeFileSync: (f, data) => writes.push([f, JSON.parse(data)]),
  });
  const sw = saver.api.createOakWindow();
  sw.bounds = { x: 120, y: 90, width: 1100, height: 760 };
  sw.emit("move");
  sw.emit("resize");
  await new Promise((r) => setTimeout(r, 320));
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0][1], { x: 120, y: 90, width: 1100, height: 760 });

  sw.maximized = true;
  sw.bounds = { x: 0, y: 25, width: 1440, height: 875 };
  saver.api.saveWindowBounds(sw);
  assert.equal(writes.length, 1);
});

test("mid-session server crash offers restart, keep-open, and quit without destroying drafts", async () => {
  // 1) "Restart server" (0): respawns Bun on the same port with a fresh bootToken and polls ?ready=1.
  const seenUrls = [];
  const restart = shellFixture({
    messageBoxChoice: 0,
    fetch: async (url) => {
      seenUrls.push(url);
      return new Response('{"ok":true}', {
        status: 200,
        headers: { "x-oak-boot": restart.api.getState().bootToken },
      });
    },
  });
  restart.api.startServer(8797, "/usr/bin", "first-token");
  const w1 = restart.api.createOakWindow();
  w1.show();
  restart.api.setBooted(true);
  restart.child.emit("exit", 1, null);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(restart.messageBoxes.length, 1);
  assert.deepEqual([...restart.messageBoxes[0].buttons], ["Restart server", "Keep window open", "Quit"]);
  assert.equal(restart.spawnedChildren.length, 2);
  assert.equal(restart.spawnedChildren[1].opts.env.OAK_PORT, "8797");
  assert.notEqual(restart.spawnedChildren[1].opts.env.OAK_BOOT_TOKEN, "first-token");
  assert.equal(seenUrls[0], "http://127.0.0.1:8797/api/health?ready=1");
  assert.equal(restart.quit(), 0);
  assert.equal(w1.closed, false);

  // 2) "Keep window open" (1): leaves window open and does not quit.
  const keep = shellFixture({ messageBoxChoice: 1 });
  keep.api.startServer(8797, "/usr/bin", "tok-keep");
  keep.api.createOakWindow();
  keep.api.setBooted(true);
  keep.child.emit("exit", 1, null);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(keep.quit(), 0);
  assert.equal(keep.spawnedChildren.length, 1);

  // 3) "Quit" (2): marks quittingFatal and quits.
  const quitCase = shellFixture({ messageBoxChoice: 2 });
  quitCase.api.startServer(8797, "/usr/bin", "tok-quit");
  quitCase.api.createOakWindow();
  quitCase.api.setBooted(true);
  quitCase.child.emit("exit", 1, null);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(quitCase.api.getState().quittingFatal, true);
  assert.equal(quitCase.quit(), 1);
});

test("nativeTheme updates window backgrounds, crash reload preserves current route, and app/History menu work", () => {
  const { api, nativeTheme, getAppNameSet, getAboutPanelOptions, setMessageBoxChoice } = shellFixture();
  assert.equal(getAppNameSet(), "Oak");
  assert.equal(getAboutPanelOptions().applicationName, "Oak");
  assert.equal(getAboutPanelOptions().copyright, "Copyright © 2026 Filipe Lima");

  const w = api.createOakWindow();
  assert.equal(w.backgroundColors.at(-1), "#f4f4f2");
  nativeTheme.shouldUseDarkColors = true;
  nativeTheme.emit("updated");
  assert.equal(w.backgroundColors.at(-1), "#0e0e10");

  // Reload on render-process-gone and unresponsive stays on current Oak route.
  w.webContents.url = "http://127.0.0.1:8797/learn/U01.L01";
  setMessageBoxChoice(0);
  w.webContents.emit("render-process-gone", {}, { reason: "crashed" });
  assert.equal(w.loadedUrls.at(-1), "http://127.0.0.1:8797/learn/U01.L01");

  setMessageBoxChoice(1);
  w.emit("unresponsive");
  assert.equal(w.loadedUrls.at(-1), "http://127.0.0.1:8797/learn/U01.L01");

  // History menu has Back/Forward with no accelerators and invokes navigationHistory (with legacy fallback).
  const menu = api.buildMenu();
  const history = menu.template.find((m) => m.label === "History");
  assert.ok(history);
  const back = history.submenu.find((i) => i.label === "Back");
  const forward = history.submenu.find((i) => i.label === "Forward");
  assert.equal(back.accelerator, undefined);
  assert.equal(forward.accelerator, undefined);
  const navCalls = [];
  back.click(
    {},
    { webContents: { navigationHistory: { canGoBack: () => true, goBack: () => navCalls.push("nh-back") } } },
  );
  forward.click(
    {},
    {
      webContents: {
        navigationHistory: { canGoForward: () => true, goForward: () => navCalls.push("nh-fwd") },
      },
    },
  );
  back.click({}, { webContents: { canGoBack: () => true, goBack: () => navCalls.push("legacy-back") } });
  forward.click(
    {},
    { webContents: { canGoForward: () => true, goForward: () => navCalls.push("legacy-fwd") } },
  );
  assert.deepEqual(navCalls, ["nh-back", "nh-fwd", "legacy-back", "legacy-fwd"]);
});

test("stopServer queues multiple callbacks and finishes via post-SIGKILL failsafe if exit never fires", () => {
  // 1) Multiple callers during shutdown all receive their callback.
  const q = shellFixture();
  q.api.startServer(8797);
  const fired = [];
  q.api.stopServer(() => fired.push("first"));
  q.api.stopServer(() => fired.push("second"));
  assert.deepEqual(q.kills, ["SIGTERM"]);
  q.child.exitCode = 0;
  q.child.emit("exit", 0, null);
  assert.deepEqual(fired, ["first", "second"]);

  // 2) If process never emits exit even after SIGKILL, the 1s failsafe finishes cleanly.
  const timers = [];
  const f = shellFixture({
    setTimeout: (fn, delay) => {
      const entry = { fn, delay, cleared: false };
      timers.push(entry);
      return entry;
    },
    clearTimeout: (entry) => {
      if (entry) entry.cleared = true;
    },
  });
  f.api.startServer(8797);
  let stopped = 0;
  f.api.stopServer(() => {
    stopped++;
  });
  assert.deepEqual(f.kills, ["SIGTERM"]);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].delay, 4000);
  timers[0].fn(); // fires SIGKILL and schedules 1s failsafe
  assert.deepEqual(f.kills, ["SIGTERM", "SIGKILL"]);
  assert.equal(timers.length, 2);
  assert.equal(timers[1].delay, 1000);
  assert.equal(stopped, 0);
  timers[1].fn(); // failsafe resolves
  assert.equal(stopped, 1);
  assert.equal(f.api.getState().server, null);
});

function installFixture(t) {
  const { root, file } = sandbox(t);
  const local = (p) => path.join(root, p);
  const text = (p) => fs.readFileSync(local(p), "utf8");
  file("previous/Oak.app/version", "before");
  file("built/Oak.app/version", "after");
  for (const p of ["oak.db", "oak.db-wal", "audio/take", "album/track", "secrets/local"])
    file(`learner/${p}`, p);
  file("profile/Preferences", "preferences");
  const opts = {
    source: local("built/Oak.app"),
    destination: local("previous/Oak.app"),
    backupParent: local("backup"),
    data: new Map([
      ["data", local("learner")],
      ["profile", local("profile")],
    ]),
    idle: () => {},
    verify: (dir) => assert.equal(fs.readFileSync(path.join(dir, "version"), "utf8"), "after"),
  };
  return { opts, text };
}

test("local replacement saves the old bundle, database journals, recordings and preferences privately", (t) => {
  const { opts, text } = installFixture(t);
  const backup = require("./install.cjs").replaceBundle(opts);
  assert.equal(fs.statSync(backup).mode & 0o077, 0);
  assert.equal(fs.readFileSync(path.join(backup, "Oak.app/version"), "utf8"), "before");
  for (const p of ["oak.db", "oak.db-wal", "audio/take", "album/track", "secrets/local"]) {
    assert.equal(fs.readFileSync(path.join(backup, "data", p), "utf8"), p);
    assert.equal(text(`learner/${p}`), p);
  }
  assert.equal(fs.readFileSync(path.join(backup, "profile/Preferences"), "utf8"), "preferences");
  assert.equal(text("previous/Oak.app/version"), "after");
});

test("local replacement skips Unix domain sockets (e.g. SingletonSocket) during backup verification", async (t) => {
  const net = require("node:net");
  const { opts, text } = installFixture(t);
  const sockPath = path.join(opts.data.get("profile"), "SingletonSocket");
  const srv = net.createServer();
  await new Promise((resolve, reject) => {
    srv.once("error", reject);
    srv.listen(sockPath, resolve);
  });
  t.after(() => srv.close());
  // Simulate a copy tool (like ditto or filtered cp) that copies regular files and skips sockets.
  const copy = (from, to) => {
    fs.cpSync(from, to, {
      recursive: true,
      filter: (src) => !fs.lstatSync(src).isSocket(),
    });
  };
  const backup = require("./install.cjs").replaceBundle({ ...opts, copy });
  assert.equal(fs.readFileSync(path.join(backup, "profile/Preferences"), "utf8"), "preferences");
  assert.equal(text("previous/Oak.app/version"), "after");
});

test("incomplete backups block replacement, including same-size corruption", (t) => {
  const { opts, text } = installFixture(t);
  const copy = (from, to) => {
    fs.cpSync(from, to, { recursive: true });
    if (path.basename(to) === "data") fs.writeFileSync(path.join(to, "oak.db"), "broken");
  };
  assert.throws(() => require("./install.cjs").replaceBundle({ ...opts, copy }), /backup mismatch/i);
  assert.equal(text("previous/Oak.app/version"), "before");
  assert.equal(text("learner/oak.db"), "oak.db");
});

test("an interrupted candidate copy or a failed final check leaves the old app in place", (t) => {
  const { opts, text } = installFixture(t);
  const { replaceBundle } = require("./install.cjs");
  const copy = () => {
    throw Error("disk full");
  };
  assert.throws(() => replaceBundle({ ...opts, copy }), /disk full/);
  assert.equal(text("previous/Oak.app/version"), "before");
  const verify = (p) => {
    if (p === opts.destination) throw Error("candidate failed");
    opts.verify(p);
  };
  assert.throws(() => replaceBundle({ ...opts, verify }), /candidate failed/);
  assert.equal(text("previous/Oak.app/version"), "before");
  assert.equal(text("learner/audio/take"), "audio/take");
});

test("if Oak reopens during a backup, the old bundle is left in place", (t) => {
  const { opts, text } = installFixture(t);
  let checked = false;
  const idle = () => {
    if (checked) throw Error("busy");
    checked = true;
  };
  assert.throws(() => require("./install.cjs").replaceBundle({ ...opts, idle }), /busy/);
  assert.equal(text("previous/Oak.app/version"), "before");
});

test("install.cjs deduplicates trailing-slash OAK_DATA_DIR and safely restores previous if destination is absent", (t) => {
  const { resolveCustomDataDir, replaceBundle } = require("./install.cjs");
  assert.equal(resolveCustomDataDir("/Users/alice/.oak/", "/Users/alice/.oak"), null);
  assert.equal(resolveCustomDataDir("/Users/alice/.oak/./", "/Users/alice/.oak"), null);
  assert.equal(resolveCustomDataDir("/Users/alice/custom/", "/Users/alice/.oak"), "/Users/alice/custom");
  assert.throws(() => resolveCustomDataDir("./relative", "/Users/alice/.oak"), /must be absolute/);

  // Even if destination disappears during verify (so destination doesn't exist when rolling back),
  // previous is still restored without throwing ENOENT on destination -> staged.
  const { opts, text } = installFixture(t);
  const verify = (p) => {
    if (p === opts.destination) {
      fs.rmSync(opts.destination, { recursive: true, force: true });
      throw Error("destination vanished");
    }
    opts.verify(p);
  };
  assert.throws(() => replaceBundle({ ...opts, verify }), /destination vanished/);
  assert.equal(text("previous/Oak.app/version"), "before");
});

test("loginPath uses valid Nushell string interpolation without bash $() syntax", async () => {
  const { api, execCalls } = shellFixture({
    env: { SHELL: "/opt/homebrew/bin/nu", PATH: "/usr/bin" },
    execFile: (cmd, args, _opts, cb) => {
      if (cmd === "/opt/homebrew/bin/nu") {
        assert.deepEqual([...args.slice(0, 2)], ["-l", "-c"]);
        assert.match(args[2], /print \$"__OAKPATH__\(\/usr\/bin\/printenv PATH \| str trim\)__OAKPATH__"/);
        assert.doesNotMatch(args[2], /\$\(/);
        cb(null, "__OAKPATH__/opt/nu/bin:/usr/bin__OAKPATH__\n");
        return;
      }
      cb(new Error("unexpected fallback"));
    },
  });
  const resolved = await api.loginPath();
  assert.equal(execCalls.length, 1);
  assert.ok(resolved.split(":").includes("/opt/nu/bin"));
});

test("macOS window-all-closed keeps app alive while booted with server, and second-instance recreates closed window", () => {
  // 1) macOS booted with active server: closing last window keeps app & server alive; second-instance/activate recreates window.
  const mac = shellFixture({ platform: "darwin" });
  mac.api.startServer(8797);
  const w1 = mac.api.createOakWindow("http://127.0.0.1:8797/");
  mac.api.setBooted(true);
  w1.close();
  mac.app.emit("window-all-closed");
  assert.equal(mac.quit(), 0);
  assert.equal(mac.createdWindows.length, 1);

  mac.app.emit("second-instance");
  assert.equal(mac.createdWindows.length, 2);
  assert.deepEqual(mac.createdWindows[1].loadedUrls, ["http://127.0.0.1:8797/"]);

  mac.createdWindows[1].close();
  mac.app.emit("activate");
  assert.equal(mac.createdWindows.length, 3);
  assert.deepEqual(mac.createdWindows[2].loadedUrls, ["http://127.0.0.1:8797/"]);

  // 2) macOS before booted (splash closed): quits cleanly.
  const splash = shellFixture({ platform: "darwin" });
  splash.api.startServer(8797);
  splash.api.createOakWindow();
  splash.app.emit("window-all-closed");
  assert.equal(splash.quit(), 1);

  // 3) macOS after dead server ("Keep window open"): closing last window quits cleanly.
  const dead = shellFixture({ platform: "darwin", messageBoxChoice: 1 });
  dead.api.startServer(8797);
  const dw = dead.api.createOakWindow("http://127.0.0.1:8797/");
  dead.api.setBooted(true);
  dead.child.emit("exit", 1, null);
  dw.close();
  dead.app.emit("window-all-closed");
  assert.equal(dead.quit(), 1);

  // 4) Non-darwin quits on window-all-closed even when booted with active server.
  const linux = shellFixture({ platform: "linux" });
  linux.api.startServer(8797);
  const lw = linux.api.createOakWindow("http://127.0.0.1:8797/");
  linux.api.setBooted(true);
  lw.close();
  linux.app.emit("window-all-closed");
  assert.equal(linux.quit(), 1);
});

test("mid-session crash closes old log FD, reaps hung restart child cleanly, and booted logStream error is non-fatal", async () => {
  // 1) Crash exit closes logStream immediately; restarting closes any prior logStream before opening a new one;
  //    if waitForServer fails while restart child is still running, stopServer reaps the hung child without duplicate dialogs.
  const hung = shellFixture({ messageBoxChoice: 0 });
  hung.api.startServer(8797, "/usr/bin", "tok-1");
  const w = hung.api.createOakWindow("http://127.0.0.1:8797/");
  w.show();
  hung.api.setBooted(true);
  const firstStream = hung.logStreams[0];

  hung.api.setWaitForServer(async () => {
    const restartedChild = hung.spawnedChildren[1];
    assert.ok(restartedChild, "expected restart child to be spawned");
    // Simulate a hung Bun process that only exits when stopServer sends SIGTERM.
    const origKill = restartedChild.kill;
    restartedChild.kill = (sig) => {
      const res = origKill(sig);
      restartedChild.exitCode = 0;
      restartedChild.emit("exit", 0, sig);
      return res;
    };
    throw new Error("the server did not start in time");
  });

  // First dialog chooses "Restart server" (0), failure dialog chooses "Keep window open" (0).
  hung.child.emit("exit", 1, null);
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(firstStream.endedCount, 1);
  assert.equal(hung.logStreams.length, 2);
  assert.equal(hung.logStreams[1].endedCount, 1);
  assert.deepEqual(hung.kills, ["SIGTERM"]);
  assert.equal(hung.api.getState().server, null);
  assert.equal(hung.api.getState().serverLog, null);
  assert.equal(hung.api.getState().restartingServer, false);
  // Exactly 2 dialogs: initial crash + restart failure (no duplicate crash dialog from reaped child).
  assert.equal(hung.messageBoxes.length, 2);
  assert.equal(hung.quit(), 0);

  // 2) After boot with an open window, logStream error unpipes + closes log and warns non-fatally without quitting.
  const live = shellFixture();
  live.api.startServer(8797);
  live.api.createOakWindow("http://127.0.0.1:8797/");
  live.api.setBooted(true);
  const stream = live.getLogStream();
  stream.emit("error", new Error("ENOSPC"));
  stream.emit("error", new Error("ENOSPC again"));
  assert.equal(stream.endedCount, 1);
  assert.equal(live.api.getState().serverLog, null);
  assert.equal(live.errors.length, 0);
  assert.equal(live.quit(), 0);
  assert.equal(live.warnings.length, 1);
  assert.match(live.warnings[0], /ENOSPC/);
});

test("autoplay policy, darwin-only hidden titlebar, unshifted Cmd+= zoomIn, and macOS entitlements are configured", () => {
  const mac = shellFixture({ platform: "darwin" });
  assert.deepEqual(mac.commandLineSwitches, [["autoplay-policy", "no-user-gesture-required"]]);
  const mw = mac.api.createOakWindow();
  assert.equal(mw.opts.titleBarStyle, "hidden");
  assert.deepEqual({ ...mw.opts.trafficLightPosition }, { x: 14, y: 17 });

  const linux = shellFixture({ platform: "linux" });
  const lw = linux.api.createOakWindow();
  assert.equal(lw.opts.titleBarStyle, undefined);
  assert.equal(lw.opts.trafficLightPosition, undefined);

  const menu = mac.api.buildMenu();
  const view = menu.template.find((m) => m.label === "View");
  const zoomIdx = view.submenu.findIndex((i) => i.role === "zoomIn" && !i.accelerator);
  assert.ok(zoomIdx >= 0);
  assert.deepEqual(
    { ...view.submenu[zoomIdx + 1] },
    {
      role: "zoomIn",
      accelerator: "CommandOrControl+=",
      visible: false,
      acceleratorWorksWhenHidden: true,
    },
  );

  const plist = fs.readFileSync(path.join(__dirname, "../build/entitlements.mac.plist"), "utf8");
  for (const key of [
    "com.apple.security.device.audio-input",
    "com.apple.security.cs.allow-jit",
    "com.apple.security.cs.allow-unsigned-executable-memory",
    "com.apple.security.cs.disable-library-validation",
  ]) {
    assert.ok(plist.includes(`<key>${key}</key>`), `missing entitlement ${key}`);
  }
  const builderYml = fs.readFileSync(path.join(__dirname, "../electron-builder.yml"), "utf8");
  assert.match(builderYml, /entitlements:\s*build\/entitlements\.mac\.plist/);
  assert.match(builderYml, /entitlementsInherit:\s*build\/entitlements\.mac\.plist/);
  assert.match(builderYml, /NSAudioCaptureUsageDescription:/);
});

test("install.cjs assertIdleProbe tolerates benign lsof WARNING stderr and rejects errors", () => {
  const { assertIdleProbe } = require("./install.cjs");
  const installSrc = fs.readFileSync(path.join(__dirname, "install.cjs"), "utf8");
  assert.match(installSrc, /assertIdleProbe\("\/usr\/sbin\/lsof",\s*\["-w",\s*"-nP"/);

  // Clean idle exit (status 1, empty stderr).
  assert.doesNotThrow(() =>
    assertIdleProbe("/usr/sbin/lsof", ["-w", "-nP", "/tmp/oak.db"], () => ({
      status: 1,
      stderr: "",
    })),
  );

  // Benign lsof WARNING lines (with optional continuation line) on status 1 are tolerated.
  assert.doesNotThrow(() =>
    assertIdleProbe("/usr/sbin/lsof", ["-w", "-nP", "/tmp/oak.db"], () => ({
      status: 1,
      stderr:
        "lsof: WARNING: can't stat() tmpfs file system /Volumes/Foo\n      Output information may be incomplete.\n",
    })),
  );

  // Active process (status 0) throws quit message.
  assert.throws(
    () =>
      assertIdleProbe("/usr/sbin/lsof", ["-w", "-nP", "/tmp/oak.db"], () => ({
        status: 0,
        stderr: "",
      })),
    /Quit Oak/,
  );

  // Non-warning stderr on lsof still fails closed.
  assert.throws(
    () =>
      assertIdleProbe("/usr/sbin/lsof", ["-w", "-nP", "/tmp/oak.db"], () => ({
        status: 1,
        stderr: "lsof: status error on /tmp/oak.db: Permission denied\n",
      })),
    /Unable to confirm/,
  );

  // pgrep does not ignore lsof warnings.
  assert.throws(
    () =>
      assertIdleProbe("/usr/bin/pgrep", ["-xq", "Oak"], () => ({
        status: 1,
        stderr: "lsof: WARNING: bogus\n",
      })),
    /Unable to confirm/,
  );

  // Spawn error or unexpected exit status throws.
  assert.throws(
    () =>
      assertIdleProbe("/usr/sbin/lsof", ["-w", "-nP", "/tmp/oak.db"], () => ({
        error: new Error("ENOENT"),
        status: null,
        stderr: "",
      })),
    /Unable to confirm/,
  );
  assert.throws(
    () =>
      assertIdleProbe("/usr/sbin/lsof", ["-w", "-nP", "/tmp/oak.db"], () => ({
        status: 2,
        stderr: "",
      })),
    /Unable to confirm/,
  );
});
