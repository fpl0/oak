import { expect, test } from "@playwright/test";
import { silverKeys } from "../../../../e2e/support/writing.ts";
import { expectNoOverflow } from "./support.ts";

test("find the rhythm of a fresh two-bar phrase, restore it, check pitch and write a reply", async ({
  page,
}) => {
  test.setTimeout(150000);
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 820, height: 710 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  const choose = async () => {
    await page.goto("/practice");
    await page.getByRole("button", { name: "Open listening room" }).click();
    await room.getByRole("radio", { name: "Write by ear" }).click();
    const select = room.getByRole("combobox", { name: "Choose a challenge" });
    await select.selectOption({ label: "Unit 2 · Three silver keys" });
  };
  const editor = room.locator(".cm-content");
  const write = async (code: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
  };
  const heard = async (name: string) => {
    await button(name).click();
    await expect(button("Stop")).toBeVisible({ timeout: 15000 });
    await expect(button(name)).toBeVisible({ timeout: 20000 });
  };
  const posted: unknown[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/listening/recall")) posted.push(r.postDataJSON());
  });
  await choose();
  await expect(editor).toBeVisible({ timeout: 30000 });
  await button("New take from blank").click();
  await expect(editor).toHaveText("");
  const take = Number((await room.textContent())?.match(/Take (\d+) ·/)?.[1]) - 1;
  const tune = silverKeys[take];
  if (!tune) throw Error("No matching take");
  const line = `note("${tune}").s("vibes")`;
  const rhythm = line.replace(/d4|f#4|b4/g, "c4");
  await heard("Hear the part");
  await write(rhythm);
  await expect(button("Check rhythm only")).toBeDisabled();
  await heard("Play mine");
  await button("Check rhythm only").click();
  await expect(room).toContainText("The note starts line up");
  await expect(button("Play both")).toHaveCount(0);
  await expect(room).not.toContainText(/d4|f#4|b4/, { useInnerText: true });
  await write('note("a3")');
  await choose();
  await expect(editor).toHaveText('note("a3")', { timeout: 30000 });
  await room.getByText("My last matching rhythm").click();
  await button("Restore this rhythm").click();
  await expect(editor).toHaveText(rhythm);
  await expect(button("Check my part")).toBeDisabled();
  expect(posted).toEqual([]);
  await heard("Hear the part");
  await write(line);
  await heard("Play mine");
  await button("Check my part").click();
  await expect(room).toContainText("First match · Rhythm check · Blank editor");
  expect(posted).toEqual([
    { unit: "U02", setup: "blank", take, supports: ["rhythm"], result: "independent" },
  ]);
  await expect(button("Check rhythm only")).toHaveCount(0);
  await write(line.replace("b4", "b3"));
  await heard("Play both");
  await expect(button("Save both in Studio")).toBeVisible();
  await expectNoOverflow(page);
  await button("New take from blank").click();
  await expect(room).not.toContainText("My last matching rhythm");
  await expect(editor).toHaveText("");
  await heard("Hear the part");
  await write('note("a4 a4 a4 a4")');
  await heard("Play mine");
  await button("Check rhythm only").click();
  await expect(room).toContainText("This take is guided");
  expect(posted[1]).toMatchObject({ result: "retry", supports: ["rhythm", "correction"] });
  await expect(room).not.toContainText(/d4|f#4|b4/, { useInnerText: true });
  const next = Number((await room.textContent())?.match(/Take (\d+) ·/)?.[1]) - 1;
  const allAs = `note("${silverKeys[next]?.replace(/d4|f#4|b4/g, "a4")}")`;
  await write(allAs);
  await heard("Play mine");
  await button("Check my part").click();
  await expect(button("Compare first notes")).toBeVisible();
  await button("Check rhythm only").click();
  await expect(room).toContainText("Keep those beats as you change the pitch");
  await expect(button("Compare first notes")).toBeVisible();
  await expect(button("Check my part")).toBeDisabled();
  await expect(button("Check rhythm only")).toBeDisabled();
  await expect(editor).toHaveText(allAs);
  expect(posted).toHaveLength(3);
  await expectNoOverflow(page);
});
