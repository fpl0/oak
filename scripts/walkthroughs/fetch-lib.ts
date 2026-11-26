import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import type {
  WalkthroughDef,
  WalkthroughFile,
  WalkthroughFileKind,
  WalkthroughHelper,
} from "@oak/content-kit";

export interface FetchItem {
  path: string;
  source: string;
  bytes: number | null;
  kind: WalkthroughFileKind;
  state: "missing" | "ok" | "corrupt";
}

// Keep verification/pin metadata attached to the actual plan without widening the public item interface.
// runFetch accepts these in-process items (including filtered arrays), not a serialized/untrusted plan.
const metadata = new WeakMap<
  FetchItem,
  { file: WalkthroughFile; root: string; helper: WalkthroughHelper | null }
>();
const RAW_BASE = "https://raw.githubusercontent.com/";
const PIN = "deps/.helper-commit";
const VIDEO_FORMAT = "bv*[vcodec^=avc1][height<=1080]+ba[acodec^=mp4a]/b[ext=mp4]";

function safePath(path: string): string {
  if (
    !path ||
    /^(?:[\\/]|[A-Za-z]:)/.test(path) ||
    path.includes("\\") ||
    path.includes("\0") ||
    path.split("/").some((part) => part === ".." || part === "." || !part)
  ) {
    throw new Error(`Unsafe path: ${path}`);
  }
  return path;
}

function absent(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

async function destination(root: string, path: string): Promise<string> {
  safePath(path);
  let current = resolve(root);
  for (const part of ["", ...path.split("/")]) {
    if (part) current = join(current, part);
    try {
      if ((await lstat(current)).isSymbolicLink()) throw new Error(`Unsafe symbolic link in path: ${path}`);
    } catch (error) {
      if (!absent(error)) throw error;
    }
  }
  return join(resolve(root), path);
}

async function sha256(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

async function stateOf(file: WalkthroughFile, root: string, reportHash = false): Promise<FetchItem["state"]> {
  const path = await destination(root, file.path);
  try {
    const hash = await sha256(path);
    if (!file.sha256 && reportHash)
      console.log(`${file.path}: sha256 ${hash} (commit this hash in the definition)`);
    return file.sha256 && hash === file.sha256 ? "ok" : "corrupt";
  } catch (error) {
    if (absent(error)) return "missing";
    throw error;
  }
}

function validate(def: WalkthroughDef) {
  const seen = new Set<string>();
  for (const file of def.files) {
    safePath(file.path);
    if (seen.has(file.path) || file.path === PIN) throw new Error(`Duplicate or reserved path: ${file.path}`);
    if (file.sha256 !== "" && !/^[a-f0-9]{64}$/.test(file.sha256))
      throw new Error(`Invalid sha256: ${file.path}`);
    seen.add(file.path);
  }
  if (def.helper) {
    safePath(def.helper.file);
    if (
      !def.helper.commit.trim() ||
      !def.files.some((f) => f.path === def.helper?.file && f.kind === "helper")
    ) {
      throw new Error("The pinned helper must name a declared helper file and a nonempty commit");
    }
  }
}

async function itemFor(
  file: WalkthroughFile,
  def: WalkthroughDef,
  root: string,
  bytes: number | null,
): Promise<FetchItem> {
  const item: FetchItem = {
    path: file.path,
    source: file.source,
    bytes,
    kind: file.kind,
    state: await stateOf(file, root, true),
  };
  metadata.set(item, {
    file: { ...file },
    root: resolve(root),
    helper: def.helper ? { ...def.helper } : null,
  });
  return item;
}

/** Local-only verification: deliberately does not resolve remote sample manifests or issue HEAD requests. */
export async function verifyFetch(def: WalkthroughDef, root: string): Promise<FetchItem[]> {
  validate(def);
  const items: FetchItem[] = [];
  for (const file of def.files) items.push(await itemFor(file, def, root, null));
  return items;
}

function githubUrl(spec: string, rawBase: string): string {
  if (!spec.startsWith("github:")) throw new Error(`Invalid GitHub sample spec: ${spec}`);
  const [user, repo, ...branch] = spec.slice(7).split("/");
  const parts = [user, repo, ...(branch.length ? branch : ["main"])];
  if (parts.some((part) => !part || part === "." || part === ".." || !/^[\w.-]+$/.test(part))) {
    throw new Error(`Invalid GitHub sample path: ${spec}`);
  }
  return new URL(`${parts.join("/")}/strudel.json`, `${rawBase.replace(/\/$/, "")}/`).href;
}

function httpUrl(value: string, base?: string): URL {
  const url = new URL(value, base);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error(`Unsupported source: ${value}`);
  return url;
}

async function responseFrom(source: string, fetchImpl: typeof fetch): Promise<Response> {
  httpUrl(source);
  const response = await fetchImpl(source);
  if (!response.ok) throw new Error(`${source}: HTTP ${response.status}`);
  return response;
}

/** rawBase is injectable so even manifest resolution can use a loopback fixture server. */
export async function resolveGithubSamples(
  spec: string,
  fetchImpl: typeof fetch = fetch,
  rawBase = RAW_BASE,
): Promise<{ json: unknown; files: { url: string; path: string }[] }> {
  const manifest = githubUrl(spec, rawBase);
  const json: unknown = await (await responseFrom(manifest, fetchImpl)).json();
  if (!json || typeof json !== "object" || Array.isArray(json))
    throw new Error(`Invalid sample map: ${spec}`);
  const map = json as Record<string, unknown>;
  if (map._base !== undefined && typeof map._base !== "string")
    throw new Error(`Invalid sample _base: ${spec}`);
  const base =
    map._base === undefined
      ? new URL(".", manifest).href
      : httpUrl(String(map._base), manifest).href.replace(/\/?$/, "/");
  const files = new Map<string, { url: string; path: string }>();
  const visit = (entry: unknown) => {
    if (typeof entry === "string") {
      // Validate before URL normalization can erase traversal segments.
      const absolute = /^https?:\/\//.test(entry);
      const rawPath = absolute ? entry.replace(/^https?:\/\/[^/]+\//, "") : entry;
      const path = safePath(decodeURIComponent(rawPath.split(/[?#]/)[0] ?? ""));
      const url = httpUrl(entry, base).href;
      const previous = files.get(path);
      if (previous && previous.url !== url) throw new Error(`Conflicting sample path: ${path}`);
      files.set(path, { url, path });
    } else if (Array.isArray(entry)) {
      for (const child of entry) visit(child);
    } else if (entry && typeof entry === "object") {
      for (const child of Object.values(entry)) visit(child);
    } else {
      throw new Error(`Invalid sample entry in ${spec}`);
    }
  };
  for (const [name, entry] of Object.entries(map)) if (name !== "_base") visit(entry);
  return { json, files: [...files.values()] };
}

export async function planFetch(
  def: WalkthroughDef,
  root: string,
  fetchImpl: typeof fetch = fetch,
): Promise<FetchItem[]> {
  validate(def);
  // Check all destinations before any HTTP request.
  for (const file of def.files) await destination(root, file.path);
  const declaredFiles = new Map(def.files.map((file) => [file.path, { ...file }]));
  const files = new Map(declaredFiles);
  const undeclared = new Set<string>();
  for (const file of def.files) {
    if (!file.source.startsWith("github:")) continue;
    const pack = await resolveGithubSamples(file.source, fetchImpl);
    files.set(file.path, { ...file, source: githubUrl(file.source, RAW_BASE) });
    for (const sample of pack.files) {
      const path = safePath(join(dirname(file.path), sample.path));
      const declared = declaredFiles.get(path);
      if (declared && declared.source !== sample.url)
        throw new Error(`Conflicting sample source for path: ${path}`);
      if (!declared) undeclared.add(path);
    }
  }
  if (undeclared.size)
    throw new Error(`GitHub sample paths must be declared in def.files:\n${[...undeclared].join("\n")}`);
  const items: FetchItem[] = [];
  for (const file of files.values()) {
    let bytes: number | null = null;
    if (!file.source.startsWith("oak:")) {
      httpUrl(file.source);
      try {
        const response = await fetchImpl(file.source, { method: "HEAD" });
        const length = response.headers.get("content-length");
        // A video's source is usually a watch page; its Content-Length is not the media size.
        if (file.kind !== "video" && response.ok && length !== null && /^\d+$/.test(length)) {
          const size = Number(length);
          if (Number.isSafeInteger(size)) bytes = size;
        }
      } catch {
        // HEAD is optional on many hosts. Unknown is explicit, never treated as zero.
      }
    }
    items.push(await itemFor(file, def, root, bytes));
  }
  return items;
}

async function readPin(root: string): Promise<string | null> {
  try {
    return (await readFile(await destination(root, PIN), "utf8")).trim();
  } catch (error) {
    if (absent(error)) return null;
    throw error;
  }
}

async function helperDiff(
  path: string,
  next: string,
  helper: WalkthroughHelper,
  oldPin: string | null,
  staging: string,
): Promise<string> {
  let previous = path;
  try {
    await lstat(path);
  } catch (error) {
    if (!absent(error)) throw error;
    previous = join(staging, "empty");
    await writeFile(previous, "");
  }
  const child = Bun.spawn(
    [
      "diff",
      "-u",
      "-L",
      `${helper.file} (${oldPin ?? "not installed"})`,
      "-L",
      `${helper.file} (${helper.commit})`,
      previous,
      next,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  const [stdout, stderr, exit] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (exit > 1) throw new Error(`Cannot diff helper: ${stderr}`);
  return stdout || `${helper.file}: identical script bytes; pin ${oldPin ?? "none"} → ${helper.commit}\n`;
}

async function reviewHelper(diff: string): Promise<boolean> {
  console.log(diff);
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await input.question("Use this helper version? [y/N] ")) === "y";
  } finally {
    input.close();
  }
}

export async function runFetch(
  items: FetchItem[],
  root: string,
  opts: {
    confirm: (items: FetchItem[]) => Promise<boolean>;
    ytDlp: string;
    fetchImpl?: typeof fetch;
    /** Override the interactive helper review for callers/tests; the default prints the diff and asks y/N. */
    confirmHelper?: (diff: string) => Promise<boolean>;
  },
): Promise<{ written: string[] }> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const pending: {
    item: FetchItem;
    file: WalkthroughFile;
    helper: WalkthroughHelper | null;
    oldPin: string | null;
    review: boolean;
  }[] = [];
  for (const item of items) {
    await destination(root, item.path);
    const data = metadata.get(item);
    if (
      !data ||
      data.root !== resolve(root) ||
      data.file.path !== item.path ||
      data.file.source !== item.source ||
      data.file.kind !== item.kind
    )
      throw new Error(`Replan before fetching changed path: ${item.path}`);
    const helper = data.helper?.file === item.path ? data.helper : null;
    const oldPin = helper ? await readPin(root) : null;
    const review = helper !== null && oldPin !== helper.commit;
    item.state = await stateOf(data.file, root);
    if (item.state !== "ok" || review) pending.push({ item, file: data.file, helper, oldPin, review });
  }
  if (!pending.length || !(await opts.confirm(pending.map(({ item }) => item)))) return { written: [] };
  const written: string[] = [];
  const failures: Error[] = [];
  const recordFailure = (path: string, error: unknown) => {
    failures.push(
      new Error(`${path}: ${error instanceof Error ? error.message : String(error)}`, { cause: error }),
    );
  };
  for (const { item, file, helper, oldPin, review } of pending) {
    let staging: string | undefined;
    try {
      if (item.source.startsWith("oak:")) throw new Error("made by Oak's test fixture, not downloadable");
      const target = await destination(root, item.path);
      await mkdir(dirname(target), { recursive: true });
      staging = await mkdtemp(join(dirname(target), ".oak-fetch-"));
      const temporary = join(staging, item.kind === "video" ? "download.mp4" : "download");
      if (item.kind === "video") {
        const child = Bun.spawn(
          [opts.ytDlp, "-f", VIDEO_FORMAT, "--merge-output-format", "mp4", "-o", temporary, item.source],
          { stdout: "inherit", stderr: "inherit" },
        );
        if ((await child.exited) !== 0) throw new Error("yt-dlp failed");
      } else {
        const response = await responseFrom(item.source, fetchImpl);
        await Bun.write(temporary, response);
      }
      const hash = await sha256(temporary);
      if (file.sha256 && hash !== file.sha256) {
        if (!helper && item.state === "corrupt")
          await rm(await destination(root, item.path), { force: true });
        throw new Error(`sha256 mismatch (expected ${file.sha256}, got ${hash}); bad download deleted`);
      }
      if (!file.sha256) console.log(`${item.path}: sha256 ${hash} (commit this hash in the definition)`);
      if (helper && review) {
        const diff = await helperDiff(target, temporary, helper, oldPin, staging);
        if (!(await (opts.confirmHelper ?? reviewHelper)(diff))) continue;
      }
      await destination(root, item.path);
      await rename(temporary, target);
      written.push(item.path);
      if (helper) {
        const pin = await destination(root, PIN);
        await mkdir(dirname(pin), { recursive: true });
        const temporaryPin = join(staging, "pin");
        await writeFile(temporaryPin, `${helper.commit}\n`);
        await rename(temporaryPin, pin);
      }
    } catch (error) {
      recordFailure(item.path, error);
    } finally {
      if (staging) {
        try {
          await rm(staging, { recursive: true, force: true });
        } catch (error) {
          recordFailure(item.path, error);
        }
      }
    }
  }
  if (failures.length)
    throw new AggregateError(
      failures,
      `Fetch failures:\n${failures.map((error) => error.message).join("\n")}\nWritten: ${written.length} files${written.length ? `\n${written.join("\n")}` : ""}`,
    );
  return { written };
}
