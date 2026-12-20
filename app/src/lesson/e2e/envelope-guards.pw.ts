import { stripMarkers } from "@oak/content-kit";
import lesson from "../../../../content/advanced/A1/L03/lesson.ts";
import { check, expect, setCode, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("envelope matches protect the original sound and describe the reference after a close match", async ({
  page,
}) => {
  await seed(page, "A1.L02 done");
  for (const [id, edit] of [
    ["S4", ".decay(.22)"],
    ["S5", ".att(.32).rel(.73)"],
  ] as const) {
    await page.goto(`/learn/A1.L03?step=${id}`);
    await stepIs(page, id);
    const ex = lesson.steps.find((s) => s.id === id)?.exercise;
    if (ex?.kind !== "code-modify") throw new Error("Missing match");
    const { editable, code } = stripMarkers(ex.code.starter);
    const box = editable?.[0];
    if (!box) throw new Error("Missing editable envelope");
    const fill = (extra: string) => code.slice(0, box.from) + edit + extra + code.slice(box.to);
    await setCode(page, fill('.s("sine")'));
    await check(page);
    await expect(page.getByTestId("lesson-step")).toContainText("Use only envelope controls");
    await expect(page.getByTestId("on-pass")).not.toBeVisible();
    await setCode(page, fill(""));
    await check(page);
    await expect(page.getByTestId("on-pass")).toContainText("In the target");
    await expect(
      page.getByText("Your settings are close enough to match the target.", { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText("Exactly right.", { exact: true })).not.toBeVisible();
    await expect(page.getByTestId("on-pass")).toContainText("is close");
  }
});

test("the envelope Make distinguishes meeting the brief from optional contrast", async ({ page }) => {
  await seed(page, "A1.L02 done");
  await page.goto("/learn/A1.L03?step=S7");
  await stepIs(page, "S7");
  const list = page.getByTestId("make-checklist");
  await expect(list.locator('[data-required="true"]')).toHaveCount(1);
  const contrast = list.locator('[data-rule="two-shapes"]');
  await expect(contrast).toContainText("two parts");
  const bass = 'setcpm(101/4)\nbass: note("<[d2 g2 ~ ~] [d2 ~ ~ ~]>").s("square").decay(.16).sustain(0)';
  await setCode(page, bass);
  await expect(list).toHaveAttribute("data-state", "met");
  await expect(contrast).toHaveAttribute("data-ok", "0");
  await setCode(page, `${bass}\nmel: note("a4 g4 a4 g4").s("triangle").attack(.28)`);
  await expect(contrast).toHaveAttribute("data-ok", "1");
});
