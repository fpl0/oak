import type { OakStrudel } from "@oak/strudel";
import lesson from "../../../../content/advanced/A1/L04/lesson.ts";
import { check, expect, setCode, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an echo needs positive feedback in the actual player", async ({ page }) => {
  await seed(page, "A1.L05 next");
  await page.goto("/learn/A1.L04?step=S4");
  await stepIs(page, "S4");
  await page.waitForFunction(() =>
    Boolean((globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel),
  );
  await page.keyboard.press("Shift");
  const [off, on] = await page.evaluate(async () => {
    const oak = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    await oak.ready;
    if (!(await oak.unlock())) throw new Error("Missing audio");
    const peaks = [];
    for (const feedback of [0, 0.38]) {
      const handle = oak.playEvents({
        events: [
          {
            at: 0,
            dur: 0.11,
            value: {
              note: 64,
              s: "sine",
              gain: 0.55,
              release: 0.02,
              orbit: 7,
              delay: 0.5,
              delaytime: 0.32,
              delayfeedback: feedback,
            },
          },
        ],
        durationSec: 0.73,
        preload: ["sine"],
      });
      const peak = { direct: 0, echo: 0 };
      while (oak.ctx.currentTime < handle.startTime + 0.62) {
        const t = oak.ctx.currentTime - handle.startTime;
        const level = oak.master.level().rms;
        if (t >= 0 && t < 0.24) peak.direct = Math.max(peak.direct, level);
        if (t > 0.3 && t < 0.55) peak.echo = Math.max(peak.echo, level);
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      peaks.push(peak);
      await handle.done;
    }
    return peaks;
  });
  expect(off?.direct).toBeGreaterThan(0.001);
  expect(on?.direct).toBeGreaterThan(0.001);
  expect(off?.echo).toBeLessThan(0.0001);
  expect(on?.echo).toBeGreaterThan(0.001);
});

test("echo and two rooms edits preserve the sound and accept a musically valid retry", async ({ page }) => {
  await seed(page, "A1.L05 next");
  for (const [id, bad, good, help] of [
    ["S4", [".31).delay(0).delaytime(.31", ".35"], ["31/100", ".35"], "Only change the two numbers"],
    ["S5", [".orbit(4).room(0)", ""], [".o(2+4)", ""], "Use the boxes after"],
  ] as const) {
    await page.goto(`/learn/A1.L04?step=${id}`);
    await stepIs(page, id);
    const ex = lesson.steps.find((s) => s.id === id)?.exercise;
    if (ex?.kind !== "code-modify") throw new Error("Missing match");
    const fill = (edits: readonly string[]) => {
      let i = 0;
      return ex.code.starter.replace(/⟪[^⟫]*⟫/g, () => edits[i++] ?? "");
    };
    await setCode(page, fill(bad));
    await check(page);
    await expect(page.getByTestId("lesson-step")).toContainText(help);
    await expect(page.getByTestId("on-pass")).not.toBeVisible();
    if (id === "S4") {
      await setCode(page, fill(['"<.31 .31 ~>"', ".35"]));
      await check(page);
      await expect(page.getByTestId("lesson-step")).toContainText("A rest in a sound setting");
      await expect(page.getByTestId("on-pass")).not.toBeVisible();
    }
    await setCode(page, fill(good));
    await check(page);
    await expect(page.getByTestId("on-pass")).toContainText(
      id === "S4" ? "target’s echo" : "separate reverbs",
    );
  }
});

test("space checklist follows the effective send and the routing between audible parts", async ({ page }) => {
  await seed(page, "A1.L05 next");
  await page.goto("/learn/A1.L04?step=S7");
  await stepIs(page, "S7");
  const list = page.getByTestId("make-checklist");
  const dry =
    'setcpm(101/4)\nkit: s("bd ~ rim ~")\nmel: note("a3 e4 a4 ~").s("square").delay(.25).delaytime(.34)';
  await setCode(page, `${dry}.delayfeedback(0).orbit(1)`);
  await expect(list).toHaveAttribute("data-state", "open");
  await expect(list.locator('[data-rule="echoes"]')).toHaveAttribute("data-ok", "0");
  await expect(list.locator('[data-rule="own-orbit"]')).toHaveAttribute("data-ok", "0");
  await setCode(page, `${dry}.dfb(.42).o(5)`);
  await expect(list).toHaveAttribute("data-state", "met");
  await expect(list.locator('[data-rule="echoes"]')).toHaveAttribute("data-ok", "1");
  await expect(list.locator('[data-rule="own-orbit"]')).toHaveAttribute("data-ok", "1");
});
