import { expect, test } from "./support.ts";
import { noOverflow } from "./w3support.ts";

test("the three chord lessons lead to different music and a single inside voice can be corrected", async ({
  page,
}) => {
  test.setTimeout(110000);
  await page.setViewportSize({ width: 1280, height: 720 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  for (const [lesson, pair, gaps, blank] of [
    ["U05.L02", "Between two still notes", "Find the third", "Two shapes on F"],
    ["U16.L03", "Same bass, different road", "A turn before home", "Two strings at the turn"],
    ["U12.L02", "A seventh below the tune", "Under a held third", "Two keys between the lines"],
  ] as const) {
    await page.goto(`/learn/${lesson}?preview=true&step=S7`);
    await page.getByRole("button", { name: "Hear inside a chord" }).first().click({ timeout: 20000 });
    await expect(room).toContainText(pair);
    await room.getByRole("radio", { name: "Rebuild by ear" }).click();
    await expect(room).toContainText(gaps);
    await room.getByRole("radio", { name: "Write by ear" }).click();
    await expect(room).toContainText(blank);
    await noOverflow(page);
  }
  const editor = room.locator(".cm-content");
  await expect(editor).toContainText('note("~").s("rhodes")');
  const take = Number((await room.textContent())?.match(/Take (\d+) ·/)?.[1]);
  const pattern = [
    "<[c4,f#4] [c#4,f#4] [b3,f#4] [b3,d4]>",
    "<[f#3,c#4] [f#3,c4] [f#3,b3] [d3,b3]>",
    "<[f#3,c4] [f#3,c#4] [f#3,b3] [f#3,b3]>",
    "<[f#3,c#4] [f#3,c4] [g3,b3] [f#3,b3]>",
    "<[c#3,f#3] [c3,f#3] [d3,g3] [g3,b3]>",
    "<[c3,f#4] [c#3,f#4] [d3,f#4] [d3,b3]>",
  ][take - 1];
  if (!pattern) throw Error("No matching take");
  const check = async (line: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`keys: note("${line}").s("rhodes").gain(.67)`);
    await button("Play mine").click();
    await expect(button("Check my part")).toBeEnabled({ timeout: 25000 });
    await button("Check my part").click();
  };
  await button("Hear the part").click();
  await expect(button("Hear the part")).toBeVisible({ timeout: 20000 });
  await check(pattern.replace(/c#?[34]/, take > 4 ? "b2" : "b3"));
  await expect(room).toContainText("Bar 1 · beat 1");
  await expect(room).toContainText(
    take === 1 || take > 4
      ? "The higher pitch matches. Compare the lowest voice."
      : "The lower pitch matches. Compare the highest voice.",
  );
  const posted = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/listening/recall"),
  );
  await check(pattern);
  const review = await posted;
  expect(review.status()).toBe(200);
  expect(await review.json()).toMatchObject({ unit: "U12.L02", take: take - 1, result: "guided" });
  await expect(room).toContainText("You found the part with help.");
  await room.getByRole("button", { name: "Check holds and rests" }).click();
  await expect(room).toContainText("Matched pitches, note starts and note lengths.");
  await expect(button("First draft then match")).toBeVisible();
  await noOverflow(page);
});
