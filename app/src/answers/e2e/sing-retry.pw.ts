import { expect, test } from "@playwright/test";
import { fakeMicArgs, MIC_FILES, openGallery } from "./fixtures.ts";

test.use({ launchOptions: { args: fakeMicArgs(MIC_FILES.a4) } });

test("a new take drops the previous mic warning and the final result replaces the live announcement", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const open = devices.getUserMedia.bind(devices);
    let first = true;
    devices.getUserMedia = async (constraints) => {
      const stream = await open(constraints);
      if (first) for (const track of stream.getAudioTracks()) track.enabled = false;
      first = false;
      return stream;
    };
  });
  await openGallery(page, "?only=mic&state=idle");
  // Model an echo with no written pitch or degree on this page's copy of the demo fixture.
  await page.evaluate(async (url) => {
    const { FIXTURES } = (await import(/* @vite-ignore */ url)) as typeof import("../dev/fixtures.ts");
    const note = FIXTURES.find((f) => f.id === "mic")?.env?.sing?.notes[0];
    if (!note) throw new Error("Missing demo note");
    note.label = "";
  }, "/src/answers/dev/fixtures.ts");
  const widget = page.locator('[data-live="mic"]');
  const phase = widget.getByTestId("sing-phase");
  const spoken = widget.locator('p.sr-only[aria-live="polite"]');
  await widget.getByRole("button", { name: "Sing", exact: true }).click();
  await expect(phase).toContainText("Done. Oak didn't hear a voice.", { timeout: 20_000 });

  // The gallery grades a take locally. Supply the same report the lesson host sends to the hint store.
  const store = "/src/voice/recheck.ts";
  await page.evaluate(async (url) => {
    const { reportTake } = await import(/* @vite-ignore */ url);
    reportTake({ diagnostics: [{ id: "sing.no-voice" }], floorDb: -60 });
  }, store);
  const hint = () =>
    page.evaluate(async (url) => (await import(/* @vite-ignore */ url)).recheckNow()?.kind ?? null, store);
  expect(await hint()).toBe("no-voice");
  await widget.getByRole("button", { name: "Try again" }).click();
  await expect(phase).toHaveText(/Get ready|Sing now/);
  expect(await hint()).toBeNull();
  await expect(spoken).toContainText("Target note 1. You're spot on");
  await expect(phase).toHaveText("Done: 1 of 1 in tune.");
  await expect(widget.getByRole("img", { name: /^Pitch lane: note 1/ })).toBeVisible();
  await expect(widget.getByRole("listitem", { name: /^note 1, .*in tune/ })).toBeVisible();
  await expect(spoken).toBeEmpty();
  expect(await hint()).toBeNull();
});
