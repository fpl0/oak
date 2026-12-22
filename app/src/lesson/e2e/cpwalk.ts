// The checkpoint walker of the lesson suite (w5-checkpoints.pw.ts, w6-checkpoints.pw.ts): a checkpoint opened from
// its dev seed is answered item by item in the real app. Every item on screen is answered through its own widget
// wherever it has one (walk.ts `answerWidget`), else through the player's own grading path (`__oakCheckpoint`: code
// items, sung items on their targets, the Make from its passing test); the first widget item is answered wrong
// first and saved again right. Then the hand-in and the result screen, read for raw IDs.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { REPO_ROOT } from "../../../../e2e/support/stack.ts";
import { formIdLetters } from "../../drills/wave5.ts";
import { expect } from "./support.ts";
import { api } from "./w3support.ts";
import { lookAt } from "./w7look.ts";
import { answerWidget, enterStage, type PartLike, wrongFor } from "./walk.ts";

/**
 * A core unit with a checkpoint (`U09`: its checkpoint is `U09.CP`, its route `/checkpoint/U09`), or a track
 * checkpoint by its full ID (Wave 7: `J.CP1`, `R.CP`; its route `/checkpoint/J.CP1`).
 */
export type Unit = `U${number}` | "J.CP1" | "J.CP2" | "R.CP" | "A.CP";

/** The checkpoint ID of a unit (`U09` → `U09.CP`; a track checkpoint is its own ID). */
export const cpIdOf = (unit: Unit): string => (/^U\d\d$/.test(unit) ? `${unit}.CP` : unit);

/** Every `checkpoint.ts` under content/advanced (author:CP names the track checkpoints' folders). */
function advancedCheckpointFiles(dir = `${REPO_ROOT}content/advanced`): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? advancedCheckpointFiles(`${dir}/${e.name}`)
      : e.name === "checkpoint.ts"
        ? [`${dir}/${e.name}`]
        : [],
  );
}

/** The file that defines the checkpoint's authored items and Make, or `null` while it is not written. */
export function checkpointFile(unit: Unit): string | null {
  if (/^U\d\d$/.test(unit)) {
    const f = `${REPO_ROOT}content/core/${unit}/CP/checkpoint.ts`;
    return existsSync(f) ? f : null;
  }
  // A track checkpoint's file names its ID in `id: "J.CP1"` (read as text: nothing is imported to look).
  return advancedCheckpointFiles().find((f) => readFileSync(f, "utf8").includes(`id: "${unit}"`)) ?? null;
}

/** Whether author:CP has written the checkpoint's authored items and Make (`content/core/Uxx/CP/checkpoint.ts`). */
export const written = (unit: Unit) => checkpointFile(unit) !== null;
export type Info = {
  kind: "family" | "authored" | "make" | null;
  idx: number | null;
  ex: (PartLike & { tests?: PartLike["tests"] }) | null;
  exp: Record<string, unknown> | null;
  params: Record<string, unknown> | null;
  trialCode: string | null;
  staffValue: string | null;
};
export const info = (page: Page) =>
  page.evaluate(() => {
    const d = (
      globalThis as unknown as {
        __oakCheckpoint: {
          kind(): unknown;
          idx(): unknown;
          exercise(): unknown;
          expected(): unknown;
          params(): unknown;
          trialCode(): unknown;
          staffValue(): unknown;
        };
      }
    ).__oakCheckpoint;
    return {
      kind: d.kind(),
      idx: d.idx(),
      ex: d.exercise(),
      exp: d.expected(),
      params: d.params(),
      trialCode: d.trialCode(),
      staffValue: d.staffValue(),
    } as Info;
  });
export const devAnswer = (page: Page, r: unknown) =>
  page.evaluate(
    (x) =>
      (
        globalThis as unknown as { __oakCheckpoint: { answer(r: unknown): Promise<void> } }
      ).__oakCheckpoint.answer(x),
    r,
  );

/**
 * After an answer through the dev hook, the item on screen has moved on (or the review is up): the hook resolves
 * when the answer is graded, before the runner shows the next item, and the walk must not answer that next item
 * with this one's answer (seen in R.CP: a dictation's code recorded on the item after it).
 */
async function movedOn(page: Page, idx: number | null): Promise<void> {
  await expect
    .poll(
      async () => (await page.getByTestId("checkpoint-review").isVisible()) || (await info(page)).idx !== idx,
      { message: `item ${idx} moved on`, timeout: 20_000 },
    )
    .toBe(true);
}

export const RAW = /\btb\.|\bfam\.|\bcd\.|[{}]|undefined|NaN|\[object/;

export const visibleText = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate(
    (el) => {
      const c = el.cloneNode(true) as HTMLElement;
      for (const s of c.querySelectorAll("style, script")) s.remove();
      return c.textContent ?? "";
    },
    undefined,
    { timeout: 20_000 },
  );

/** A dictation written right: the trial's tune line without its cue bar (`n("<~ A B>")` → `n("<A B>")`). */
export function answerBarsCode(trialCode: string): string | null {
  const mel = trialCode
    .split("\n")
    .find((l) => l.startsWith("mel:") || l.startsWith("bass:"))
    ?.replace(/^(mel|bass):\s*/, "");
  const m = mel ? /n\("<~ (.*)>"\)/.exec(mel) : null;
  if (!mel || !m) return null;
  const bars = (m[1] as string).match(/\[[^[\]]*(?:\[[^\]]*\][^[\]]*)*\]|\S+/g) ?? [];
  const inner = bars.length === 1 ? bars[0] : `<${bars.join(" ")}>`;
  return mel.replace(m[0], `n("${inner}")`);
}

/** New hearing-only items need their question, including when a walk has
 * already selected a response with the keyboard. */
export async function hearIfRequired(page: Page) {
  const play = page.locator('[data-testid="play-stimulus"][aria-describedby]');
  while ((await play.count()) > 0) {
    const n = await play.count();
    if (!(await play.first().isVisible())) return;
    await play.first().click();
    await expect.poll(() => play.count(), { timeout: 30_000 }).toBeLessThan(n);
  }
}

export async function save(page: Page) {
  await hearIfRequired(page);
  const check = page.getByTestId("check-stage").or(page.getByTestId("check"));
  await check.first().click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "saved", {
    timeout: 20_000,
  });
}

export async function startAttempt(page: Page, unit: Unit) {
  await page.goto(`/checkpoint/${unit}`);
  await expect(page.getByTestId("checkpoint-intro")).toBeVisible({ timeout: 30_000 });
  expect(await visibleText(page, "checkpoint-intro"), "the intro has no raw IDs").not.toMatch(RAW);
  await page.getByTestId("start-checkpoint").click();
  await expect(page.getByTestId("hint")).toHaveCount(0);
}

export async function makeCode(unit: Unit): Promise<string> {
  const file = checkpointFile(unit);
  expect(file, `${cpIdOf(unit)} is written`).not.toBeNull();
  const mod = (await import(file as string)) as Record<string, unknown>;
  const def = (Object.values(mod).find(
    (v) => !!v && typeof v === "object" && (v as { id?: unknown }).id === cpIdOf(unit),
  ) ?? mod.default) as {
    make: { tests: { expect: string; response: { code?: string } }[] };
  };
  const pass = def.make.tests.find((t) => t.expect === "pass" && typeof t.response.code === "string");
  return pass?.response.code as string;
}

/**
 * Every item answered right (the first widget item wrong first); returns how each was answered. `skip` names the
 * item indexes left unanswered ("Skip this one": a gating item skipped counts 0), for a score under the line.
 */
export async function answerAll(
  page: Page,
  unit: Unit,
  o: { quiet: boolean; skip?: ReadonlySet<number> },
): Promise<string[]> {
  const kinds: string[] = [];
  let wrongDone = false;
  for (let i = 0; i < 40; i++) {
    const review = page.getByTestId("checkpoint-review");
    await expect(page.getByTestId("lesson-step").or(review)).toBeVisible({ timeout: 30_000 });
    if (await review.isVisible()) break;
    const it = await info(page);
    const ex = it.ex;
    expect(ex, "an item on screen").not.toBeNull();
    expect(await visibleText(page, "lesson-step"), "no raw IDs on the item").not.toMatch(RAW);
    if (it.idx !== null && o.skip?.has(it.idx) && it.kind !== "make") {
      await page.getByTestId("skip-item").click();
      kinds.push("skipped");
      continue;
    }
    if (it.kind === "make") {
      await devAnswer(page, { code: await makeCode(unit) });
      kinds.push("make");
      await expect(review).toBeVisible({ timeout: 30_000 });
      break;
    }
    if (ex?.kind === "sing") {
      if (o.quiet) {
        // Quiet mode: the sung item is set aside, nothing waits for a voice (contracts §8.5).
        await expect(page.getByRole("button", { name: "Sing", exact: true })).toHaveCount(0);
        await page.getByTestId("skip-item").click();
        kinds.push("sing-set-aside");
        continue;
      }
      const t = (it.params?.singTargets as { midi: number }[] | undefined) ?? [];
      expect(t.length, "a sung item has its targets").toBeGreaterThan(0);
      await devAnswer(page, { sung: t.map((x) => ({ midi: x.midi, cents: 3, credit: 1 })) });
      await movedOn(page, it.idx);
      kinds.push("sing");
      continue;
    }
    if (ex?.kind === "all") {
      // Several answers in one item (U11.CP build-the-scales: three scales on the keyboard), each in its own part.
      const parts = (ex as PartLike & { parts?: PartLike[] }).parts ?? [];
      for (const [k, part] of parts.entries()) {
        const box = page.getByTestId("lesson-step").locator(`li[data-part="${k + 1}"]`);
        const pass = part.tests.find((t) => t.expect === "pass");
        expect(pass, `${ex.id} part ${k + 1}: a passing test`).toBeDefined();
        expect(
          await answerWidget(page, part, (pass as { response: Record<string, unknown> }).response, box),
          `${ex.id} part ${k + 1} through its widget`,
        ).toBe(true);
      }
      await save(page);
      kinds.push(`ui:all(${parts.map((p) => p.answer?.ui).join(",")})`);
      await page.getByTestId("next-item").click();
      continue;
    }
    const passTest = ex?.tests?.find((t) => t.expect === "pass");
    if (it.kind === "authored" && passTest && typeof passTest.response.code === "string") {
      await expect(page.getByTestId("lesson-step").locator(".cm-editor").first()).toBeVisible({
        timeout: 30_000,
      });
      await devAnswer(page, { code: passTest.response.code });
      await movedOn(page, it.idx);
      kinds.push(`code:${ex?.id}`);
      continue;
    }
    if (it.kind === "family" && ex?.answer?.ui === "code") {
      const code = (it.trialCode && answerBarsCode(it.trialCode)) ?? it.trialCode;
      expect(code, `${ex.id}: something to write`).toBeTruthy();
      await devAnswer(page, { code });
      await movedOn(page, it.idx);
      kinds.push("code-family");
      continue;
    }
    // The pad sends absolute seconds. The drill targets start at the response window (after the cue for an echo).
    const padTimes = (targets: number[]) => targets.map((t) => t + Number(it.params?.responseAt ?? 0));
    const response: Record<string, unknown> =
      it.kind === "authored"
        ? (passTest?.response ?? { answer: ex?.correct ?? {} })
        : ex?.kind === "tap" && Array.isArray(it.params?.tapLanes)
          ? // Wave 7: a polyrhythm tapped with two hands (R.CP): each lane on its own targets, as `{ lanes }`.
            { lanes: (it.params.tapLanes as { targets: number[] }[]).map((l) => padTimes(l.targets)) }
          : ex?.kind === "tap"
            ? { taps: padTimes((it.params?.tapTargets as number[] | undefined) ?? []) }
            : { answer: it.exp ?? {} };
    if (ex?.kind === "tap" && Array.isArray(it.params?.tapLanes)) {
      // The pad draws the two lanes the trial names, F and J, before anything is tapped.
      const lanes = page.getByTestId("lesson-step").locator("[data-lane]");
      await expect(lanes.first()).toBeVisible({ timeout: 20_000 });
      expect(await lanes.count(), "a two-lane pad").toBeGreaterThanOrEqual(2);
      await expect(page.getByTestId("lesson-step")).toContainText("Left hand");
      await lookAt(page, `w7-${unit.toLowerCase().replace(".", "")}-two-lanes`);
      kinds.push("two-lanes");
    }
    if (ex?.stageAnswers) {
      const stages = (response.answer as { stages?: Record<string, string[]> }).stages ?? {};
      for (const [id, values] of Object.entries(stages)) await enterStage(page, ex, id, values);
      await save(page);
      kinds.push("ui:staged");
      await page.getByTestId("next-item").click();
      continue;
    }
    const ui = ex?.answer?.ui;
    if (ui === "staff-input" && it.kind === "family") {
      // A rhythm or melody is entered on the staff in its own meter, via the typed note alternative.
      expect(it.staffValue, `${ex?.id}: a line to write on the staff`).toBeTruthy();
      if (it.params?.answerTrack === "perc")
        await expect(page.getByTestId("lesson-step")).toContainText("N places a note at the cursor");
      delete response.answer;
      response.staff = it.staffValue;
    }
    if (ui === "form" && it.kind === "family" && Array.isArray(it.exp?.choice)) {
      // The practice strip asks for one letter per section. The draw names the whole form.
      const letters = formIdLetters(it.exp.choice[0]);
      if (!letters) throw new Error(`Unknown form on the section strip: ${it.exp.choice[0]}`);
      response.answer = { sections: [...letters] };
    }
    if (
      !wrongDone &&
      ex &&
      it.kind === "family" &&
      ["choice", "degree-pad", "text", "quality-pad", "form", "scale-builder", "bar-grid"].includes(ui ?? "")
    ) {
      const wrong = await wrongFor(page, ex, response.answer as Record<string, unknown>);
      if (await answerWidget(page, ex, wrong)) {
        await save(page);
        wrongDone = true;
        kinds.push("wrong-first");
      }
    }
    if (ex && ex.kind !== "tap" && (await answerWidget(page, ex, response))) {
      await save(page);
      kinds.push(`ui:${typeof response.staff === "string" ? "staff" : ui}`);
      await page.getByTestId("next-item").click();
    } else {
      await devAnswer(page, response);
      await movedOn(page, it.idx);
      kinds.push(`dev:${ui ?? ex?.kind}`);
    }
  }
  console.log(`[${cpIdOf(unit)} items${o.quiet ? ", Quiet" : ""}] ${kinds.join(", ")}`);
  return kinds;
}

export async function cpStatus(page: Page, unit: Unit) {
  const prog = await api<{ checkpoints: { cpId: string; status: string; attempts: number }[] }>(
    page,
    "GET",
    "/lessons/progress",
  );
  return prog.body?.checkpoints.find((c) => c.cpId === cpIdOf(unit));
}

export async function handIn(page: Page, unit: Unit) {
  await expect(page.getByTestId("checkpoint-review")).toBeVisible();
  expect(await visibleText(page, "checkpoint-review")).not.toMatch(RAW);
  await page.getByTestId("hand-in").click();
  const result = page.getByTestId("checkpoint-result");
  await expect(result).toBeVisible({ timeout: 30_000 });
  expect(await visibleText(page, "checkpoint-result")).not.toMatch(RAW);
  console.log(
    `[${cpIdOf(unit)} result] ${((await result.textContent()) ?? "").replace(/\s+/g, " ").slice(0, 400)}`,
  );
  return result;
}

export type AttemptItem = { idx: number; skillId: string; role: string; source: { kind: string } };

/** The attempt on screen, as the server composed it (starting again returns the same pending attempt). */
export async function attemptItems(page: Page, unit: Unit) {
  const r = await api<{ attemptNo: number; items: AttemptItem[] }>(
    page,
    "POST",
    `/checkpoints/${cpIdOf(unit)}/start`,
  );
  expect(r.status, "the pending attempt").toBe(200);
  return r.body as { attemptNo: number; items: AttemptItem[] };
}

/**
 * The items of one gated skill, chosen so that the rest still scores at least 0.75 on the gating items: the
 * skill falls under 70 % (so not a pass) while a retake is over the soft-pass line.
 */
export function oneSkillOut(items: readonly AttemptItem[]): Set<number> {
  const gating = items.filter((i) => i.role === "gating");
  const bySkill = new Map<string, AttemptItem[]>();
  for (const i of gating) bySkill.set(i.skillId, [...(bySkill.get(i.skillId) ?? []), i]);
  const make = new Set(items.filter((i) => i.source.kind === "make").map((i) => i.skillId));
  const pick = [...bySkill.entries()]
    .filter(([skill, its]) => !make.has(skill) && (gating.length - its.length) / gating.length >= 0.76)
    .sort((a, b) => a[1].length - b[1].length)[0];
  expect(pick, "a gated skill to leave out").toBeDefined();
  return new Set((pick?.[1] ?? []).map((i) => i.idx));
}
