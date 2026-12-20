// Tutor panel against the scripted fake backend (OAK_TUTOR_FAKE=1, docs/design/wave2.md §5).
// The dev-only window.__oakTutor supplies lesson, Studio and capstone contexts.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { SCREENSHOT_MATRIX } from "../../../../e2e/support/stack.ts";
import { PREFS_KEY, shoot, useUiPrefs } from "../../../../e2e/support/ui.ts";
import { stack } from "./playwright.config.ts";

const SHOTS = fileURLToPath(new URL("./screenshots", import.meta.url));
const API = stack.apiURL;
const HEADERS = { "X-Oak": "1", "Content-Type": "application/json", Origin: stack.baseURL };

type Subject = Record<string, unknown>;

const LESSON: Subject = {
  thread: { subjectKind: "lesson", subjectId: "U01.L01" },
  title: "U01.L01 · Heartbeat",
  tutorOpen: true,
  lessonId: "U01.L01",
  stepId: "S6",
  graded: true,
  passed: false,
  code: 'setcpm(96/4)\n\ndrums: s("bd bd bd bd")',
  rung: 0,
  lastResult: {
    exerciseId: "U01.L01/S6",
    exerciseVersion: 1,
    attemptNo: 1,
    firstAttempt: true,
    mode: "lesson",
    status: "fail",
    score: 0.5,
    adjustedScore: 0.5,
    dims: { rhythm: { score: 0.5, weight: 1 } },
    constraints: [],
    diagnostics: [
      { id: "rhythm.missing", severity: "error", params: {}, where: { track: "drums", bar: 2, beat: 3 } },
    ],
    messages: [],
    assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
  },
};

async function openApp(page: Page, theme: "paper" | "bark" = "paper", motion?: "on" | "off") {
  await useUiPrefs(page, { theme, ...(motion ? { motion } : {}) });
  await page.addInitScript((key) => {
    const cur = JSON.parse(localStorage.getItem(key) || "{}");
    if (cur.tutorOpen === undefined) localStorage.setItem(key, JSON.stringify({ ...cur, tutorOpen: true }));
  }, PREFS_KEY);
  await page.goto("/settings/about");
  await page.waitForFunction(() => "__oakTutor" in window);
  await expect(page.getByTestId("tutor-status")).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
}

const setSubject = (page: Page, s: Subject) =>
  page.evaluate(
    (subj) =>
      (window as unknown as { __oakTutor: { setSubject(x: unknown): void } }).__oakTutor.setSubject(subj),
    s,
  );

const panel = (page: Page) => page.getByTestId("tutor-chat");
const lastMessage = (page: Page) => panel(page).getByTestId("tutor-message").last();

async function send(page: Page, text: string) {
  const box = panel(page).getByTestId("composer");
  await box.fill(text);
  await box.press("Enter");
}

async function waitDone(page: Page) {
  await expect(lastMessage(page)).toHaveAttribute("data-status", /done|error/, { timeout: 30_000 });
}

async function setBackend(page: Page, backend: "auto" | "off") {
  const res = await page.request.put(`${API}/api/settings/tutor`, {
    headers: HEADERS,
    data: { value: { backend, softMonthlyUsd: 25, softWarnedMonth: null } },
  });
  expect(res.ok()).toBe(true);
}

test.describe.configure({ mode: "serial" });

// Other files (e.g. listening-coach) post to General on this shared test server.
// Begin the serial conversation with its own learner, then retain it across turns.
test.beforeAll(async ({ request }) => {
  const fresh = await request.post(`${API}/api/dev/seed`, { headers: HEADERS, data: { point: "fresh" } });
  expect(fresh.status(), await fresh.text()).toBe(200);
});
// Other engineers edit the shared tree while this suite runs: Vite's HMR socket must not reload the page mid-test.
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
});

test("chat streams with a thinking line, then lands in the merged timeline", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await openApp(page);
  await expect(panel(page).getByTestId("tutor-empty")).toBeVisible();
  await send(page, "What does n do?");
  const msg = lastMessage(page);
  await expect(msg.getByTestId("thinking")).toBeVisible();
  await expect(msg.getByTestId("turn-phase")).toBeVisible();
  await waitDone(page);
  await expect(msg).toContainText("n counts from zero");
  // The degree token is a chip, not raw markup.
  await expect(msg.locator('[data-token="deg"]').first()).toHaveText("1");
  await expect(msg).not.toContainText("[[deg");
  // Reload: the turn comes back from the server's timeline under "Today".
  await page.reload();
  await expect(panel(page).getByTestId("day-divider").filter({ hasText: "Today" })).toBeVisible();
  await expect(lastMessage(page)).toContainText("n counts from zero");
  expect(errors).toEqual([]);
});

test("Esc stops a slow answer and keeps its text; Send again works", async ({ page }) => {
  await openApp(page);
  await send(page, "Tell me slowly #slow");
  const msg = lastMessage(page);
  await expect(msg).toContainText("word 3", { timeout: 10_000 });
  await panel(page).getByTestId("composer").press("Escape");
  await expect(msg).toHaveAttribute("data-status", "error");
  await expect(msg.getByTestId("turn-error")).toHaveAttribute("data-kind", "aborted");
  await expect(msg).toContainText("Slowly 1");
  await expect(msg.getByRole("button", { name: "Send again" })).toBeVisible();
  // The panel is still usable.
  await send(page, "And now quickly");
  await waitDone(page);
  await expect(lastMessage(page)).toHaveAttribute("data-status", "done");
});

test("errors: a rate limit cools down, overload offers Retry, auth points to Settings", async ({ page }) => {
  // The page's clock runs as usual; it is only moved past the overload cool-down at the end (no audio plays here).
  await page.clock.install();
  await openApp(page);
  await send(page, "Hello #error");
  await waitDone(page);
  await expect(lastMessage(page).getByTestId("turn-error")).toHaveAttribute("data-kind", "rate_limit");
  await expect(lastMessage(page)).toContainText(/Cooling down — 0:(1|2)\d/);

  await send(page, "Hello #error:auth");
  await waitDone(page);
  await expect(lastMessage(page).getByRole("link", { name: "Open Settings › Tutor" })).toBeVisible();

  await send(page, "#empty");
  await waitDone(page);
  await expect(lastMessage(page)).toContainText("Claude had nothing to add");

  // Last, because the clock jump below puts the page's time ahead of the server's for the turns after it.
  await send(page, "Hello #error:overloaded");
  await waitDone(page);
  const busy = lastMessage(page);
  await expect(busy.getByTestId("turn-error")).toHaveAttribute("data-kind", "overloaded");
  await expect(busy).toContainText("Claude was interrupted (overloaded)");
  // The server asked for a pause (retryAfterSec): the cool-down runs out, then Retry sends the turn again.
  await expect(busy).toContainText("Cooling down");
  // The cool-down is the panel's own timer (Date.now and a 1-s setTimeout): jump the page's clock past the
  // server's 20-s pause instead of waiting it out, then Retry must be there.
  await page.clock.fastForward(25_000);
  await expect(busy.getByRole("button", { name: "Retry" })).toBeVisible({ timeout: 45_000 });
  await busy.getByRole("button", { name: "Retry" }).click();
  await waitDone(page);
  await expect(lastMessage(page).getByTestId("turn-error")).toHaveAttribute("data-kind", "overloaded");

  // HEAD sent the auth and empty turns after the retried one: the panel still sends after a retry. Counted, not read
  // from the last message, because the page's clock is now ahead of the server's turn times.
  const empties = panel(page).getByText("Claude had nothing to add");
  const before = await empties.count();
  await send(page, "#empty");
  await waitDone(page);
  await expect(empties).toHaveCount(before + 1);
});

/**
 * The lesson player starts a lesson by opening it; a fresh profile has U01.L01 locked behind U00, whose content is
 * another author's work in progress. The spec opens it the way the player's first step would leave it.
 */
function openLesson(id: string, step: string) {
  execFileSync("sqlite3", [
    `${stack.dataDir}/oak.db`,
    `INSERT OR REPLACE INTO lesson_progress (lesson_id, status, current_step, updated_at) VALUES ('${id}', 'in_progress', '${step}', '2026-11-11T09:00:00.000Z')`,
  ]);
}

test("a delayed Reveal belongs to the step that asked, including while the reply is streaming", async ({
  page,
}) => {
  await openApp(page);
  await setSubject(page, LESSON);
  let release = () => {};
  const delay = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/tutor/chat", async (route) => {
    await delay;
    await route.continue();
  });
  const pending = page.waitForRequest("**/api/tutor/chat");
  await send(page, "I tried leaving a rest. Can I see it? #reveal");
  await pending;
  await setSubject(page, { ...LESSON, stepId: "S7" });
  release();
  await expect(lastMessage(page)).toContainText("This reply is about S6.");
  await waitDone(page);
  await expect(lastMessage(page)).toContainText("This reply is about S6.");
  await expect(lastMessage(page).getByTestId("reveal")).toHaveCount(0);
  await setSubject(page, LESSON);
  await expect(lastMessage(page).getByTestId("reveal")).toBeVisible();
});

test("Make shares only the current check that the learner included", async ({ page }) => {
  await openApp(page);
  await setSubject(page, {
    ...LESSON,
    stepId: "S8",
    stepKind: "make",
    graded: false,
    lastResult: {
      ...(LESSON.lastResult as object),
      exerciseId: "U01.L01/S8",
      rubric: [{ ruleId: "every-beat", ok: true, required: true }],
    },
  });
  await send(page, "I want a steady pulse. What could I change? #echo");
  await expect(lastMessage(page)).toContainText("in every bar (required): met");
  await waitDone(page);
  await panel(page).locator('[data-chip="result"]').click();
  await send(page, "I want to work out the checks myself. #echo");
  await expect(lastMessage(page)).toContainText("in every bar (required): no check shared");
  await waitDone(page);
  await expect(lastMessage(page)).not.toContainText("checker:");
});

test("hint ladder, Explain my mistake and Reveal on a graded lesson step", async ({ page }) => {
  openLesson("U01.L01", "S6");
  await openApp(page);
  await setSubject(page, LESSON);
  const chips = panel(page).getByTestId("context-chips");
  await expect(chips).toContainText("U01.L01 · S6");
  await expect(chips).toContainText("Hints 0/4");
  const actions = panel(page).getByTestId("quick-actions");
  await expect(actions).toContainText("opens hint 1 of 4 on this step.");
  await actions.getByRole("button", { name: "Hint 1 of 4" }).click();
  await waitDone(page);
  await expect(lastMessage(page)).toContainText("Which beat feels empty");
  // The server advanced the rung; the chips and the next action say so.
  await expect(chips).toContainText("Hints 1/4");
  await actions.getByRole("button", { name: "Hint 2 of 4" }).click();
  await waitDone(page);
  await expect(lastMessage(page).locator('[data-token="bars"]')).toHaveText("bar 2");
  await expect(chips).toContainText("Hints 2/4");
  // Explain my mistake counts as a hint.
  await expect(actions).toContainText("Either one opens hint 3 of 4 on this step.");
  await actions.getByRole("button", { name: "Explain my mistake" }).click();
  await waitDone(page);
  await expect(lastMessage(page)).toContainText("bracket");
  await expect(chips).toContainText("Hints 3/4");
  await expect(actions.getByRole("button", { name: "Hint 3 again" })).toBeVisible();

  // Asking for the answer: one sentence and the Reveal (hint 4) button, which records hint 4 through steps.hint.
  await send(page, "Just tell me the answer #reveal");
  await waitDone(page);
  // Before two checks the server keeps hint 4 shut, and the panel says why.
  await lastMessage(page).getByTestId("reveal").click();
  await page.getByRole("button", { name: "Reveal the answer" }).click();
  await expect(lastMessage(page).getByTestId("reveal-problem")).toContainText("checked this step twice");
  // Two checks later (the lesson player records them), the reveal goes through.
  execFileSync("sqlite3", [
    `${stack.dataDir}/oak.db`,
    "UPDATE step_state SET attempts = 2 WHERE lesson_id = 'U01.L01' AND step_id = 'S6'",
  ]);
  await lastMessage(page).getByTestId("reveal").click();
  await page.getByRole("button", { name: "Reveal the answer" }).click();
  await expect(lastMessage(page)).toContainText("Hint 4 is open in the lesson");
  const state = await page.request.get(`${API}/api/lessons/U01.L01/steps/S6`, { headers: HEADERS });
  expect((await state.json()).rung).toBe(4);
});

test("drafts and recall stay on the original step, contexts stay with their own thread", async ({ page }) => {
  await openApp(page);
  await setSubject(page, LESSON);
  const chat = panel(page);
  const box = chat.getByTestId("composer");
  const code = chat.locator('[data-chip="code"]');
  await code.click();
  await box.fill("Should I move my second kick?");
  await chat.locator('[data-thread="general"]').click();
  await expect(box).toHaveValue("");
  await send(page, "Name one thing I should listen for.");
  await waitDone(page);
  await chat.locator('[data-thread="subject"]').click();
  await expect(box).toHaveValue("Should I move my second kick?");
  await expect(code).toHaveAttribute("aria-pressed", "false");
  await setSubject(page, { ...LESSON, stepId: "S5" });
  await expect(box).toHaveValue("");
  await box.press("ArrowUp");
  await expect(box).toHaveValue("");
  await chat.locator('[data-thread="general"]').click();
  await box.press("ArrowUp");
  await expect(box).toHaveValue("Name one thing I should listen for.");
  await setSubject(page, {
    thread: { subjectKind: "checkpoint", subjectId: "U01.CP" },
    title: "Checkpoint",
    tutorOpen: false,
  });
  await expect(box).toBeDisabled();
  await expect(box).toHaveValue("");
  await expect(chat.locator('[data-thread="general"]')).toHaveCount(0);
  await setSubject(page, LESSON);
  await expect(box).toHaveValue("Should I move my second kick?");
  await expect(code).toHaveAttribute("aria-pressed", "false");
});

test("ear practice is a local Strudel comparison and an optional editable follow-up", async ({ page }) => {
  await openApp(page);
  await setSubject(page, LESSON);
  const chat = panel(page);
  const box = chat.getByTestId("composer");
  const sent: string[] = [];
  page.on("request", (r) => r.url().includes("/api/tutor/") && r.method() === "POST" && sent.push(r.url()));
  await box.fill("I lost the pulse.");
  await chat.getByRole("button", { name: "Ear practice" }).click();
  const ear = chat.getByTestId("ear-practice");
  await expect(ear.getByRole("combobox")).toHaveValue("U01");
  await expect(ear.getByRole("button", { name: "I hear it in loop 1" })).toBeDisabled();
  await expect(ear.locator("code")).toHaveCount(0);
  await ear.getByRole("button", { name: "Play loop 1" }).click();
  await expect(ear.getByRole("button", { name: /Replay loop 1/ })).toBeVisible({ timeout: 15000 });
  await ear.getByRole("button", { name: "Slow to 75%" }).click();
  await ear.getByRole("button", { name: "Play loop 2" }).click();
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (
              globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
            ).__oakStrudel?.master.level().rms ?? -1,
        ),
      { intervals: [50, 80, 100], timeout: 4200 },
    )
    .toBeGreaterThan(0.005);
  await expect(ear.getByRole("button", { name: /Replay loop 2/ })).toBeVisible({ timeout: 10000 });
  await ear.getByRole("button", { name: /Show the two/ }).click();
  await expect(ear.locator("code")).toHaveCount(2);
  await expect(ear).toContainText("start with bar 2");
  await expect(ear).not.toContainText("Try it yourself.");
  await ear.getByRole("button", { name: "Play loop 3" }).click();
  await expect(ear.locator('[data-score="C"]')).toContainText("bd hh hh ~", { timeout: 10000 });
  await expect(ear).toContainText("Try it yourself.");
  await page.screenshot({ path: `${SHOTS}/ear-practice.png` });
  await ear.getByRole("button", { name: "Draft a follow-up question" }).click();
  await expect(box).toBeFocused();
  await expect(box).toHaveValue(/^I lost the pulse\.\nI compared/);
  const drafted = await box.inputValue();
  await chat.getByRole("button", { name: "Ear practice" }).click();
  await expect(ear.locator("code")).toHaveCount(3);
  await ear.getByRole("button", { name: "Write a fresh loop by ear" }).click();
  await expect(ear.getByRole("textbox", { name: "Your Strudel line" })).toBeVisible();
  await ear.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(ear.getByRole("button", { name: "Return to my writing" })).toBeVisible();
  await expect(ear.getByRole("button", { name: "Return to full speed" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await ear.getByRole("button", { name: "Draft a follow-up question" }).click();
  await expect(box).toHaveValue(drafted);
  await chat.getByRole("button", { name: "Ear practice" }).click();
  await ear.getByRole("button", { name: "Try this pair again" }).click();
  await expect(ear.locator("code")).toHaveCount(0);
  await chat.getByRole("button", { name: "Back to chat" }).click();
  await expect(chat.locator('[data-chip="hints"]')).toContainText("0/4");
  expect(sent).toEqual([]);
});

test("ear practice transfers a repair to a fresh loop, then a reply and an editable question", async ({
  page,
}) => {
  test.setTimeout(120000);
  await openApp(page);
  await setSubject(page, LESSON);
  const sent: string[] = [];
  page.on(
    "request",
    (r) =>
      r.method() === "POST" &&
      /\/api\/(?:tutor|listening|lessons|sketches)\//.test(r.url()) &&
      sent.push(r.url()),
  );
  const chat = panel(page);
  const choose = (name: string) => chat.getByRole("button", { name, exact: true });
  await choose("Ear practice").click();
  await choose("Write by ear").click();
  const exercise = chat.getByRole("region", { name: "Write by ear" });
  const line = exercise.getByRole("textbox", { name: "Your Strudel line" });
  const check = choose("Check by ear");
  await expect(check).toBeDisabled();
  const count = exercise.getByLabel("Count in one bar");
  await expect(count).toHaveValue("");
  await count.selectOption("4");
  await choose("Hear new loop").click();
  await expect(exercise.locator("[data-count-at][aria-current=step]")).toHaveCount(1, { timeout: 15000 });
  await expect(exercise.locator("[data-pulse][data-current]")).toHaveCount(0);
  await expect(exercise.locator("[data-pulse][data-current]")).toHaveCount(1, { timeout: 6000 });
  await expect(choose("Replay loop")).toBeVisible({ timeout: 15000 });
  await choose("Play mine").click();
  await expect(check).toBeEnabled({ timeout: 10000 });
  await check.click();
  const beat = exercise.getByRole("status");
  await expect(beat).toContainText(/Bar 1 · beat (2|4)/);
  const gap = (await beat.textContent())?.includes("beat 2") ? 2 : 4;
  const take = (missing: number) => (missing === 2 ? 'drums: s("bd ~ sd hh")' : 'drums: s("bd hh sd ~")');
  await choose("Listening tip").click();
  await choose("Show one way to play it").click();
  await expect(exercise.locator("code")).toHaveText(take(gap));
  await line.fill(take(gap));
  await expect(check).toBeDisabled();
  await choose("Play mine").click();
  await check.click();
  await expect(beat).toContainText("played the example");
  await choose("Try another loop").click();
  await expect(exercise.locator("code")).toHaveCount(0);
  await expect(check).toBeDisabled();
  await choose("Start with a rest").click();
  await expect(line).toHaveValue('drums: s("~")');
  await choose("Hear new loop").click();
  await line.fill('drums: s("bd ~ sd ~")');
  await expect(choose("Replay loop")).toBeVisible({ timeout: 10000 });
  await choose("Play mine").click();
  await expect(check).toBeEnabled({ timeout: 10000 });
  await expect(choose("First draft then match")).toHaveCount(0);
  await line.fill(take(gap === 2 ? 4 : 2));
  await expect(choose("Replay loop")).toBeVisible({ timeout: 10000 });
  await choose("Play mine").click();
  await check.click();
  await expect(beat).toContainText("pattern matches");
  await choose("First draft then match").click();
  await expect(exercise.locator("[data-pulse]")).toHaveCount(8);
  await expect(choose("First draft then match")).toBeVisible({ timeout: 15000 });
  await choose("Write a reply").click();
  const reply = exercise.getByRole("textbox", { name: "Your reply" });
  await reply.fill('drums: s("hh ~ bd sd")');
  await count.selectOption("4");
  await choose("Play both").click();
  await expect(exercise.locator("[data-pulse]")).toHaveCount(8);
  await expect(choose("What changed?")).toBeEnabled({ timeout: 12000 });
  await choose("What changed?").click();
  await expect(beat).toContainText("beat 1");
  await exercise
    .getByLabel("What did you keep, and why?")
    .fill("I kept four slots, but let the kick arrive later.");
  await page.screenshot({ path: `${SHOTS}/ear-reply.png` });
  const save = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/sketches"));
  await choose("Save both lines and my note in Studio").click();
  const body = (await save).postDataJSON();
  expect(body.code).toContain("arrange(");
  expect(body.code).toContain('s("hh ~ bd sd")');
  expect(body.analysis.bars).toBe(2);
  expect(body.code).not.toContain("rim");
  expect(body.note).toContain("let the kick arrive later");
  expect(body.note).toContain("First match · Original speed, without tips or corrections");
  expect(body.note).toContain("Added a sound");
  expect(body.note).toContain("First draft · No listening aids recorded");
  expect(body.note).not.toContain("Example");
  expect(body.tutorAssisted).toBe(false);
  expect(body.flags.previewTools.length).toBeGreaterThan(0);
  await expect(choose("Saved in Studio")).toBeDisabled();
  const reflection = exercise.getByLabel("What did you keep, and why?");
  const originalNote = await reflection.inputValue();
  const revisedNote = "I let the kick arrive later so the first hi-hat can stand alone.";
  await reflection.fill(revisedNote);
  await expect(exercise).toContainText("Your note has changed.");
  await expect(choose("Save edits as a new sketch")).toBeEnabled();
  await reflection.fill(originalNote);
  await expect(choose("Saved in Studio")).toBeDisabled();
  await reflection.fill(revisedNote);
  const revisedSave = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/sketches"));
  await choose("Save edits as a new sketch").click();
  const revisedBody = (await revisedSave).postDataJSON();
  expect(revisedBody.note).toContain(revisedNote);
  expect(revisedBody.code).toEqual(body.code);
  await expect(choose("Saved in Studio")).toBeDisabled();
  await expect(page).toHaveURL(/\/settings\/about/);
  await choose("Draft a question with my note").click();
  const composer = chat.getByTestId("composer");
  await expect(composer).toHaveValue(/let the kick arrive later/);
  await expect(composer).not.toHaveValue(/drums:/);
  await expect(chat.locator('[data-chip="hints"]')).toContainText("0/4");
  await choose("Ear practice").click();
  await expect(reply).toHaveValue('drums: s("hh ~ bd sd")');
  await choose("Return to loop 1").click();
  await expect(line).toHaveValue(take(gap));
  expect(sent).toEqual([]);
});

test("ear practice follows the editor meter until the student starts writing", async ({ page }) => {
  await openApp(page);
  const piece = {
    thread: { subjectKind: "sketch", subjectId: "sk_study" },
    title: "Test waltz",
    tutorOpen: true,
    code: "",
  };
  await setSubject(page, piece);
  const chat = panel(page);
  await chat.getByRole("button", { name: "Ear practice", exact: true }).click();
  const ear = chat.getByTestId("ear-practice");
  const topic = ear.getByRole("combobox", { name: /Compare two loops|Choose a listening skill/ });
  await expect(topic).toHaveValue("U07");
  await setSubject(page, { ...piece, editor: { slug: "song", meter: "3/4" } });
  await expect(topic).toHaveValue("U07.L09");
  await ear.getByRole("button", { name: "Play loop 1" }).click();
  await expect(ear.getByRole("button", { name: "Replay loop 1" })).toBeVisible({ timeout: 15000 });
  await ear.getByRole("button", { name: "Write by ear" }).click();
  const line = ear.getByRole("textbox", { name: "Your Strudel line" });
  await line.fill('note("a4 g4 c4")');
  await chat.getByRole("button", { name: "Back to chat" }).click();
  await setSubject(page, { ...piece, editor: { slug: "song", meter: "6/8" } });
  await chat.getByRole("button", { name: "Ear practice", exact: true }).click();
  await expect(topic).toHaveValue("U07.L09");
  await expect(line).toHaveValue('note("a4 g4 c4")');
  await ear.getByRole("button", { name: /Practise 6\/8/ }).click();
  await expect(topic).toHaveValue("U13.L04");
  await ear.getByRole("button", { name: "Compare", exact: true }).click();
  const along = ear.getByTestId("count-along");
  await expect(along.locator("[data-pulse]")).toHaveText(["1", "la", "li", "2", "la", "li"]);
  await along.getByLabel("Count me in").check();
  await ear.getByRole("button", { name: "Play loop 1" }).click();
  await expect(along).toContainText("Counting in", { timeout: 15000 });
  await expect(along.locator('[aria-current="step"]')).toHaveCount(1);
  await expect(along).toContainText("Bar 1 of 2");
  await ear.getByRole("button", { name: "Write by ear" }).click();
  await line.fill('note("e4@3 ~ ~ d4")');
  await ear.getByRole("button", { name: /Resume 3\/4/ }).click();
  await expect(line).toHaveValue('note("a4 g4 c4")');
  await ear.getByRole("button", { name: /Practise 6\/8/ }).click();
  await expect(line).toHaveValue('note("e4@3 ~ ~ d4")');
});

test("ear practice with tutor off still plays locally, closes on a checkpoint and never asks a provider", async ({
  page,
}) => {
  await setBackend(page, "off");
  try {
    await useUiPrefs(page, { theme: "bark" });
    await page.addInitScript(
      (key) =>
        localStorage.setItem(
          key,
          JSON.stringify({ ...JSON.parse(localStorage.getItem(key) || "{}"), tutorOpen: true }),
        ),
      PREFS_KEY,
    );
    await page.goto("/settings/about");
    await page.waitForFunction(() => "__oakTutor" in window);
    await expect(page.getByTestId("tutor-status")).toHaveAttribute("data-state", "off", { timeout: 15000 });
    const chat = panel(page);
    const sent: string[] = [];
    page.on("request", (r) => r.url().includes("/api/tutor/") && r.method() === "POST" && sent.push(r.url()));
    await setSubject(page, {
      ...LESSON,
      lessonId: "U03.L04",
      thread: { subjectKind: "lesson", subjectId: "U03.L04" },
    });
    await chat.getByRole("button", { name: "Ear practice" }).click();
    const ear = chat.getByTestId("ear-practice");
    await expect(ear.getByRole("combobox")).toHaveValue("U03");
    await ear.getByRole("combobox").selectOption("U05");
    for (const id of ["1", "2"]) {
      await ear.getByRole("button", { name: `Play loop ${id}` }).click();
      await expect(ear.getByRole("button", { name: new RegExp(`Replay loop ${id}`) })).toBeVisible({
        timeout: 15000,
      });
    }
    await ear.getByRole("button", { name: "I hear it in loop 2" }).click();
    if (await ear.getByText("Listen once more").isVisible())
      await ear.getByRole("button", { name: "I hear it in loop 1" }).click();
    await expect(ear).toContainText("D and A stay put");
    await ear.getByRole("button", { name: "Write by ear" }).click();
    await ear.getByRole("button", { name: "Listening tip" }).click();
    await expect(ear.getByRole("textbox", { name: "Your Strudel line" })).toBeVisible();
    await ear.getByRole("button", { name: "Hear new loop" }).click();
    await expect(ear.getByRole("button", { name: "Replay loop" })).toBeVisible({ timeout: 15000 });
    await expect(ear.getByRole("button", { name: /Draft a follow/ })).toHaveCount(0);
    await ear.getByRole("button", { name: "Compare", exact: true }).click();
    await expect(ear).toContainText("D and A stay put");
    await expect(ear.getByRole("button", { name: /Draft a follow/ })).toHaveCount(0);
    await ear.getByRole("button", { name: "Play loop 3" }).click();
    await setSubject(page, {
      thread: { subjectKind: "checkpoint", subjectId: "U01.CP" },
      title: "Checkpoint",
      tutorOpen: false,
    });
    await expect(ear).toHaveCount(0);
    await expect(chat.getByRole("button", { name: "Ear practice" })).toHaveCount(0);
    expect(sent).toEqual([]);
  } finally {
    await setBackend(page, "auto");
  }
});

test("context chips: switching one off really leaves it out of the request", async ({ page }) => {
  await openApp(page);
  await setSubject(page, {
    ...LESSON,
    thread: { subjectKind: "lesson", subjectId: "U02.L01" },
    lessonId: "U02.L01",
    stepId: "S1",
    graded: false,
  });
  const bodies: string[] = [];
  page.on(
    "request",
    (r) => r.url().includes("/api/tutor/") && r.method() === "POST" && bodies.push(r.postData() ?? ""),
  );
  await panel(page).locator('[data-chip="code"]').click();
  await expect(panel(page).locator('[data-chip="code"]')).toHaveAttribute("aria-pressed", "false");
  await expect(panel(page).locator('[data-chip="step"]')).not.toHaveAttribute("aria-pressed");
  await send(page, "Why four beats?");
  await waitDone(page);
  const body = JSON.parse(bodies.at(-1) ?? "{}");
  expect(body.learnerCode).toBeUndefined();
  expect(body.graderResult).toBeDefined();
  expect(body.stepId).toBe("S1");
});

test("cards: Preview-only on a graded step, Preview plays (RMS), applicable in General", async ({ page }) => {
  await openApp(page);
  await setSubject(page, { ...LESSON, thread: { subjectKind: "lesson", subjectId: "U01.L01" } });
  // Tool activity shows while Claude works, in fixed words: nothing the tool saw.
  await send(page, "Check my progress #tool #slow");
  await expect(lastMessage(page).getByTestId("tool-activity")).toContainText("Looked at your progress");
  await expect(lastMessage(page).getByTestId("tool-activity")).not.toContainText(/score|rung|progress:/);
  await panel(page).getByTestId("composer").press("Escape");
  await expect(lastMessage(page).getByTestId("tool-activity")).toBeVisible();
  await send(page, "Show me an idea #card");
  await waitDone(page);
  const msg = lastMessage(page);
  const card = msg.getByTestId("code-card");
  await expect(card).toHaveAttribute("data-apply", "preview_only");
  await expect(card.getByTestId("preview-only")).toContainText("Try it yourself first, or take hint 4.");
  await expect(card.getByRole("button", { name: /Copy|Apply/ })).toHaveCount(0);
  expect(await card.getByTestId("card-code").evaluate((el) => getComputedStyle(el).userSelect)).toBe("none");
  await card.getByRole("button", { name: "Diff" }).click();
  await expect(card.locator("ins").first()).toBeVisible();
  await card.getByRole("button", { name: "Code" }).click();

  await card.getByRole("button", { name: /^Preview / }).click();
  await expect(card.getByRole("button", { name: /^Stop preview/ })).toBeVisible({ timeout: 30_000 });
  let max = 0;
  for (let i = 0; i < 20; i++) {
    max = Math.max(
      max,
      await page.evaluate(
        () =>
          (
            globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
          ).__oakStrudel?.master.level().rms ?? -1,
      ),
    );
    await page.waitForTimeout(100);
  }
  expect(max).toBeGreaterThan(0.01);
  await card.getByRole("button", { name: /^Stop preview/ }).click();
  await expect(card.getByRole("button", { name: /^Preview / })).toBeVisible();

  // In the General thread the same card is applicable: Copy and Apply to new sketch, which opens Studio.
  await panel(page).locator('[data-thread="general"]').click();
  await send(page, "An idea for my sketchbook #card");
  await waitDone(page);
  const free = lastMessage(page).getByTestId("code-card");
  await expect(free).toHaveAttribute("data-apply", "applicable");
  await expect(free.getByRole("button", { name: "Copy" })).toBeVisible();
  await free.getByRole("button", { name: "Apply to new sketch" }).click();
  await expect(page).toHaveURL(/\/studio\/[^/]+$/, { timeout: 15_000 });
});

test("music tokens: every kind renders as a chip with a definition; bars loop in the Workbench", async ({
  page,
}) => {
  await openApp(page);
  await send(page, "Walk me through it #long");
  await waitDone(page);
  const msg = lastMessage(page);
  for (const kind of ["deg", "rn", "note", "chord", "bars", "tool", "term"])
    await expect(msg.locator(`[data-token="${kind}"]`).first()).toBeVisible();
  // Wave 4: numerals before U06.L02 (a fresh learner) wear the preview badge.
  await expect(msg.locator('[data-token="rn"]').nth(2)).toHaveText("V7preview");
  await expect(msg.locator('[data-token="note"]')).toHaveText("E4");
  // A term beyond the learner's vocabulary carries the preview badge; hover shows its definition.
  const term = msg.locator('[data-token="term"]');
  await expect(term).toContainText("preview");
  await term.hover();
  await expect(page.getByRole("tooltip")).toContainText("cadence");
  // A locked tool links to the Toolbox and says so.
  await expect(msg.locator('[data-token="tool"]').first()).toHaveAttribute("href", "/toolbox/tb.scale");
  // Bars dispatch the Workbench event when no surface hosts them.
  const got = await page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        window.addEventListener("oak:tutor-bars", (e) => resolve((e as CustomEvent).detail), { once: true });
        (document.querySelector('[data-testid="tutor-chat"] [data-token="bars"]') as HTMLElement).click();
      }),
  );
  expect(got).toEqual({ from: 1, to: 2 });
  // The learner's own words render as text, never as HTML.
  await send(page, '<img src=x onerror="window.__pwned=1"> **hi**');
  await waitDone(page);
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  await expect(panel(page).getByText('<img src=x onerror="window.__pwned=1"> **hi**')).toBeVisible();
});

test("no listening note on a sketch; a capstone review rendered from the schema", async ({ page }) => {
  await openApp(page);
  // A sketch and a saved C0 draft, as Studio and the capstone workspace would make them.
  const sk = await page.request.post(`${API}/api/sketches`, {
    headers: HEADERS,
    data: {
      title: "Four on the floor",
      originKind: "capstone",
      originId: "C0",
      sessionId: null,
      code: 'setcpm(96/4)\n\ndrums: s("bd*4, ~ sd ~ sd, hh*8")',
      bpm: 96,
      meter: "4/4",
      key: null,
      analysis: null,
      note: null,
      tutorAssisted: false,
      band: null,
      flags: { lockedTools: [], previewTools: [] },
      ranOk: true,
    },
  });
  expect(sk.ok(), await sk.text()).toBe(true);
  const sketch = (await sk.json()).sketch;
  // C0 opens after the U01 checkpoint, which a fresh profile has not passed: the spec puts the draft in place the
  // way the capstone workspace's first check would (capstone_state.sketch_id is what the review reads).
  execFileSync("sqlite3", [
    `${stack.dataDir}/oak.db`,
    `INSERT OR REPLACE INTO capstone_state (capstone_id, status, sketch_id, started_at, updated_at) VALUES ('C0', 'in_progress', '${sketch.id}', '2026-11-11T09:00:00.000Z', '2026-11-11T09:00:00.000Z')`,
  ]);

  await setSubject(page, {
    thread: { subjectKind: "sketch", subjectId: sketch.id },
    title: "Four on the floor",
    tutorOpen: true,
    sketchId: sketch.id,
    code: 'setcpm(96/4)\n\ndrums: s("bd*4, ~ sd ~ sd, hh*8")',
  });
  // The panel offers no Listening note on a sketch (owner, 2026-11-22).
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Listening note" })).toHaveCount(0);

  await setSubject(page, {
    thread: { subjectKind: "capstone", subjectId: "C0" },
    title: "C0 · First groove",
    tutorOpen: true,
    capstoneId: "C0",
    code: 'setcpm(96/4)\n\ndrums: s("bd*4, ~ sd ~ sd, hh*8")',
  });
  const request = panel(page).getByTestId("quick-actions").getByRole("button", { name: "Request review" });
  await panel(page).locator('[data-chip="code"]').click();
  await expect(request).toBeDisabled();
  await panel(page).locator('[data-chip="code"]').click();
  await expect(request).toBeEnabled();
  await request.click();
  await waitDone(page);
  const review = lastMessage(page).getByTestId("review");
  await expect(review).toContainText("Claude's comments never affect pass or fail.");
  const strengths = review.getByTestId("review-strengths").getByRole("listitem");
  expect(await strengths.count()).toBeGreaterThanOrEqual(2);
  await expect(strengths.first().locator('[data-token="bars"]')).toBeVisible();
  await expect(review.getByTestId("review-revisions").getByRole("listitem")).toHaveCount(1);
  await expect(review.getByTestId("review-revisions").getByTestId("code-card")).toHaveAttribute(
    "data-apply",
    "preview_only",
  );
  await expect(review.getByTestId("review-question")).toContainText("?");
  await expect(review.getByTestId("review-liner")).not.toBeEmpty();
  // "Mark done" on a revision (ux §6.5): a toggle, kept in this browser.
  const done = review.getByTestId("review-mark-done");
  await expect(done).toHaveText("Mark done");
  await done.click();
  await expect(done).toHaveAttribute("aria-pressed", "true");
  await expect(done).toHaveText("Done");
  await expect(review.getByTestId("review-revisions").getByRole("listitem").first()).toHaveAttribute(
    "data-done",
    "true",
  );
  for (const m of SCREENSHOT_MATRIX.slice(0, 2)) {
    await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), m.theme);
    await panel(page)
      .getByTestId("tutor-timeline")
      .evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
    await page.screenshot({ path: `${SHOTS}/review-${m.theme}-${m.width}x${m.height}.png` });
  }
  const remove = panel(page).getByRole("button", { name: /^Remove note/ });
  await expect(remove.first()).toBeVisible();
  const previous = await remove.count();
  await remove.first().click();
  await expect(remove).toHaveCount(previous - 1);
});

test("closed subjects and the tutor turned off are explained, never a dead panel", async ({ page }) => {
  await openApp(page);
  await setSubject(page, {
    thread: { subjectKind: "checkpoint", subjectId: "U01.CP" },
    title: "U01 checkpoint",
    tutorOpen: false,
  });
  await expect(panel(page).getByTestId("tutor-closed")).toContainText(
    "Checkpoint in progress. Claude reviews it with you afterwards.",
  );
  await expect(panel(page).getByTestId("composer")).toBeDisabled();
  await setSubject(page, {
    thread: { subjectKind: "drill", subjectId: "fam.pit.compare" },
    title: "Higher or lower",
    tutorOpen: false,
  });
  await expect(panel(page).getByTestId("tutor-closed")).toContainText("drill trials");
  // An ask while closed is a visible no-op.
  await page.evaluate(() =>
    (window as unknown as { __oakTutor: { askChat(t: string): unknown } }).__oakTutor.askChat("help"),
  );
  await expect(
    panel(page).getByRole("status").filter({ hasText: "checkpoints and drill trials are yours alone" }),
  ).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/closed-paper-1440x900.png` });

  await setBackend(page, "off");
  try {
    await page.goto("/settings/tutor");
    await expect(page.getByTestId("tutor-status")).toHaveAttribute("data-state", "off", { timeout: 40_000 });
    await expect(panel(page).getByTestId("tutor-off")).toContainText("without the tutor");
    await expect(panel(page).getByTestId("composer")).toBeDisabled();
    await expect(page.getByTestId("settings-tutor-status")).toContainText("Off");
    for (const theme of ["paper", "bark"] as const) {
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      await shoot(page, SHOTS, "settings-off", theme);
    }
  } finally {
    await setBackend(page, "auto");
  }
  await page.getByRole("button", { name: "Check again" }).first().click();
  await expect(page.getByTestId("tutor-status")).toHaveAttribute("data-state", "ready", { timeout: 40_000 });
});

test("Settings › Tutor: status, usage by kind, no cap, notes with Remove", async ({ page }) => {
  // The earlier review retracted its note in the panel. Give Settings its own.
  const text = seedReviewNote();
  await openApp(page);
  await page.goto("/settings/tutor");
  await expect(page.getByTestId("settings-tutor-status")).toContainText("Ready");
  await expect(page.getByTestId("settings-tutor-cost")).toContainText("Included in your Claude plan");
  await expect(page.getByTestId("usage-by-lane")).toContainText("Hints and Explain my mistake");
  await expect(page.getByText("never cut off")).toBeVisible();
  const notes = page.getByTestId("settings-notes");
  const remove = notes.getByRole("button", { name: `Remove note: ${text}`, exact: true });
  await expect(remove).toBeVisible();
  const before = await notes.getByRole("listitem").count();
  await remove.click();
  await expect(remove).toHaveCount(0);
  if (before === 1) await expect(page.getByTestId("notes-empty")).toBeVisible();
  else await expect(notes.getByRole("listitem")).toHaveCount(before - 1);
  for (const m of SCREENSHOT_MATRIX) {
    await page.setViewportSize({ width: m.width, height: m.height });
    await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), m.theme);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await shoot(page, SHOTS, "settings", m.theme);
  }
});

test("keyboard only: Mod+I, Enter, ↑ recall, Esc stop, Mod+I closes to the rail, resize with arrows", async ({
  page,
}) => {
  await openApp(page);
  // Start with the panel collapsed to its rail.
  await page.keyboard.press("ControlOrMeta+j");
  await expect(page.getByTestId("tutor-rail")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+i");
  const box = panel(page).getByTestId("composer");
  await expect(box).toBeFocused();
  await page.keyboard.type("Tell me slowly #slow");
  await page.keyboard.press("Enter");
  await expect(lastMessage(page)).toContainText("word 2", { timeout: 10_000 });
  await page.keyboard.press("Escape");
  await expect(lastMessage(page).getByTestId("turn-error")).toHaveAttribute("data-kind", "aborted");
  await expect(box).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(box).toHaveValue("Tell me slowly #slow");
  await box.fill("");
  // The splitter is focusable and moves with the arrow keys; the width is remembered.
  const sep = page.getByTestId("tutor-resize");
  await sep.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(sep).toHaveAttribute("aria-valuenow", "380");
  await page.reload();
  await expect(page.getByTestId("tutor-panel")).toHaveCSS("width", "380px");
  // The app after the reload is up as openApp waits for it, its keys mounted, before Mod+I is pressed: beside other
  // suites the panel was drawn before the key handler was, and the key was lost (corrections gate's run).
  await page.waitForFunction(() => "__oakTutor" in window);
  await expect(page.getByTestId("tutor-status")).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
  // Mod+I from inside the panel closes it.
  await panel(page).getByTestId("composer").focus();
  await page.keyboard.press("ControlOrMeta+i");
  await expect(page.getByTestId("tutor-rail")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+j");
  await expect(page.getByTestId("tutor-panel")).toBeVisible();
  // Visible focus on the chips.
  await setSubject(page, LESSON);
  await panel(page).locator('[data-chip="code"]').focus();
  await page.keyboard.press("Enter");
  await expect(panel(page).locator('[data-chip="code"]')).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Space");
  await expect(panel(page).locator('[data-chip="code"]')).toHaveAttribute("aria-pressed", "true");
});

test("reduced motion: the streaming indicators do not animate longer than 120 ms", async ({ page }) => {
  await openApp(page, "paper", "on");
  await send(page, "Tell me slowly #slow");
  const dot = lastMessage(page).getByTestId("turn-phase").locator("span").first();
  await expect(dot).toBeVisible();
  const anim = await dot.evaluate((el) => {
    const s = getComputedStyle(el);
    return { name: s.animationName, dur: s.animationDuration, count: s.animationIterationCount };
  });
  expect(anim.name === "none" || (Number.parseFloat(anim.dur) <= 0.12 && anim.count === "1")).toBe(true);
  await panel(page).getByTestId("composer").press("Escape");
});

for (const m of SCREENSHOT_MATRIX)
  test(`screenshots: panel in ${m.theme} at ${m.width}x${m.height}`, async ({ page }) => {
    await page.setViewportSize({ width: m.width, height: m.height });
    await openApp(page, m.theme);
    await setSubject(page, {
      ...LESSON,
      thread: { subjectKind: "lesson", subjectId: "U02.L01" },
      lessonId: "U02.L01",
      stepId: "S5",
    });
    await send(page, "Walk me through it #long #card #tool");
    await waitDone(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await panel(page)
      .getByTestId("tutor-timeline")
      .evaluate((el) => {
        el.scrollTop = 0;
      });
    await page.screenshot({ path: `${SHOTS}/panel-${m.theme}-${m.width}x${m.height}.png` });
    await panel(page)
      .getByTestId("tutor-timeline")
      .evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
    await page.screenshot({ path: `${SHOTS}/panel-${m.theme}-${m.width}x${m.height}-end.png` });
    // Focus ring on a token chip.
    await lastMessage(page).locator('[data-token="deg"]').first().focus();
    await page.screenshot({ path: `${SHOTS}/panel-focus-${m.theme}-${m.width}x${m.height}.png` });
  });

test("choosing Codex or Antigravity updates the tutor and preserves older replies' authors", async ({
  page,
}) => {
  await openApp(page);
  await send(page, "What does n do?");
  await waitDone(page);
  await expect(lastMessage(page)).toContainText("Claude");
  // The fake server signs in as Claude. Preserve the real settings write and emulate just the
  // availability of a signed-in external CLI, without depending on the machine's credentials.
  let selected: "codex-cli" | "agy-cli" | null = null;
  await page.route("**/api/settings/tutor", async (route) => {
    const response = await route.fetch();
    if (response.ok()) selected = route.request().postDataJSON().value.backend;
    await route.fulfill({ response });
  });
  await page.route(/\/api\/(?:health|tutor\/(?:status|usage))(?:\?|$)/, async (route) => {
    const response = await route.fetch();
    if (!selected || !response.ok()) return route.fulfill({ response });
    const json = await response.json();
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("health")) Object.assign(json, { tutor: "ready", tutorBackend: selected });
    if (path.endsWith("usage")) Object.assign(json, { activeBackend: selected, includedInPlan: false });
    if (path.endsWith("status")) {
      Object.assign(json, {
        active: selected,
        tutor: "ready",
        reason: "setting",
        guidance: null,
        model: selected.split("-")[0],
      });
      for (const b of json.backends) {
        b.active = b.id === selected;
        if (b.active) Object.assign(b, { ok: true, wired: true, reason: null, guidance: null });
      }
    }
    await route.fulfill({ response, json });
  });
  try {
    await page.goto("/settings/tutor");
    const selector = page.getByRole("combobox", { name: "Tutor provider" });
    await expect(selector).toHaveValue("auto");
    for (const [id, name, account] of [
      ["codex-cli", "Codex", "OpenAI"],
      ["agy-cli", "Antigravity", "Google"],
    ] as const) {
      await selector.selectOption(id);
      await expect(selector).toHaveValue(id);
      await expect(page.getByTestId("settings-tutor-status")).toContainText(name);
      await expect(page.getByTestId(`provider-${id}`)).toContainText("Answering");
      await expect(page.getByTestId("settings-tutor-cost")).toContainText(account);
      await expect(page.getByTestId("tutor-status")).toContainText(`${name} · ready`);
      await expect(panel(page).getByRole("textbox", { name: `Message ${name}` })).toBeVisible();
      await expect(lastMessage(page)).toContainText("Claude");
    }
  } finally {
    await setBackend(page, "auto");
  }
});

test("a longer answer keeps its ending when the student opens the Studio copy", async ({ page }) => {
  test.setTimeout(120000);
  await openApp(page);
  await setSubject(page, LESSON);
  const chat = panel(page);
  const choose = (name: string) => chat.getByRole("button", { name, exact: true });
  await choose("Ear practice").click();
  await chat.getByTestId("ear-practice").getByRole("combobox").selectOption("U03");
  await choose("Write by ear").click();
  const exercise = chat.getByRole("region", { name: "Write by ear" });
  const line = exercise.getByRole("textbox", { name: "Your Strudel line" });
  await choose("Hear new loop").click();
  await expect(choose("Replay loop")).toBeVisible({ timeout: 15000 });
  const ending = async (note: string, feedback: RegExp) => {
    await line.fill(`mel: note("e4 d4 g4 ${note}").s("vibes")`);
    await choose("Play mine").click();
    await expect(choose("Check by ear")).toBeEnabled({ timeout: 12000 });
    await choose("Check by ear").click();
    await expect(exercise.getByRole("status")).toContainText(feedback);
  };
  await ending("c4", /The pattern matches|Bar 1 · beat 4/);
  const home = await choose("Write a reply").isVisible();
  if (!home) await ending("e4", /You matched the loop after a correction/);
  await choose("Write a reply").click();
  await expect(exercise).toContainText(home ? "sounds unfinished" : "settle on C");
  const reply = exercise.getByRole("textbox", { name: "Your reply" });
  await reply.fill('mel: note("<[e4 d4 g4 a4] [g4 ~ d4 c4]>").s("vibes")');
  const length = exercise.getByLabel("Reply length");
  await expect(length).toContainText("Auto · 2 bars");
  await length.selectOption("1");
  await expect(exercise).toContainText("only the first bar");
  await length.selectOption("0");
  await choose("Play both").click();
  await expect(exercise.locator("[data-pulse]")).toHaveCount(12);
  await expect(exercise.locator('[data-pulse="10"][data-current]')).toBeVisible({ timeout: 15500 });
  await choose("What changed?").click();
  await expect(exercise.getByRole("status")).toContainText("Bar 1 · beat 4");
  const saving = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/sketches"));
  await choose("Save both lines in Studio").click();
  const body = (await saving).postDataJSON();
  expect(body.analysis.bars).toBe(3);
  expect(body.code).toContain("arrange([1, melCall], [2, melReply])");
  await exercise.getByRole("link", { name: "Open in Studio" }).click();
  await expect(page).toHaveURL(/\/studio\/[^/?]+$/);
  await expect(page.getByRole("textbox", { name: "Strudel code", exact: true })).toContainText("g4 ~ d4 c4", {
    timeout: 30000,
  });
});

test("Quick ear practice works from Practice with tutoring off, even after closing the drawer", async ({
  page,
}) => {
  await setBackend(page, "off");
  try {
    const posts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && /\/api\/(?:listening|tutor|srs)\//.test(r.url())) posts.push(r.url());
    });
    await page.goto("/practice");
    const start = page.getByRole("button", { name: "Quick ear practice", exact: true });
    await expect(start).toBeVisible({ timeout: 30000 });
    await start.click();
    const sheet = page.getByRole("dialog", { name: "Quick ear practice" });
    await sheet.getByRole("button", { name: "Write by ear" }).click();
    await expect(sheet).not.toContainText("return to chat");
    const line = sheet.getByRole("textbox", { name: "Your Strudel line" });
    const draft = 'drums: s("bd ~ hh ~")';
    await line.fill(draft);
    await sheet.getByRole("button", { name: "Hear new loop" }).click();
    await expect(sheet.getByRole("button", { name: "Stop", exact: true })).toBeVisible({ timeout: 15000 });
    await page.keyboard.press("Escape");
    await expect(sheet).not.toBeVisible();
    await expect(start).toBeFocused();
    await start.click();
    await expect(line).toHaveValue(draft);
    await expect(sheet.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
    await sheet.getByRole("button", { name: "Listening tip" }).click();
    await expect(sheet.getByRole("button", { name: /Draft a follow/ })).toHaveCount(0);
    expect(posts).toEqual([]);
  } finally {
    await setBackend(page, "auto");
  }
});

function seedReviewNote(): string {
  const text = "Keep the bass pulse when changing the last bar.";
  execFileSync("sqlite3", [
    `${stack.dataDir}/oak.db`,
    `INSERT INTO tutor_notes (id, day, subject_kind, subject_id, source, text, at)
     VALUES ('tn_settings', date('now'), 'capstone', 'C0', 'review', '${text}', strftime('%Y-%m-%dT%H:%M:%fZ'))`,
  ]);
  return text;
}
