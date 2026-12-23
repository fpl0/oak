import { expect, type Page, test } from "@playwright/test";
import { type Book, current, FOLLOW_KEY, freshBook, keepReading } from "../../listen/follow/takes.ts";

const first = 'note("ab4 eb4 db4")';
const revision = 'note("ab4 eb4 c4")';
const draft = 'note("g4 d4 c4")';
function paired() {
  const book = freshBook();
  for (const t of [current(book).mix, current(book).solo]) {
    t.draft = first;
    t.heard = true;
    Object.assign(t, keepReading(t, [68, 63, 61]));
  }
  return book;
}

async function open(page: Page, initial?: Book) {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  if (initial)
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [
      FOLLOW_KEY,
      JSON.stringify(initial),
    ] as const);
  await page.getByRole("button", { name: "Follow a melody", exact: true }).click();
  const panel = page.getByTestId("follow-line");
  await expect(panel).toBeVisible();
  return panel;
}
async function read(page: Page) {
  return current(
    await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null") as Book, FOLLOW_KEY),
  );
}

test("the keyboard can step back from the bottom and top pitches", async ({ page }) => {
  const panel = await open(page, freshBook());
  await panel.getByText("Find the first note", { exact: true }).click();
  const reference = panel.getByLabel("Reference pitch", { exact: true });
  for (const [direction, at, edge, back] of [
    ["lower", "49", "48", "ArrowUp"],
    ["higher", "95", "96", "ArrowDown"],
  ] as const) {
    await reference.selectOption(at);
    await panel.getByRole("button", { name: `Try a half step ${direction}` }).press("Enter");
    await expect(reference).toHaveValue(edge);
    await page.keyboard.press(back);
    await expect(reference).toHaveValue(at, { timeout: 1500 });
  }
});

test("a silent layer cannot hide three audible piano notes from the melody check", async ({ page }) => {
  const panel = await open(page, paired());
  const editor = panel.locator(".cm-content");
  await editor.press("ControlOrMeta+a");
  const code = 'stack(note("g3 a4 b4").s("piano").gain(.04), s("bd").gain(1).speed(0))';
  await page.keyboard.insertText(code);
  await panel.getByRole("button", { name: "Play my line" }).press("Enter");
  const check = panel.getByRole("button", { name: "Check revision" });
  await expect(check).toBeEnabled({ timeout: 15000 });
  await check.press("Enter");
  await expect(panel).toContainText("Revision kept");
  expect((await read(page)).mix.revision).toMatchObject({ text: code, pitches: [55, 69, 71] });
});

test("later help leaves a checked revision and the first reference untouched", async ({ page }) => {
  const book = paired();
  current(book).mix.reference = 63;
  const panel = await open(page, book);
  await panel.getByLabel("Reference pitch", { exact: true }).selectOption("70");
  expect((await read(page)).mix.aids).toBeUndefined();
  await panel.getByRole("button", { name: "Hear reference", exact: true }).press("Enter");
  await expect.poll(async () => (await read(page)).mix.aids, { timeout: 15000 }).toEqual(["reference after"]);
  const editor = panel.locator(".cm-content");
  await editor.press("ControlOrMeta+a");
  await page.keyboard.insertText(revision);
  await panel.getByRole("button", { name: "Play my line" }).press("Enter");
  const check = panel.getByRole("button", { name: "Check revision" });
  await expect(check).toBeEnabled({ timeout: 15000 });
  await check.press("Enter");
  await expect(panel).toContainText("Revision kept");
  await panel.getByRole("button", { name: "Show the three notes" }).press("Enter");
  await panel.getByRole("button", { name: "Hide notes" }).press("Enter");
  await panel.getByText("My melody progress", { exact: true }).press("Enter");
  await panel.getByText("Reference pitches and revisions", { exact: true }).press("Enter");
  await expect(panel).toContainText(
    "You kept the written notes hidden on those lines through the latest check",
  );
  const r = await read(page);
  expect(r.mix).toMatchObject({
    first: { text: first },
    revision: { text: revision, atCheck: { shown: false, listening: true } },
    help: true,
    reference: 63,
  });
});

test("hearing the whole comparison target counts even if the second clip is stopped", async ({ page }) => {
  const panel = await open(page, paired());
  await panel.getByTestId("back-to-back-play").press("Enter");
  await expect(panel.getByTestId("back-to-back-now")).toContainText("2 of 2", { timeout: 15000 });
  await panel.getByTestId("back-to-back-stop").press("Enter");
  expect((await read(page)).mix.aids).toEqual(["piano comparison"]);
  expect((await read(page)).mix.reference).toBeNull();
});

test("feedback, notes and Studio stay hidden while only one take is kept", async ({ page }) => {
  const book = paired();
  current(book).mix.first = null;
  const panel = await open(page, book);
  await expect(panel.getByRole("button", { name: "Keep my take" })).toBeDisabled();
  await expect(panel.getByText("Show the three notes")).toHaveCount(0);
  await expect(panel.getByText("My melody progress")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: /in Studio/ })).toHaveCount(0);
  await panel.getByRole("button", { name: /Alone · kept/ }).press("Enter");
  await expect(panel.getByRole("button", { name: "Check revision" })).toHaveCount(0);
  await expect(panel.getByRole("region", { name: "Both takes" })).toHaveCount(0);
});

test("a stale tab warns before it can silently replace newer practice", async ({ page, context }) => {
  const other = await context.newPage();
  const a = await open(page, paired());
  const b = await open(other);
  await a.getByLabel("What helped you find the line?").fill("held notes");
  await b.getByLabel("What helped you find the line?").fill("short notes");
  await expect(b.getByRole("alert")).toContainText("Another tab", { timeout: 1500 });
  expect((await read(page)).reflection).toBe("held notes");
  await expect(b.getByLabel("What helped you find the line?")).toHaveValue("short notes");
});

test("a Studio copy uses the clearly labelled latest check and preserves a newer practice draft", async ({
  page,
}) => {
  const book = paired();
  const t = current(book).mix;
  t.draft = revision;
  Object.assign(t, keepReading(t, [68, 63, 60]));
  t.draft = draft;
  const panel = await open(page, book);
  await expect(panel.locator(".cm-content")).toContainText(draft);
  const handoff = panel.getByRole("button", { name: "Use last checked band take in Studio" });
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(handoff).toBeVisible();
  expect(await handoff.evaluate((b) => b.getBoundingClientRect().right <= innerWidth)).toBe(true);
  if (viewport) await page.setViewportSize(viewport);
  await panel.getByRole("checkbox", { name: /three-step goal/ }).check();
  await handoff.press("Enter");
  await expect(page).toHaveURL(/studio\//, { timeout: 15000 });
  const editor = page.locator(".cm-content").first();
  await expect(editor).toContainText(`const melodyReply = ${revision}`, { timeout: 15000 });
  await page.getByRole("button", { name: "Select my reply" }).press("Enter");
  await page.keyboard.insertText("g4 f4 a4");
  await expect(editor).toContainText('const melodyReply = note("g4 f4 a4")');
  await expect(editor).toContainText(`const melodyCall = ${revision}`);
  const goal = page.getByTestId("sketch-goal");
  await expect(goal).toContainText("Write an answer to your three notes");
  await goal.getByRole("button", { name: "Finish step" }).press("Enter");
  await expect(goal).toContainText("1 of 3 steps");
  expect((await read(page)).mix).toEqual(t);
});
