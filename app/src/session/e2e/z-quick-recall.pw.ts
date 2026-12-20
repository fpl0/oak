import { DatabaseSync } from "node:sqlite";
import type { DueBatch, Goal, SessionPlan, SrsReviewRequest } from "@oak/api";
import { createSrs } from "@oak/srs";
import { expect, test } from "@playwright/test";
import { independentGoal } from "../../goals/model.ts";
import { stack } from "./playwright.config.ts";
import { api, serverNow, travel } from "./support.ts";

test.afterAll(() => travel(0));

test("retry a lost warm-up save, recall once in Make, and return to a separate project from Coda", async ({
  page,
  request,
}) => {
  travel(0);
  await api(request, "POST", "/api/dev/seed", { point: "after U03.L02" });
  // Use one real due fact and resume this lesson at its Make. Keep the
  // schedule, reviews and due-time check on the real server.
  const now = new Date((await serverNow(request)).now);
  const offset = 12 - now.getUTCHours();
  travel(1, offset);
  // The seed models previously mastered facts. Bring just one back as new.
  const db = new DatabaseSync(`${stack.dataDir}/oak.db`);
  try {
    const at = new Date((await serverNow(request)).now);
    const first = (await createSrs()).createCard("fact", "fact.staff.treble.C4", at);
    db.prepare("UPDATE srs_cards SET due_at=?, fsrs_json=?, state=0 WHERE card_id=?").run(
      first.dueAt,
      JSON.stringify(first),
      first.id,
    );
  } finally {
    db.close();
  }
  const due = await api<DueBatch>(request, "GET", "/api/srs/due?budgetSec=600");
  const item = due.items.find(
    (i) => i.kind === "fact-set" && i.cardIds.some((id) => id.startsWith("fact.staff.treble.")),
  );
  const cardId = item?.cardIds.find((id) => id.startsWith("fact.staff.treble."));
  if (!item || !cardId) throw new Error(JSON.stringify(due.items.map((i) => i.cardIds)));
  const project = await api<Goal>(request, "POST", "/api/goals", independentGoal("transcribe", true));
  const stoppedEvents: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes('Event "FINISH" was sent to stopped actor'))
      stoppedEvents.push(message.text());
  });
  const today = /\/api\/session\/today(\?.*)?$/;
  await page.route(today, async (route) => {
    const response = await route.fetch();
    const plan = (await response.json()) as SessionPlan;
    await route.fulfill({
      response,
      json: {
        ...plan,
        kind: "lesson",
        mapItemId: "U03.L03",
        main: { ...plan.main, resumeStep: "S8", splitPart: null },
        warmup: {
          ...plan.warmup,
          plannedSec: 8,
          items: [{ ...item, cardIds: [cardId], trials: 1, estSec: 8 }],
        },
      },
    });
  });
  const reviews: SrsReviewRequest[] = [];
  await page.route("**/api/srs/review", async (route) => {
    reviews.push(route.request().postDataJSON() as SrsReviewRequest);
    const response = await route.fetch();
    expect(response.ok(), await response.text()).toBe(true);
    if (reviews.length === 1) await route.abort("connectionreset");
    else await route.fulfill({ response });
  });
  await page.goto("/");
  await expect(page.getByTestId("goal-glance")).toContainText(project.title, { timeout: 30000 });
  await page.getByTestId("start-session").click({ timeout: 30000 });
  const field = page.getByLabel("Your answer", { exact: true });
  await expect(field).toBeFocused({ timeout: 30000 });
  await field.fill("wrong");
  await field.press("Enter");
  await page.getByRole("button", { name: "Retry save" }).click();
  await page.getByTestId("result-continue").click();
  expect(reviews[0]?.factSession?.id).toBeTruthy();
  expect(reviews[0]).toEqual(reviews[1]);
  travel(1, offset + 6 / 60);
  await page.getByTestId("fact-summary").getByRole("button").click();
  const strip = page.getByTestId("quick-recall");
  await expect(strip).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId("lesson-step")).toHaveAttribute("data-kind", "make");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  const phrase = "<[0 1 2 ~] [4 [5 4] 1 ~] [4 2 [3 2] 1] [0 -1 0@2]>";
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(`setcpm(84/4)\n\nmel: n("${phrase}").scale("C4:major").s("piano")`);
  await strip.getByRole("button", { name: "Try from memory" }).click();
  const dialog = page.getByRole("dialog", { name: "Quick recall" });
  await expect(dialog.getByLabel("Your answer", { exact: true })).toBeFocused();
  await page.keyboard.type(cardId.split(".").at(-1)?.[0] ?? "");
  await page.keyboard.press("Enter");
  await expect(dialog.getByTestId("fact-verdict")).toContainText("That's it");
  await expect(dialog.getByTestId("result-continue")).toBeFocused();
  await page.keyboard.press("Enter");
  expect(reviews).toHaveLength(3);
  expect(reviews[2]?.factSession?.recallOf).toBeGreaterThan(0);
  await dialog.getByRole("button", { name: /Back to Make/ }).press("Enter");
  await expect(strip).toHaveCount(0);
  await expect(page.getByTestId("step-title")).toBeFocused();
  await expect(editor).toBeEditable();
  await expect(editor).toContainText(phrase);
  expect(await api(request, "GET", `/api/session/${reviews[0]?.factSession?.id}/recall`)).toEqual({
    cards: [],
  });

  // The lesson take belongs to the unit song. Returning to the pinned
  // transcription is a separate choice, still available after a reload.
  await page.unroute(today);
  await expect(page.getByTestId("make-checklist")).toContainText("Brief met.");
  await page.getByTestId("save-sketch").click();
  await expect(page.getByTestId("coda-song-grew")).toBeVisible({ timeout: 20000 });
  const week = page.getByTestId("coda-week");
  await expect(week).toContainText(project.title);
  await expect(week).toContainText("0 of 4 steps");
  await page.getByTestId("done-for-today").click();
  await page.getByTestId("see-coda").click();
  await page.waitForURL(/\/session\/coda$/);
  await page.reload();
  await expect(week.getByRole("link", { name: "Open Transcribe" })).toHaveAttribute("href", "/transcribe");
  await week.getByRole("button", { name: "Try a two-bar melody" }).click();
  const melody = page.getByRole("dialog");
  await expect(melody.getByRole("button", { name: "Hear the part" })).toBeVisible();
  // Enter on the listening dialog must not trigger "Done for today" behind it.
  await melody.press("Enter");
  await page.keyboard.press("Escape");
  await expect(melody).toHaveCount(0);
  await expect(week.getByRole("button", { name: "Try a two-bar melody" })).toBeFocused();
  const { items } = await api<{ items: Goal[] }>(request, "GET", "/api/goals");
  expect(items.find((goal) => goal.id === project.id)).toMatchObject({ progress: 0, sketchId: null });
  travel(2, offset);
  await page.goto("/");
  await expect(page.getByTestId("goal-glance")).toContainText(project.title);
  await expect(page.getByTestId("see-coda")).toHaveCount(0);
  expect(stoppedEvents).toEqual([]);
});
