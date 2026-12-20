import { expect, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the bridge page and the full form agree before hearing B twice in the song", async ({ page }) => {
  await seed(page, "after U09.L02");
  await page.goto("/learn/U09.L03?step=S4");
  await stepIs(page, "S4");
  await expect(page.getByTestId("lead-sheet")).toHaveAttribute(
    "data-chords",
    "C Am F G C Am F G F Em Dm G C Am F G",
  );
  await noOverflow(page);

  await page.goto("/learn/U09.L03?step=S7");
  await stepIs(page, "S7");
  const song = page.getByTestId("song-make");
  const workbench = page.getByTestId("workbench");
  await expect(song).toHaveAttribute("data-mode", "today");
  await expect(song.getByTestId("song-form-note")).toContainText(/A A B A in 16 bars.*37–44.*45–48/);
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(
    `setcpm(100/4)
const chordsA = chord("<C Am Dm G>").voicing()
const chordsB = chord("<F Em Dm G>").voicing()
const melA = note("<[e4 g4] a4 [f4 a4] g4>")
const melB = note("<c5 [b4 g4] f4 [d4 g4]>")

chords: arrange([4, chordsA], [4, chordsA], [4, chordsB], [4, chordsA]).s("piano")
mel: arrange([4, melA], [4, melA], [4, melB], [4, melA]).s("piano")`,
  );
  await expect(page.getByTestId("make-checklist")).toContainText("Brief met.");
  await expect(workbench).toHaveAttribute("data-piece-bars", "16");
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(workbench).toHaveAttribute("data-playing", "1");
  await play.click();
  await song.getByRole("radio", { name: "In your song" }).click();
  await expect(workbench).toHaveAttribute("data-piece-bars", "64");
  await expect(page.getByRole("button", { name: "Loop bars 37–48" })).toHaveAttribute("aria-pressed", "true");
  await play.click();
  await expect(workbench).toHaveAttribute("data-playing", "1");
  await play.click();
  await song.getByRole("radio", { name: "Today's code" }).click();
  await expect(workbench).toHaveAttribute("data-piece-bars", "16");
  await expect(page.getByRole("button", { name: "Loop bars 1–8" })).toHaveAttribute("aria-pressed", "false");
  await expect(editor).toContainText("C Am Dm G");
  await noOverflow(page);
});
