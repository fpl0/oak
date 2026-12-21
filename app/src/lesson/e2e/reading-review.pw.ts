// Pin three draws so the learner can make deliberate errors. Actual widgets,
// editor, grader, staff, playback and answer review are all from the application.
import { rms } from "../../studio/e2e/helpers.ts";
import { expect, test } from "./support.ts";
import { reseedFresh, seed, setQuiet } from "./w3support.ts";

test.afterEach(async ({ request }) => {
  await reseedFresh(request);
});

test("hand-in unlocks a playable review that names the first note to fix and keeps the submitted code", async ({
  page,
}) => {
  test.setTimeout(90000);
  await seed(page, "after U02.L08");
  await setQuiet(page, true);
  const items = (
    [
      ["P02", "fam.pit.keyboard", 2, "black"],
      ["N02", "fam.not.read", 1, "treble"],
      ["N07", "fam.not.read", 4, "lead-sheet"],
    ] as const
  ).map(([skillId, familyId, level, category], idx) => ({
    idx,
    skillId,
    role: "gating",
    source: { kind: "family", familyId, level, category, seed: 42 },
    debt: false,
  }));
  const posted: number[][] = [];
  await page.route("**/api/checkpoints/U02.CP/start", (route) =>
    route.fulfill({ json: { cpId: "U02.CP", attemptNo: 1, startedAt: new Date().toISOString(), items } }),
  );
  await page.route("**/api/checkpoints/U02.CP/attempts", (route) => {
    const scores = (route.request().postDataJSON().items as { score: number }[]).map((x) => x.score);
    posted.push(scores);
    return route.fulfill({
      json: {
        cpId: "U02.CP",
        attemptNo: 1,
        score: scores.reduce((a, b) => a + b) / 3,
        passed: false,
        softPass: false,
        softPassOffered: false,
        perSkill: items.map(({ role, skillId, idx }) => ({
          role,
          skillId,
          items: 1,
          mean: scores[idx],
          ok: (scores[idx] ?? 0) >= 0.7,
        })),
        repairQueue: [],
        debts: [],
        opened: [],
        unlocks: [],
      },
    });
  });
  await page.goto("/checkpoint/U02");
  await page.getByTestId("start-checkpoint").click();
  const review = page.getByTestId("checkpoint-answers");
  const save = async () => {
    await page.getByTestId("check").click();
    await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "saved");
    await expect(review).toHaveCount(0);
    await page.getByTestId("next-item").click();
  };
  await expect(page.getByTestId("key-highlight")).toBeVisible();
  await page.getByPlaceholder("Note name").fill("G");
  await save();
  await page.getByTestId("previous-item").click();
  await expect(page.getByPlaceholder("Note name")).toHaveValue("G");
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "saved");
  await page.getByTestId("next-item").click();
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  // The text is an octave low. Only its actual performance has the one-note D5/B4 mismatch.
  const draft = 'mel: note("<[g3 b3 c4 a3] [g3 d4 e4 ~]>").s("piano").transpose(12)';
  await page.keyboard.insertText(draft);
  await save();
  await expect(page.getByTestId("trial-staff").locator("svg").first()).toBeVisible();
  await expect(page.getByText(/Read bar 4. Type the chord symbol/).first()).toBeVisible();
  await expect(page.getByTestId("stimulus")).toHaveCount(0);
  await page.getByTestId("lesson-step").getByRole("textbox").fill("Em B4");
  await save();
  await expect(review).toHaveCount(0);
  await page.getByTestId("hand-in").click();
  await expect(review).toContainText("2 to revisit");
  expect(posted).toHaveLength(1);
  expect(posted[0]).toEqual([0, 6 / 7, 1]);
  await review.getByRole("button", { name: /Review my answers/ }).click();
  const detail = review.getByTestId("answer-detail");
  await expect(detail.getByTestId("key-highlight")).toBeVisible();
  await expect(detail).toContainText("Your answer · G");
  await expect(detail).toContainText("highlighted key is F");
  await review.locator('[data-review-item="2"] button').first().click();
  await expect(detail.getByTestId("trial-staff").locator("svg").first()).toBeVisible();
  await expect(detail.locator("figure pre")).toHaveText(draft);
  await expect(detail).toContainText("bar 2, beat 2");
  await expect(detail).toContainText(/D5.*B4/);
  await detail.getByText("See one way to write it").click();
  await expect(detail.locator("details pre")).toContainText("g4 b4 e5 ~");
  const play = detail.getByRole("button", { name: "Hear the music" });
  await detail.getByRole("button", { name: "Hear the tune, then my notes" }).click();
  expect(await rms(page, 1300)).toBeGreaterThan(0.001);
  await page.waitForTimeout(5400);
  expect(await rms(page, 850)).toBeGreaterThan(0.001);
  await review.locator('[data-review-item="3"] button').first().click();
  await expect(detail).toContainText("Your answer · Em B4");
  await expect(detail.getByTestId("trial-staff").locator("svg").first()).toBeVisible();
  await expect.poll(() => rms(page, 250)).toBeLessThan(0.0001);
  await play.click();
  expect(await rms(page, 1200)).toBeGreaterThan(0.001);
  await review.getByRole("button", { name: /Close answer review/ }).click();
  await expect.poll(() => rms(page, 250)).toBeLessThan(0.0001);
  expect(posted).toHaveLength(1);
});

test("the first real melody placement keeps one bar, its key and the written answer across a reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 930, height: 680 });
  await seed(page, "after U04.L01");
  await setQuiet(page, true);
  await page.goto("/checkpoint/U03");
  const button = page.getByTestId("start-checkpoint");
  const open = async () => {
    const start = page.waitForResponse("**/api/checkpoints/U03.CP/start");
    await button.click();
    return (await (await start).json()) as import("@oak/api").CheckpointAttemptStart;
  };
  const first = await open();
  const tune = first.items.find(
    (i) => i.source.kind === "family" && i.source.familyId === "fam.mel.dictation",
  );
  if (tune?.source.kind !== "family") throw Error("missing the E07 placement");
  expect(tune.role).toBe("level-setting");
  expect(tune.source.level).toBe(4);
  expect(tune.source.openCategories).not.toContain("two-bars");
  for (let i = 0; i < tune.idx; i++) {
    await expect(page.getByTestId("lesson-step")).toHaveAttribute("data-step", `I${i + 1}`);
    await page.getByTestId("skip-item").click();
  }
  await expect(page.getByTestId("lesson-step")).toHaveAttribute("data-step", `I${tune.idx + 1}`);
  await expect(page.getByText(/After the opening chords.*one bar/).first()).toBeVisible();
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await expect(editor).toContainText('n("~ ~ ~ ~").scale(');
  await expect(page.getByText("See one way to write it")).toHaveCount(0);
  const own = `${((await editor.textContent()) ?? "").replace("~ ~ ~ ~", "0 1 4 2")}.slow(2)`;
  await page.getByTestId("stimulus").getByRole("button").first().click();
  expect(await rms(page, 1100)).toBeGreaterThan(0.001);
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(own);
  await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "saved");
  const submitted = () =>
    page.evaluate(
      ({ idx, attempt }) => {
        const records =
          JSON.parse(localStorage.getItem(`oak.checkpoint.U03.CP.${attempt}`) ?? "{}").records ?? [];
        return records.find((r: { idx: number }) => r.idx === idx);
      },
      { idx: tune.idx, attempt: first.attemptNo },
    );
  const take = await submitted();
  expect(take.played.map((e: { t: number }) => e.t)).toEqual([0, 0.5]);
  // A reload before any new edit resumes on the next item; jumping back via the rail shows the saved answer.
  await page.reload();
  await expect(button).toContainText("Continue where you were");
  expect(await open()).toEqual(first);
  await page.locator(`[data-rail-step="${tune.idx}"]`).click();
  await expect(editor).toHaveText(own);
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "saved");
  expect(await submitted()).toEqual(take);
  await page
    .getByTestId("item-actions")
    .getByRole("button", { name: /Try again/i })
    .click();
  await expect(editor).toHaveText(own);
  await expect(editor).toBeFocused();
  // Running an edit is a private audition. Reloading preserves the draft without replacing the saved answer.
  const draft = own.replace("0 1 4 2", "0 1 2 3");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(draft);
  await page.keyboard.press("ControlOrMeta+Enter");
  expect(await rms(page, 1300)).toBeGreaterThan(0.001);
  await page.reload();
  await expect(button).toContainText("Continue where you were");
  expect(await open()).toEqual(first);
  await expect(page.getByTestId("lesson-step")).toHaveAttribute("data-step", `I${tune.idx + 1}`);
  await expect(editor).toHaveText(draft);
  expect(await submitted()).toEqual(take);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("practice offers the same one-bar writing task and an answer without the opening chords", async ({
  page,
}) => {
  await seed(page, "after U04.L01");
  await setQuiet(page, true);
  await page.goto("/practice/fam.mel.dictation");
  const start = page.getByTestId("start-set");
  await expect(start).toBeVisible();
  const up = page.getByRole("button", { name: "Increase Start at level" });
  for (let i = 0; i < 4 && (await up.isEnabled()); i++) await up.click();
  await expect(up).toBeDisabled();
  await expect(page.getByText(/^Level 4: /).first()).toBeVisible();
  await start.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("trial-counter")).toContainText("Trial 1");
  await page.getByTestId("dictation-mode").locator('[data-mode="code"]').click();
  await expect(page.getByTestId("trial-prompt")).toContainText("one bar");
  const code = page.getByRole("textbox", { name: "Your answer: the code" });
  await expect(code).toHaveValue(/^mel: n\("~ ~ ~ ~"\)\.scale\("[A-G][b#]?\d:major"\)\.s\("piano"\)$/);
  const worked = page.getByText("See one way to write it");
  await expect(worked).toHaveCount(0);
  const target = await page.evaluate(
    () =>
      (globalThis as { __oakDrillTrial?: import("@oak/api").Trial }).__oakDrillTrial?.params
        .answerCode as string,
  );
  await code.fill('n("0 1 2 3")');
  await expect(page.getByText(/keep .scale\(\) after n\(\)/)).toBeVisible();
  const mine = page.getByTestId("play-mine");
  await expect(mine).toBeDisabled();
  await code.fill(`${target}.transpose(1)`);
  await mine.click();
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  await page.getByTestId("check-answer").click();
  await expect(page.getByTestId("trial-feedback")).toHaveAttribute("data-correct", "false");
  await expect(page.getByTestId("trial-feedback")).toContainText(/bar 1, beat/);
  await worked.click();
  const answer = page.getByTestId("trial-feedback").locator("pre");
  await expect(answer).toContainText('mel: n("');
  await expect(answer).not.toContainText("<~ ");
  await expect(answer).not.toContainText("chords:");
  await expect(answer).toHaveText(target);
  // The optional retry is a fresh performance, even if Check comes right after typing.
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByTestId("trial-counter")).toContainText("Trial 1");
  await page.getByTestId("dictation-mode").locator('[data-mode="code"]').click();
  await code.fill(`${target}.slow(2).fast(2)`);
  await page.getByTestId("check-answer").click();
  await expect(page.getByTestId("trial-feedback")).toHaveAttribute("data-correct", "true");
  await expect(page.getByTestId("trial-feedback")).toHaveAttribute("data-practice", "true");
});

test("the bass can borrow a note in the final practice level, and the exercise accepts a different octave", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1060, height: 720 });
  await seed(page, "after U17.L01");
  await setQuiet(page, true);
  await page.addInitScript(() => {
    (globalThis as { __oakDrillForce?: unknown }).__oakDrillForce = {
      0: { category: "borrowed", level: 6 },
      1: { category: "minor", level: 5 },
    };
  });
  await page.goto("/practice/fam.har.bass");
  await expect(page.getByTestId("start-set")).toBeVisible();
  const up = page.getByRole("button", { name: "Increase Start at level" });
  for (let i = 0; i < 6 && (await up.isEnabled()); i++) await up.click();
  await expect(page.getByText(/^Level 6: /).first()).toBeVisible();
  await page.getByTestId("start-set").click();
  const input = page.getByRole("textbox", { name: "Your answer: the code" });
  const feedback = page.getByTestId("trial-feedback");
  const write = async () => {
    await page.getByTestId("dictation-mode").locator('[data-mode="code"]').click();
    await expect(input).toBeVisible();
    return page.evaluate(
      () => (globalThis as { __oakDrillBassLine?: { code: string } }).__oakDrillBassLine?.code as string,
    );
  };
  const advanced = await write();
  await expect(input).toHaveValue(/^note\("<~ ~ ~ ~>"\)\.s\("/);
  await expect(page.getByTestId("trial-prompt")).toContainText("note names and octaves");
  await input.fill(`${advanced}.transpose(12)`);
  await page.getByTestId("play-mine").click();
  expect(await rms(page, 750)).toBeGreaterThan(0.001);
  await page.getByTestId("check-answer").click();
  await expect(feedback).toHaveAttribute("data-correct", "true");
  await page.getByTestId("next-trial").click();
  await expect(page.getByTestId("trial-counter")).toContainText("Trial 2");
  const minor = await write();
  await expect(input).toHaveValue(/^n\("<~ ~ ~ ~>"\)\.scale\("[A-G][b#]?\d:minor"\)/);
  await expect(page.getByTestId("trial-prompt")).toContainText("Home is 0.");
  await input.fill(`${minor}.transpose(1)`);
  await page.getByTestId("check-answer").click();
  await expect(feedback).toHaveAttribute("data-correct", "false");
  await feedback.getByText("See one way to write it").click();
  await expect(feedback.locator("pre")).toHaveText(minor);
});
