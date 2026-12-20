import { expect, test } from "@playwright/test";

const url = "/src/answers/e2e/keys.html";
test("the computer shortcuts stay in range and differ visually from note names", async ({ page }) => {
  await page.goto(`${url}?one`);
  const piano = page.getByRole("group", { name: /^Piano/ });
  await expect(piano.locator('[data-midi="60"]')).toBeFocused();
  await page.keyboard.press("x");
  await page.keyboard.press("e");
  await page.keyboard.press("z");
  await page.keyboard.press("d");
  await expect(page.getByTestId("heard")).toHaveText("63,64");
  await expect(piano.locator('[data-midi="64"] kbd')).toHaveText("D");
  await expect(piano.locator('[data-midi="63"]')).toHaveAccessibleName(/D sharp or E flat 4/);
  await expect(page.getByText("D♯4/E♭4", { exact: true })).toBeVisible();
  await expect(page.getByText(/boxed letters are computer shortcuts/i)).toBeVisible();
});

test("both edge accidentals fit and octave navigation keeps pitch class", async ({ page }) => {
  await page.goto(url);
  const piano = page.getByRole("group", { name: /^Piano/ });
  const first = piano.locator('[data-midi="58"]');
  const last = piano.locator('[data-midi="73"]');
  await expect(first).toBeVisible();
  for (const key of [first, last]) {
    expect(
      await key.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const limit = el.parentElement?.getBoundingClientRect();
        return limit && box.left >= limit.left && box.right <= limit.right;
      }),
    ).toBe(true);
  }
  await page.keyboard.press("Home");
  await expect(first).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(first).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await expect(piano.locator('[data-midi="70"]')).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(piano.locator('[data-midi="70"]')).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("End");
  await expect(last).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("heard")).toHaveText("58,70,73");
});

test("the dark theme preserves the piano pattern and the staff crosses middle C", async ({ page }) => {
  await page.goto(url);
  const notes = page.getByTestId("trial-staff").locator(".abcjs-note");
  await expect(notes).toHaveCount(4);
  const abc = (await page.locator("pre").textContent())?.replaceAll(/!class=oak-e\d+!/g, "");
  expect(abc).toMatch(/B,4 C4 (_D4 C4|\^C4 =C4)/);
  const rows = await notes.evaluateAll((nn) =>
    nn.map((n) => n.querySelector(".abcjs-notehead")?.getBoundingClientRect().y),
  );
  expect(rows[0] as number).toBeGreaterThan(rows[1] as number);
  expect(rows[3]).toBe(rows[1]);
  const keyboard = page.getByTestId("key-highlight");
  await expect(keyboard).toHaveAccessibleName(
    /Black key between white keys 8 and 9.*First in a group of two/,
  );
  const brightness = await keyboard
    .locator("rect")
    .evaluateAll((keys) => keys.map((k) => Number(getComputedStyle(k).fill.match(/\d+/)?.[0])));
  expect(brightness[0]).toBeGreaterThan(brightness[14] as number);
  const reference = page.getByRole("group", { name: "Another octave" });
  const colors = await reference
    .getByRole("button")
    .evaluateAll((keys) => keys.map((k) => Number(getComputedStyle(k).backgroundColor.match(/\d+/)?.[0])));
  expect(colors[0]).toBeLessThan(colors[1] as number);
});

test("the lesson diagram marks written octaves, flats, sharps and ascending scale degrees", async ({
  page,
}) => {
  await page.goto(url);
  const diagrams = page.getByRole("img", { name: /Keyboard with .* marked/ });
  await expect(diagrams).toHaveCount(3);
  const names = diagrams.first();
  await expect(names).toHaveAccessibleName(/B♭3.*B3.*C4.*C♯4/);
  expect((await names.locator("text").allTextContents()).sort()).toEqual(["B", "B♭", "C", "C♯"]);
  const degrees = diagrams.nth(1);
  await expect(degrees).toHaveAccessibleName(/G4.*A4.*B4.*C5.*D5.*E5.*F♯5.*G5/);
  const positions = await degrees
    .locator("text")
    .evaluateAll((labels) =>
      labels
        .map((text) => [Number(text.textContent), text.getBoundingClientRect().x])
        .sort(([a], [b]) => Number(a) - Number(b)),
    );
  expect(positions.map(([degree]) => degree)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  const xs = positions.map(([, x]) => x);
  expect(xs).toEqual([...xs].sort((a, b) => Number(a) - Number(b)));
  const mixed = diagrams.last();
  await expect(mixed).toHaveAccessibleName(/C♯4.*D♭4.*E4 \(degree 3\)/);
  expect(await mixed.locator("g:has(text)").count()).toBe(2);
});
