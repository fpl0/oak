// Check the staged files again in the packaged Resources directory. No source tree or network required.
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

function inside(root, file) {
  const resolved = path.resolve(root, file);
  if (!resolved.startsWith(root + path.sep)) throw new Error(`Invalid runtime path: ${file}`);
  return resolved;
}

function verifyRuntime(dir) {
  const root = fs.realpathSync(dir);
  const read = (file) => fs.readFileSync(inside(root, file), "utf8");
  const packRoot = path.join(root, "sounds/pack");
  const packFiles = new Set();
  const nonRuntime =
    /(^|\/)(testing|cassettes|e2e|__snapshots__|__tests__|\.oak|\.env[^/]*|[^/]*\.(?:test\.ts|snap|db(?:-wal|-shm)?|sqlite))$/;
  // A workspace symlink that works on the packaging machine can break as soon as the bundle moves.
  function visit(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      const rel = path.relative(root, file);
      if (
        /^(server|content|packages|dist)\//.test(rel) &&
        !rel.includes("/node_modules/") &&
        nonRuntime.test(rel)
      )
        throw new Error(`Development or learner file in runtime: ${rel}`);
      if (entry.isDirectory()) visit(file);
      else if (file.startsWith(packRoot + path.sep)) packFiles.add(path.relative(packRoot, file));
      if (!entry.isSymbolicLink()) continue;
      if (path.isAbsolute(fs.readlinkSync(file)) || !fs.realpathSync(file).startsWith(root + path.sep))
        throw new Error(`Nonportable runtime link: ${path.relative(root, file)}`);
    }
  }
  visit(root);
  for (const file of [
    "server/src/main.ts",
    "dist/boot.js",
    "dist/offline-render.html",
    "content/.generated/tutor/catalog.md",
    "content/.generated/tutor/syllabus.md",
  ])
    if (!fs.statSync(inside(root, file)).size) throw new Error(`Empty runtime file: ${file}`);
  if (!fs.statSync(inside(root, "node_modules")).isDirectory())
    throw new Error("Missing runtime dependencies");
  if (!JSON.parse(read("content/.generated/index.json")).contentVersion)
    throw new Error("Missing generated course version");
  const html = read("dist/index.html");
  for (const [, ref] of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi)) {
    const url = new URL(ref, "http://oak.local/");
    if (url.protocol === "data:") continue;
    if (url.origin !== "http://oak.local") throw new Error(`External startup asset: ${ref}`);
    const file = inside(path.join(root, "dist"), `.${decodeURIComponent(url.pathname)}`);
    if (!fs.statSync(file).isFile()) throw new Error(`Missing startup asset: ${ref}`);
  }

  const lock = JSON.parse(read("sounds/pack.lock.json"));
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(lock.packVersion)) throw new Error("Invalid sound pack version");
  const seen = new Set();
  let bytes = 0;
  for (const item of lock.files) {
    if (!item.path.startsWith(`${lock.packVersion}/`) || seen.has(item.path))
      throw new Error(`Invalid pack entry: ${item.path}`);
    const file = inside(
      path.join(root, "sounds/pack", lock.packVersion),
      item.path.slice(lock.packVersion.length + 1),
    );
    const data = fs.readFileSync(file);
    if (data.length !== item.bytes || createHash("sha256").update(data).digest("hex") !== item.sha256)
      throw new Error(`Sound pack mismatch: ${item.path}`);
    seen.add(item.path);
    packFiles.delete(item.path);
    bytes += data.length;
  }
  if (packFiles.size) throw new Error(`Unlisted sound pack file: ${packFiles.values().next().value}`);
  if (!seen.size || seen.size !== lock.fileCount || bytes !== lock.totalBytes)
    throw new Error("Sound pack counts do not match pack.lock.json");
  console.log(
    `Verified local startup files, runtime links and ${seen.size} sound pack files (${bytes} bytes).`,
  );
}

module.exports = { verifyRuntime };
if (require.main === module) verifyRuntime(process.argv[2]);
