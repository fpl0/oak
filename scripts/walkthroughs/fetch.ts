// bun run walkthrough:fetch <id> [--verify]
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { walkthroughs } from "../../content/walkthroughs/index.ts";
import { type FetchItem, planFetch, runFetch, verifyFetch } from "./fetch-lib.ts";

function total(items: FetchItem[]): string {
  const known = items.reduce((sum, item) => sum + (item.bytes ?? 0), 0);
  const unknown = items.filter((item) => item.bytes === null).length;
  return `${(known / 1_000_000).toFixed(2)} MB${unknown ? ` + unknown size for ${unknown} file(s)` : ""}`;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const id = args[0];
  if (!id || args.length > 2 || (args.length === 2 && args[1] !== "--verify")) {
    throw new Error("Usage: bun run walkthrough:fetch <id> [--verify]");
  }
  const def = walkthroughs.find((walkthrough) => walkthrough.id === id);
  if (!def) throw new Error(`Unknown walkthrough: ${id}`);
  // Same blank/whitespace handling and absolute resolution as server/src/config.ts.
  const dataDir = resolve(process.env.OAK_DATA_DIR?.trim() || join(homedir(), ".oak"));
  const root = join(dataDir, "walkthroughs", def.id);
  const local = await verifyFetch(def, root);
  const verify = args.includes("--verify");
  const items = verify || local.every((item) => item.state === "ok") ? local : await planFetch(def, root);
  console.log("Path\tSource\tSize\tState");
  for (const item of items)
    console.log(
      `${item.path}\t${item.source}\t${item.bytes === null ? "unknown" : `${item.bytes} B`}\t${item.state}`,
    );
  console.log(`Total: ${total(items)}`);
  if (verify) return items.every((item) => item.state === "ok") ? 0 : 1;

  // One iterator retains piped answers across the download and helper prompts.
  const input = createInterface({ input: process.stdin, terminal: false });
  const answers = input[Symbol.asyncIterator]();
  const ask = async (question: string) => {
    process.stdout.write(`${question} `);
    return (await answers.next()).value === "y";
  };
  const displayRoot = process.env.OAK_DATA_DIR?.trim() ? root : `~/.oak/walkthroughs/${def.id}`;
  try {
    const result = await runFetch(items, root, {
      ytDlp: "yt-dlp",
      confirm: (pending) =>
        ask(`Download ${pending.length} files (${total(pending)}) into ${displayRoot}/? [y/N]`),
      confirmHelper: async (diff) => {
        console.log(diff);
        return ask("Use this helper version? [y/N]");
      },
    });
    console.log(`Written: ${result.written.length} files`);
    return 0;
  } finally {
    input.close();
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(`walkthrough:fetch: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
