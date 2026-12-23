import type { ListeningRecall, ListeningResult, ListeningTake } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import type { Rebuild } from "../../listen/rebuild/types.ts";
import type { WritingStudy } from "../../listen/write/types.ts";

// Keep the challenge, notes and history entirely local to this test page.
const memory: Rebuild = {
  unit: "U01",
  name: "Test recall",
  bpm: 132,
  bars: 1,
  meter: "4/4",
  band: ['drums: s("bd ~ rim ~")'],
  part: "lead",
  line: 'mel: note("{{}} ~ a4 ~").s("sine")',
  slots: [{ label: "Opening", choices: ["e4", "f4"], answer: "f4", hint: "Listen to the opening." }],
  read: "One gap.",
  recall: "Recall the opening.",
  cue: "Listen to the line.",
  why: "The second note is higher.",
  tryIt: "Change the ending.",
};
const writing: WritingStudy = {
  unit: memory.unit,
  name: "Test writing",
  part: "lead",
  starter: 'mel: note("~").s("sine")',
  lines: ['mel: note("f4 ~ a4 ~").s("sine")'],
  cue: "Trace the rise.",
  hint: "Hear both attacks.",
  reply: "Change the ending.",
};

async function open(
  page: Page,
  mode: "Rebuild by ear" | "Write by ear",
  prior: ListeningTake["result"] | "fresh" = "retry",
) {
  const fresh = prior === "fresh";
  await page.routeWebSocket(/.*/, () => {});
  const submitted: ListeningResult[] = [];
  const history: ListeningRecall = {
    unit: memory.unit,
    level: 1,
    result: "independent",
    lastDay: "2026-01-02",
    nextDay: "2026-01-03",
  };
  const first: ListeningTake = {
    unit: writing.unit,
    take: 0,
    result: fresh ? "retry" : prior,
    supports: prior === "independent" ? ["solo"] : ["example"],
    setup: "starter",
    firstDay: "2026-01-03",
    matchedDay: prior === "guided" || prior === "independent" ? "2026-01-03" : null,
  };
  await page.route("**/api/listening/takes", (route) =>
    route.fulfill({ json: { items: fresh ? [] : [first] } }),
  );
  await page.route("**/api/listening/recall", (route) => {
    if (route.request().method() === "POST") {
      const attempt = route.request().postDataJSON() as ListeningResult;
      submitted.push(attempt);
      if (attempt.take !== undefined && attempt.result !== "retry" && !first.matchedDay) {
        first.matchedDay = "2026-01-04";
        first.result = "guided";
      }
      return route.fulfill({ json: { ...history, ...attempt, level: 0 } });
    }
    return route.fulfill({ json: { items: fresh ? [] : [history] } });
  });
  await page.goto("/practice");
  await page.evaluate(
    async ({ memory, writing }) => {
      const fixtures = async (path: string) => import(path);
      (await fixtures("/src/listen/rebuild/puzzles.ts")).puzzles.set(memory.unit, memory);
      (await fixtures("/src/listen/write/pieces.ts")).writingStudies.set(writing.unit, writing);
    },
    { memory, writing },
  );
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  await page.getByRole("button", { name: "Open listening room" }).click();
  await room.getByRole("radio", { name: mode }).click();
  await room
    .getByLabel("Choose a challenge")
    .selectOption({ label: `Unit 1 · ${mode === "Rebuild by ear" ? memory.name : writing.name}` });
  return { room, button, submitted };
}

test("a stopped recall count-in gives no help, while hearing the reference makes a guided match", async ({
  page,
}) => {
  const { room, button, submitted } = await open(page, "Rebuild by ear");
  const count = room.getByLabel("Count in one bar");
  await count.selectOption({ index: 1 });
  await button("Hear the reference").click();
  await expect(room.getByText("Counting in", { exact: false })).toBeVisible({ timeout: 25_000 });
  await button("Stop reference").click();
  await expect(button("Play backing only")).toBeVisible();
  expect(submitted).toEqual([]);
  await page.evaluate(() => {
    const oak = (globalThis as unknown as { __oakStrudel: { unlock(): Promise<boolean> } }).__oakStrudel;
    const unlock = oak.unlock;
    oak.unlock = async () => {
      oak.unlock = unlock;
      return false;
    };
  });
  await button("Hear the reference").click();
  await expect(room).toContainText("Playback stopped");
  await expect(button("Play backing only")).toBeVisible();
  expect(submitted).toEqual([]);
  await count.selectOption("");
  await button("Hear the reference").click();
  await expect.poll(() => submitted.map((s) => s.result)).toEqual(["retry"]);
  await expect(button("Show solution")).toBeEnabled({ timeout: 10_000 });
  await button("f4").click();
  await button("Play my version").click();
  await expect(button("Check my version")).toBeEnabled({ timeout: 10_000 });
  await button("Check my version").click();
  await expect(room).toContainText("This was a guided match");
  await expect.poll(() => submitted.map((s) => s.result)).toEqual(["retry", "guided"]);
});

test("rebuild needs both full listens and marks a solution as help without recording a match", async ({
  page,
}) => {
  const { room, button, submitted } = await open(page, "Rebuild by ear", "fresh");
  const check = button("Check my version");
  await button("e4").click();
  await expect(button("Show solution")).toBeDisabled();
  await button("Play reference").click();
  await expect(button("Show solution")).toBeEnabled({ timeout: 25_000 });
  await expect(check).toBeDisabled();
  await button("Play my version").click();
  await expect(check).toBeEnabled({ timeout: 10_000 });
  await check.click();
  await expect(room).toContainText("Listen to the opening.");
  await expect(check).toBeDisabled();
  await button("f4").click();
  await expect(check).toBeDisabled();
  await button("Show solution").click();
  await expect(room).toContainText("Here’s how it fits together.");
  await expect.poll(() => submitted.map((s) => s.result)).toEqual(["retry", "retry"]);
  await button("Try it with just the band").click();
  await expect(button("Play backing only")).toBeVisible();
  await expect(check).toBeDisabled();
});

async function openReply(page: Page) {
  const { room, button } = await open(page, "Write by ear", "fresh");
  await button("Hear the part").click();
  await expect(button("Hear the part")).toBeVisible({ timeout: 25_000 });
  const edit = async (text: string) => {
    const editor = room.locator(".cm-content");
    await editor.focus();
    await editor.press("ControlOrMeta+a");
    await page.keyboard.insertText(text);
  };
  await edit('note("f4 ~ a4 ~").s("sine")');
  await button("Play mine").click();
  await expect(button("Check my part")).toBeEnabled({ timeout: 10_000 });
  await button("Check my part").click();
  await expect(room).toContainText("You matched the part by ear.");
  return { room, edit, button };
}

test("automatic reply length follows the audible part even under a silent sampler", async ({ page }) => {
  const { room, edit } = await openReply(page);
  const length = room.getByLabel("Reply length").locator("option:checked");
  await edit('stack(note("<g3 a4 b4>").s("piano").gain(.04), s("bd").gain(1).speed(0))');
  await expect(length).toHaveText("Auto · 3 bars");
  await edit('stack(note("g3").s("piano").gain(.04), s("<bd sd hh>").gain(1).speed(0))');
  await expect(length).toHaveText("Auto · 1 bar");
});

test("Stop cancels Play both and a queued editor run during reply analysis", async ({ page }) => {
  const { room, button, edit } = await openReply(page);
  await edit('note("c4 ~ d4 ~").s("sine")');
  const both = button("Play both");
  await expect(both).toBeEnabled();
  // Hold the first analysis. The audio request has not reached the
  // transport yet when the learner uses Stop.
  type Gate = typeof globalThis & { resumeReply?: () => void };
  const block = () =>
    page.evaluate(async () => {
      delete (globalThis as Gate).resumeReply;
      const load = async (path: string) =>
        import(path) as Promise<typeof import("../../lib/grader-client.ts")>;
      const grader = await (await load("/src/lib/grader-client.ts")).graderHost();
      const analyze = grader.analyze.bind(grader);
      grader.analyze = async (...args) => {
        grader.analyze = analyze;
        await new Promise<void>((resume) => {
          (globalThis as Gate).resumeReply = resume;
        });
        return analyze(...args);
      };
    });
  await block();
  await both.click();
  await page.waitForFunction(() => !!(globalThis as Gate).resumeReply);
  await page.keyboard.press("Control+.");
  await expect(both).toBeEnabled({ timeout: 2000 });
  await page.evaluate(() => (globalThis as Gate).resumeReply?.());
  await expect(both).toBeEnabled({ timeout: 2000 });
  await expect(room).not.toContainText("Listen for the handoff");
  await both.click();
  await expect(room).toContainText("Listen for the handoff");
  await button("Stop").click();

  await block();
  await edit('note("a4 g4 ~ ~").s("sine")');
  await page.waitForFunction(() => !!(globalThis as Gate).resumeReply);
  await page.keyboard.press("Control+Enter");
  await page.keyboard.press("Alt+.");
  await page.evaluate(() => (globalThis as Gate).resumeReply?.());
  await expect(both).toBeEnabled();
  await expect(button("My reply")).toBeVisible({ timeout: 1000 });
  await page.keyboard.press("Control+Enter");
  await expect(button("Stop")).toBeVisible();
  await button("Stop").click();
});

test("a prior reveal on an unfinished writing line survives a visit without the old tab", async ({
  page,
}) => {
  const { room, button, submitted } = await open(page, "Write by ear");
  await expect(room).toContainText("This take is guided");
  await button("Hear the part").click();
  await expect(button("Hear the part")).toBeVisible({ timeout: 25_000 });
  await room.locator(".cm-content").focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('note("f4 ~ a4 ~").s("sine")');
  await button("Play mine").click();
  await expect(button("Check my part")).toBeEnabled({ timeout: 10_000 });
  await button("Check my part").click();
  await expect(room).toContainText("You found the part with help.");
  await expect(room).toContainText("First match · Example");
  expect(submitted.map((s) => s.result)).toEqual(["guided"]);
  expect(submitted[0]?.supports).toEqual(["example"]);
});

for (const prior of ["independent", "guided"] as const) {
  test(`repeating a previously ${prior} take shows and copies the new listening aids`, async ({ page }) => {
    const { room, button, submitted } = await open(page, "Write by ear", prior);
    const helped = prior === "independent";
    if (helped) await button("Get a hint").click();
    else await button("¾ speed").click();
    await button("Hear the part").click();
    await expect(button("Hear the part")).toBeVisible({ timeout: 25_000 });
    await room.locator(".cm-content").focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText('note("f4 ~ a4 ~").s("sine")');
    await button("Play mine").click();
    await expect(button("Check my part")).toBeEnabled({ timeout: 10_000 });
    await button("Check my part").click();
    const current = helped ? "This match · Listening tip" : "This match · ¾ speed";
    const old = helped ? "First match · Solo" : "First match · Example";
    await expect(room).toContainText(
      helped ? "You found the part with help." : "You matched the part by ear.",
    );
    await expect(room).toContainText(current, { timeout: 3000 });
    await expect(room).toContainText(old);
    expect(submitted.at(-1)).toMatchObject({
      result: helped ? "guided" : "independent",
      supports: [helped ? "tip" : "slow"],
    });
    // Inspect the outgoing note locally without saving a synthetic song in
    // the session shared by the other tests.
    await page.route("**/api/sketches", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    const copy = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/sketches"));
    await button("Save my line in Studio").click();
    const note = (await copy).postDataJSON().note;
    expect(note).toContain(current);
    expect(note).not.toContain(old);
  });
}
