import type { Goal, SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { silverKeys } from "../../../../e2e/support/writing.ts";
import { api, expectNoOverflow } from "./support.ts";

test("a fresh transcription goal can start with an Oak melody, keep the answer and return to it without a recording", async ({
  page,
  request,
}, info) => {
  test.setTimeout(150000);
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1280, height: 800 });
  await api(request, "PUT", "/api/voice/quiet", { quiet: true, scope: "today" });
  await page.goto("/goals");
  const title = "Turning the melody around";
  await page.getByRole("button", { name: /Transcribe and vary/ }).click();
  const edit = page.getByRole("dialog");
  await edit.getByLabel("Goal name").fill(title);
  await edit.getByLabel(/Pin to Today/).check();
  await edit.getByRole("button", { name: "Create goal", exact: true }).click();
  const goal = page.getByTestId("goal").filter({ hasText: title });
  const melody = page.getByRole("button", { name: "Try a two-bar melody" });
  await expect(goal.getByRole("link", { name: "Open Transcribe" })).toBeVisible();
  await goal.getByRole("button", { name: "Try a two-bar melody" }).click();
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  const editor = room.locator(".cm-content");
  const write = async (notes: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`mel: note("${notes}").s("vibes").gain(.79)`);
  };
  await expect(room.getByRole("radio", { name: "Write by ear" })).toHaveAttribute("aria-checked", "true");
  await expect(editor).toContainText('note("~")', { timeout: 30000 });
  await expect(room).toContainText("Three silver keys");
  await expect(room).toContainText("Track the four strikes");
  await expect(room).not.toContainText("Hum the four strikes");
  await api(request, "PUT", "/api/voice/quiet", { quiet: false, scope: "today" });
  const take = Number((await room.textContent())?.match(/Take (\d+) ·/)?.[1]);
  const tune = silverKeys[take - 1];
  if (!tune) throw Error("No matching take");
  await button("Hear the part").click();
  await expect(button("Hear the part")).toBeVisible({ timeout: 20000 });
  await write(tune);
  await button("Play mine").click();
  await expect(button("Check my part")).toBeEnabled({ timeout: 20000 });
  await button("Check my part").click();
  await expect(room).toContainText("First match · Full mix at the original speed");
  const reply = tune.replace("b4", "b3");
  await write(reply);
  await button("Play both").click();
  await expect(button("Save both in Studio")).toBeVisible({ timeout: 25000 });
  const attach = room.getByLabel(/Use this tune for/);
  await expect(attach).not.toBeChecked();
  await attach.check();
  await button("Save both in Studio").click();
  const linked = page.getByTestId("sketch-goal");
  await expect(linked).toContainText(title, { timeout: 30000 });
  const guide = page.getByRole("region", { name: "Call and answer" });
  await expect(guide).toBeVisible();
  await expect(page.locator('[data-testid="workbench"][data-analysis=ready]')).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText("Song form", { exact: true })).toBeHidden();
  await expectNoOverflow(page);
  await page.screenshot({ path: info.outputPath("reply-in-studio.png") });
  const id = page.url().split("/").at(-1);
  const copy = await api<SketchDetail>(request, "GET", `/api/sketches/${id}`);
  const code = copy.versions[0]?.code ?? "";
  expect(code.indexOf("melCall")).toBeLessThan(code.indexOf("drums:"));
  expect(code).toContain(reply);
  const stored = (await api<{ items: Goal[] }>(request, "GET", "/api/goals")).items.find(
    (g) => g.sketchId === id,
  );
  expect(stored?.steps.every((s) => !s.done)).toBe(true);
  expect(stored?.steps[0]?.destination).toBe("studio");
  await guide.getByRole("button", { name: "Hear call" }).click();
  await expect(guide.getByText("Stop call")).toBeVisible();
  await guide.getByRole("button", { name: "Hear reply" }).click();
  await expect(guide.getByText("Stop reply")).toBeVisible();
  await guide.getByRole("button", { name: "Select my reply" }).click();
  const changed = reply.replace("b3", "a3");
  await page.keyboard.insertText(changed);
  await expect(page.locator(".cm-content").first()).toContainText(changed);
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await page.getByTestId("play-toggle").click();
  await page.goto("/goals");
  await goal.getByRole("link", { name: "Open sketch" }).click();
  await expect(page.locator(".cm-content").first()).toContainText(changed);
  await expect(linked).toContainText(title);
  for (const [width, height] of [
    [1366, 840],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByTestId("play-toggle")).toBeInViewport({ ratio: 1 });
    await expectNoOverflow(page);
  }
  await page.goto("/transcribe");
  await expect(page.getByTestId("import")).toBeVisible();
  await melody.click();
  await expect(room).toContainText("Three silver keys");
  await expect(room).toContainText("Resumed your reply");
  await button("Start a fresh take").click();
  await expect(room).toContainText(`Previous match · Take ${take} · Full mix at the original speed`);
  await expect(editor).toContainText('note("~")');
  await expect(room).not.toContainText("Start at ");
  await room.getByText("Try the keys", { exact: true }).click();
  const keys = room.getByRole("group", { name: "Reference piano" });
  const c4 = keys.getByRole("button", { name: "Play c4", exact: true });
  expect((await c4.boundingBox())?.height).toBeGreaterThan(70);
  const black = keys.locator('[data-key="61"]');
  expect((await black.boundingBox())?.height).toBeGreaterThan(38);
  await c4.click();
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (
              globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
            ).__oakStrudel?.master.level().rms ?? 0,
        ),
      { timeout: 10000 },
    )
    .toBeGreaterThan(0.001);
  await c4.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(keys.getByRole("button", { name: "Play d4", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(room).toContainText("Last key d4");
  await button("Lower octave").click();
  await button("Play d3").click();
  await expect(room).toContainText("Last key d3");
  await expect(room).not.toContainText("This take is guided");
  await expect(editor).toContainText('note("~")');
  await button("Show opening cue").click();
  const startRaw = silverKeys[take % silverKeys.length]?.match(/[a-g]#?4/)?.[0] ?? "";
  const startLabel = startRaw.replace(
    /^([a-g])(#?)(\d)$/,
    (_, l, a, o) => `${l.toUpperCase()}${a === "#" ? "♯" : ""}${o}`,
  );
  await expect(room).toContainText(`Start at ${startLabel}`);
  await expectNoOverflow(page);
  await page.screenshot({ path: info.outputPath("reference-keys.png") });
  await button("Return to last take").click();
  await expect(editor).toContainText(reply);
});
