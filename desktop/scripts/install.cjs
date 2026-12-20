// Local macOS replacement only. No release, upload, first launch or data migration.
// Run after quitting Oak and its browser server. The learner directories stay in place.
const { execFileSync, spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { verifyRuntime } = require("./verify-runtime.cjs");

const ditto = (from, to) => execFileSync("/usr/bin/ditto", [from, to], { stdio: "inherit" });

function digest(file) {
  const fd = fs.openSync(file, "r");
  try {
    const hash = createHash("sha256");
    const buffer = Buffer.allocUnsafe(128 * 1024);
    for (let count = fs.readSync(fd, buffer); count > 0; count = fs.readSync(fd, buffer))
      hash.update(buffer.subarray(0, count));
    return hash.digest("hex");
  } finally {
    fs.closeSync(fd);
  }
}

// Compare file data as well as names. Never follow symlinks inside an app or Electron profile.
// Skip Unix domain sockets and FIFOs (e.g. Chromium's SingletonSocket in the Electron profile).
function sameTree(from, to) {
  const a = fs.lstatSync(from);
  if (a.isSocket() || a.isFIFO()) return true;
  const b = fs.lstatSync(to, { throwIfNoEntry: false });
  if (!b) return false;
  if (a.isSymbolicLink()) return b.isSymbolicLink() && fs.readlinkSync(from) === fs.readlinkSync(to);
  if (a.isFile()) return b.isFile() && a.size === b.size && digest(from) === digest(to);
  if (!a.isDirectory() || !b.isDirectory()) return false;
  const isSpecial = (dir, name) => {
    const st = fs.lstatSync(path.join(dir, name), { throwIfNoEntry: false });
    return Boolean(st && (st.isSocket() || st.isFIFO()));
  };
  const fromNames = fs.readdirSync(from).filter((name) => !isSpecial(from, name));
  const toNames = fs.readdirSync(to).filter((name) => !isSpecial(to, name));
  return (
    fromNames.length === toNames.length &&
    fromNames.every((name) => sameTree(path.join(from, name), path.join(to, name)))
  );
}

function replaceBundle({ source, destination, backupParent, data, idle, verify, copy = ditto }) {
  idle();
  verify(source);
  const old = fs.lstatSync(destination, { throwIfNoEntry: false });
  if (old && !old.isDirectory()) throw Error("The existing Oak bundle is not a directory");
  const sources = new Map(data);
  if (old) sources.set("Oak.app", destination);
  fs.mkdirSync(backupParent, { recursive: true, mode: 0o700 });
  const backupRoot = fs.realpathSync(backupParent);
  for (const [name, dir] of sources) {
    if (!fs.lstatSync(dir, { throwIfNoEntry: false })) {
      sources.delete(name);
      continue;
    }
    const root = fs.realpathSync(dir);
    if (backupRoot === root || backupRoot.startsWith(root + path.sep))
      throw Error("Choose a backup location outside Oak's data directories");
    sources.set(name, root);
  }

  // Both renames stay on the destination volume. Never move the original before a verified copy exists.
  const work = fs.mkdtempSync(path.join(path.dirname(destination), ".oak-update-"));
  const staged = path.join(work, "Oak.app");
  const previous = path.join(work, "previous.app");
  let verified = false;
  try {
    copy(source, staged);
    verify(staged);
    const backup = fs.mkdtempSync(path.join(backupRoot, `${new Date().toISOString().replaceAll(":", "-")}-`));
    fs.chmodSync(backup, 0o700);
    for (const [name, from] of sources) copy(from, path.join(backup, name));
    for (const [name, from] of sources)
      if (!sameTree(from, path.join(backup, name)))
        throw Error(`Backup mismatch for ${name}. Installation stopped.`);
    idle();
    fs.writeFileSync(path.join(backup, "verified.txt"), `${[...sources.keys()].join("\n")}\n`);
    console.log("Verified private backup:", backup);
    if (old) fs.renameSync(destination, previous);
    try {
      fs.renameSync(staged, destination);
      verify(destination);
      verified = true;
    } catch (error) {
      try {
        if (!fs.existsSync(staged) && fs.existsSync(destination)) fs.renameSync(destination, staged);
      } catch {
        /* best-effort cleanup of candidate before restoring previous */
      }
      if (old && fs.existsSync(previous)) fs.renameSync(previous, destination);
      throw error;
    }
    return backup;
  } finally {
    // If even the rollback rename failed, preserve the original and print its recovery location.
    if (fs.existsSync(previous) && !verified) console.error("Restore the original app from:", previous);
    else fs.rmSync(work, { recursive: true, force: true });
  }
}

function verifyIdentity(bundle) {
  const id = execFileSync(
    "/usr/libexec/PlistBuddy",
    ["-c", "Print :CFBundleIdentifier", path.join(bundle, "Contents/Info.plist")],
    { encoding: "utf8" },
  ).trim();
  if (id !== "io.fpl0.oak") throw Error(`Unexpected application at ${bundle}`);
}

function resolveCustomDataDir(custom, defaultDataDir) {
  const trimmed = custom?.trim();
  if (!trimmed) return null;
  if (!path.isAbsolute(trimmed)) throw Error("A custom OAK_DATA_DIR must be absolute for a backup");
  const resolved = path.resolve(trimmed);
  return resolved === path.resolve(defaultDataDir) ? null : resolved;
}

function isBenignLsofStderr(stderr) {
  if (!stderr?.trim()) return true;
  const lines = stderr.split(/\r?\n/).filter((line) => line.trim().length > 0);
  let inWarning = false;
  for (const line of lines) {
    if (/^\s*lsof:\s+WARNING:/i.test(line)) {
      inWarning = true;
      continue;
    }
    if (inWarning && /^\s+Output information may be incomplete\.?\s*$/i.test(line)) {
      continue;
    }
    return false;
  }
  return inWarning;
}

function assertIdleProbe(binary, args, run = spawnSync) {
  const result = run(binary, args, { stdio: ["ignore", "ignore", "pipe"], encoding: "utf8" });
  if (result.error) throw Error("Unable to confirm that Oak is closed.");
  if (result.status === 0) throw Error("Quit Oak and its local browser server before installing.");
  if (result.status !== 1) throw Error("Unable to confirm that Oak is closed.");
  const stderr = result.stderr ?? "";
  if (stderr.trim()) {
    const isLsof = path.basename(binary) === "lsof";
    if (!isLsof || !isBenignLsofStderr(stderr)) {
      throw Error("Unable to confirm that Oak is closed.");
    }
  }
}

function install(source) {
  const destination = "/Applications/Oak.app";
  const home = os.homedir();
  const support = path.join(home, "Library/Application Support");
  const data = new Map([
    ["data", path.join(home, ".oak")],
    ["profile", path.join(support, "Oak")],
    ["preferences.plist", path.join(home, "Library/Preferences/io.fpl0.oak.plist")],
  ]);
  const custom = resolveCustomDataDir(process.env.OAK_DATA_DIR, data.get("data"));
  if (custom) {
    data.set("custom-data", custom);
  }
  function idle() {
    // Browser and desktop can share the database. A live WAL is not an offline snapshot.
    assertIdleProbe("/usr/bin/pgrep", ["-xq", "Oak"]);
    for (const key of ["data", "custom-data"]) {
      const dir = data.get(key);
      if (dir && fs.existsSync(path.join(dir, "oak.db")))
        assertIdleProbe("/usr/sbin/lsof", ["-w", "-nP", path.join(dir, "oak.db")]);
    }
  }
  if (fs.existsSync(destination)) verifyIdentity(destination);
  replaceBundle({
    source,
    destination,
    data,
    idle,
    backupParent: path.join(support, "Oak Backups"),
    verify(bundle) {
      verifyIdentity(bundle);
      const resources = path.join(bundle, "Contents/Resources");
      fs.accessSync(path.join(resources, "bin/bun"), fs.constants.X_OK);
      fs.accessSync(path.join(bundle, "Contents/MacOS/Oak"), fs.constants.X_OK);
      execFileSync("/usr/bin/codesign", ["--verify", "--deep", "--strict", bundle]);
      verifyRuntime(path.join(resources, "oak"));
    },
  });
}

module.exports = { assertIdleProbe, replaceBundle, resolveCustomDataDir };
if (require.main === module) {
  if (process.argv.length !== 3 || process.platform !== "darwin")
    throw Error("Usage on macOS: node scripts/install.cjs /path/to/Oak.app");
  install(path.resolve(process.argv[2]));
}
