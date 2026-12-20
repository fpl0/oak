import { expect, test } from "./support.ts";
import { noOverflow } from "./w3support.ts";

test("the lesson recap gives keyboard access to a definition and a fresh musical contrast with no code or credit", async ({
  page,
}) => {
  const recap = page.getByTestId("recap").first();
  const button = (name: string) => recap.getByRole("button", { name, exact: true });
  const editor = page.locator(".cm-content").first();
  await page.goto("/learn/U07.L04?preview=true&step=S7");
  await expect(recap).toBeVisible({ timeout: 20000 });
  const before = await editor.textContent();
  const credit: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/(attempts|complete|recall|reviews|rate)\b/.test(r.url()))
      credit.push(r.url());
  });
  const word = button("passing tone");
  await word.focus();
  await page.keyboard.press("Enter");
  await expect(word).toHaveAttribute("aria-expanded", "true");
  await expect(recap.getByRole("definition")).toContainText("steps between two chord tones");
  await button("Hear example").click();
  await expect(button("Stop")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(word).toBeFocused();
  await expect(recap.getByRole("definition")).toHaveCount(0);
  await button("Name it by ear").click();
  const practice = recap.getByTestId("word-test");
  const play = button("Play example");
  await expect(practice).not.toContainText(/passing tone|neighbour tone|\.scale|note\(/);
  await expect(button("Hear the high line alone")).toHaveCount(0);
  await play.click();
  await expect(practice).toContainText("Playing…");
  await button("Stop").click();
  await expect(button("Show two terms")).toHaveCount(0);
  await play.click();
  await expect(button("Show two terms")).toBeVisible({ timeout: 10000 });
  await expect(button("Hear the high line alone")).toHaveCount(0);
  await expect(practice).not.toContainText(/passing tone|neighbour tone/);
  await button("Show two terms").click();
  await button("neighbour tone").click();
  await expect(practice).toContainText(/You heard (passing tone|neighbour tone)/);
  await expect(practice).toContainText("Try it in your own music.");
  await button("Hear the high line alone").click();
  await expect(practice).toContainText("Playing…");
  await button("Stop").click();
  await button("Hear passing tone").click();
  await expect(practice).toContainText("Playing…");
  await button("Try a fresh example").click();
  await expect(play).toBeFocused();
  await expect(practice).not.toContainText(/passing tone|neighbour tone/);
  await expect(button("Hear the high line alone")).toHaveCount(0);
  await play.click();
  await button("Hear the high line alone").click();
  await expect(practice).not.toContainText(/passing tone|neighbour tone/);
  await button("Show two terms").click();
  await button("passing tone").click();
  await expect(practice).toContainText("Try it in your own music.");
  await button("Back to words").click();
  await expect(editor).toHaveText(before ?? "");
  await noOverflow(page);
  expect(credit).toEqual([]);
});

test("a late example plays both bars and the new exercise waits for the release before asking for a name", async ({
  page,
}) => {
  await page.goto("/learn/U07.L05?preview=true&step=S7");
  const recap = page.getByTestId("recap").first();
  const button = (name: string) => recap.getByRole("button", { name, exact: true });
  await button("suspension").click({ timeout: 20000 });
  await expect(recap).toContainText("2 bars · 4/4");
  await button("Hear example").click();
  await expect(button("Stop")).toBeVisible();
  await expect(button("Hear example")).toBeVisible({ timeout: 15000 });
  await expect(recap.getByRole("alert")).toHaveCount(0);
  await button("Name it by ear").click();
  await button("Play example").click();
  await expect(recap).toContainText("Playing…");
  await button("Show two terms").click({ timeout: 15000 });
  await button("appoggiatura").click();
  await expect(recap).toContainText(/holds across the chord change|leaps into the clash/);
  await noOverflow(page);
});

test("the first drum contrast and a two-bar seven-eighths definition fit a narrow recap", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const recap = page.getByTestId("recap").first();
  const button = (name: string) => recap.getByRole("button", { name, exact: true });
  await page.goto("/learn/U01.L05?preview=true&step=S7");
  await button("Name it by ear").click({ timeout: 20000 });
  await button("Play example").click();
  await button("Show two terms").click({ timeout: 12000 });
  await button("eighth note").click();
  await expect(recap).toContainText(/One hat lands|Two even hat sounds/);
  await noOverflow(page);
  await page.goto("/learn/R2.L01?preview=true&step=S6");
  await expect(button("Name it by ear")).toHaveCount(0);
  await button("grouping").click();
  await expect(recap).toContainText("2 bars · 7/8");
  await button("Hear example").click();
  await expect(button("Stop")).toBeVisible();
  await expect(button("Hear example")).toBeVisible({ timeout: 15000 });
  await expect(recap.getByRole("alert")).toHaveCount(0);
  await noOverflow(page);
});
