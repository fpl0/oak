import type { SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { silverKeys } from "../../../../e2e/support/writing.ts";
import { api, expectNoOverflow, travel } from "./support.ts";

test("two answers to the same call retain their own notes, lengths and music, and the chosen one goes to Studio", async ({
  page,
  request,
}, info) => {
  test.setTimeout(155000);
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 820, height: 710 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  const radio = (name: string) => room.getByRole("radio", { name, exact: true });
  const open = async () => {
    await page.goto("/practice");
    await page.getByRole("button", { name: "Open listening room" }).click();
    await radio("Write by ear").click();
    await room
      .getByRole("combobox", { name: "Choose a challenge" })
      .selectOption({ label: "Unit 2 · Three silver keys" });
  };
  const editor = room.locator(".cm-content");
  const why = room.getByLabel("What did you keep, and why?");
  const length = room.getByLabel("Reply length");
  const write = async (code: string) => {
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
    await expect(editor).toHaveText(code);
  };
  const hear = async (name: string) => {
    await button(name).click();
    await expect(button("Stop")).toBeVisible({ timeout: 15000 });
    await expect(button(name)).toBeVisible({ timeout: 25000 });
  };
  await open();
  await expect(editor).toBeVisible({ timeout: 30000 });
  const take = Number((await room.textContent())?.match(/Take (\d+) ·/)?.[1]) - 1;
  const call = silverKeys[take];
  if (!call) throw Error("Missing call");
  const target = `note("${call}").s("vibes")`;
  const a = target.replace("b4", "b3");
  const b = 'note("d4 f#4 ~ b4").s("vibes")';
  await hear("Hear the part");
  await write(target);
  await hear("Play mine");
  await button("Check my part").click();
  await expect(radio("Try this variation")).toBeChecked();
  await write(a);
  await hear("Play both");
  await room.getByRole("button", { name: /^Review the change/ }).click();
  const review = room.getByRole("group", { name: "Compare the first change" });
  await expect(review).toBeFocused();
  await expect(review).toBeInViewport();
  await expect(review).toContainText("B4 fell an octave to B3");
  await why.fill("The octave drop makes a quiet answer.");
  await button("Keep A and try B").click();
  await expect(editor).toHaveText(a);
  await expect(button("A then B · solo")).toBeDisabled();
  // Start B again from the exact call. Tomorrow's visit must still offer A.
  await write(target);
  travel(1);
  try {
    await open();
    await expect(editor).toHaveText(target);
    await button("Edit reply A").click();
    await expect(editor).toHaveText(a);
    await expect(room).toContainText("Why A · The octave drop makes a quiet answer.");
    await button("Edit reply B").click();
    await expect(editor).toHaveText(target);
  } finally {
    travel(0);
  }
  await radio("Follow my own idea").click();
  await expect(room).toContainText("Where could you surprise them?");
  await expect(room).not.toContainText("Move only the highest note");
  await length.selectOption("1");
  await write(b);
  await hear("Play both");
  await expect(why).toHaveValue("");
  await expect(room).not.toContainText("The attacks moved too.");
  await why.fill("Leave a beat of silence before the high B.");
  await button("A then B · solo").click();
  await expect(room).toContainText("Playing reply A");
  await expect(room).toContainText("One quiet bar · B comes next", { timeout: 15000 });
  await expect(room).toContainText("Playing reply B", { timeout: 15000 });
  await expect(button("A then B · solo")).toBeVisible({ timeout: 15000 });
  await expectNoOverflow(page);
  await room.screenshot({ path: info.outputPath("two-replies.png") });
  await open();
  await expect(radio("Follow my own idea")).toBeChecked();
  await expect(editor).toHaveText(b);
  const reasons = async () => {
    await expect(room).toContainText("Why A · The octave drop makes a quiet answer.");
    await expect(room).toContainText("Why B · Leave a beat of silence before the high B.");
  };
  await reasons();
  await button("Edit reply A").click();
  await reasons();
  await expect(editor).toHaveText(a);
  await expect(length).toHaveValue("0");
  await expect(radio("Try this variation")).toBeChecked();
  await hear("Play both");
  await expect(why).toHaveValue("The octave drop makes a quiet answer.");
  await expect(button("Save first line and reply A in Studio")).toBeVisible();
  await expect(room).toContainText("Reply B stays in this tab.");
  await button("Edit reply B").click();
  await expect(radio("Follow my own idea")).toBeChecked();
  await expect(editor).toHaveText(b);
  await expect(length).toHaveValue("1");
  await hear("Play both");
  await expect(why).toHaveValue("Leave a beat of silence before the high B.");
  await expect(room).toContainText("Reply A stays in this tab.");
  await button("Save first line and reply B in Studio").click();
  await expect(page.getByTestId("workbench")).toBeVisible({ timeout: 25000 });
  const guide = page.getByRole("region", { name: "Call and answer" });
  await guide.getByText("From the listening room").click();
  await expect(guide).toContainText("Leave a beat of silence before the high B.");
  await expect(guide).not.toContainText("octave drop");
  const id = page.url().split("/").at(-1);
  const saved = await api<SketchDetail>(request, "GET", `/api/sketches/${id}`);
  const v = saved.versions[0];
  expect(v?.code).toContain(target);
  expect(v?.code).toContain(b);
  expect(v?.code).not.toContain(a);
  expect(v?.note).toContain("Leave a beat of silence before the high B.");
  expect(v?.note).not.toContain("octave drop");
  await open();
  await button("Edit reply A").click();
  await expect(editor).toHaveText(a);
  await reasons();
  await hear("Play both");
  await expect(why).toHaveValue("The octave drop makes a quiet answer.");
  await button("Save first line and reply A in Studio").click();
  await expect(page.getByTestId("workbench")).toBeVisible({ timeout: 25000 });
  const secondId = page.url().split("/").at(-1);
  expect(secondId).not.toBe(id);
  const second = await api<SketchDetail>(request, "GET", `/api/sketches/${secondId}`);
  expect(second.versions[0]?.code).toContain(a);
  expect(second.versions[0]?.code).not.toContain(b);
  expect(second.versions[0]?.note).toContain("octave drop");
  expect((await api<SketchDetail>(request, "GET", `/api/sketches/${id}`)).versions[0]?.code).toContain(b);
});
