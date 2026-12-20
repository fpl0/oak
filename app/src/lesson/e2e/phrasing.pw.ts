import { expect, test } from "./support.ts";
import { noOverflow } from "./w3support.ts";

test("a first match stands while I listen for the release and fix a copy without losing my reply", async ({
  page,
}) => {
  test.setTimeout(95000);
  const results: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/listening/recall"))
      results.push(r.postDataJSON().result);
  });
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  const editor = room.locator(".cm-content");
  const enter = async (code: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
  };
  const open = async () => {
    await page.goto("/learn/U05.L02?preview=true&step=S7");
    await page.getByRole("button", { name: "Hear inside a chord" }).first().click({ timeout: 20000 });
    await room.getByRole("radio", { name: "Write by ear" }).click();
    await expect(room.getByRole("heading", { name: "Two shapes on F" })).toBeVisible();
  };
  await open();
  const take = Number((await room.textContent())?.match(/Take (\d+) ·/)?.[1]);
  const pattern = [
    "<[f3,a3,c4] [f3,ab3,c4]>",
    "<[a3,c4,f4] [ab3,c4,f4]>",
    "<[ab3,c4,f4] [a3,c4,f4]>",
    "<[c4,f4,a4] [c4,f4,ab4]>",
    "<[f3,c4,ab4] [f3,c4,a4]>",
    "<[c3,a3,f4] [c3,ab3,f4]>",
  ][take - 1];
  if (!pattern) throw Error("No matching take");
  const line = `keys: note("${pattern}").s("piano").gain(.6)`;
  const short = `${line}.clip(.4)`;
  const reply = 'keys: note("c4 d4 e4").s("piano")';
  const keep = button("Check and keep phrasing");
  await expect(button("Check holds and rests")).toHaveCount(0);
  await button("Hear the part").click();
  await expect(button("Hear the part")).toBeVisible({ timeout: 20000 });
  await enter(short);
  await button("Play mine").click();
  await expect(button("Check my part")).toBeEnabled({ timeout: 20000 });
  await button("Check my part").click();
  await expect(room).toContainText("Matched pitches and note starts.");
  await enter(reply);
  await button("Check holds and rests").click();
  await expect(room).toContainText("Yours ends sooner.");
  await expect(editor).toContainText(short);
  await expect(keep).toBeDisabled();
  await expect(button("Show opening cue")).toHaveCount(0);
  await button("Keep my first line").click();
  await expect(editor).toContainText(reply);
  await button("Check holds and rests").click();
  await expect(room).toContainText("Yours ends sooner.");
  await enter(line);
  await open();
  await expect(room).toContainText("Resumed your phrasing");
  await expect(editor).toHaveText(line);
  await expect(room).toContainText("Last check · Bar 1 · beat 1");
  await expect(keep).toBeDisabled();
  await button("Hear this bar").click();
  await expect(button("Hear this bar")).toBeVisible({ timeout: 15000 });
  await expect(keep).toBeDisabled();
  await button("Play mine").click();
  await expect(keep).toBeEnabled({ timeout: 20000 });
  await keep.click();
  await expect(room).toContainText("Matched pitches, note starts and note lengths.");
  await expect(button("Check holds and rests")).toHaveCount(0);
  await expect(editor).toHaveText(reply);
  await expect(button("Play both")).toBeEnabled();
  await noOverflow(page);
  expect(results).toEqual(["independent"]);
});
