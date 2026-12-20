import { expect, type Page, test } from "@playwright/test";

const url = "/src/answers/e2e/reading-size.html";

async function size(page: Page) {
  return page.getByTestId("trial-staff").evaluate((el) => {
    const svg = el.querySelector("svg")?.getBoundingClientRect();
    const rows = [...el.querySelectorAll("g.abcjs-staff")].map((e) => e.getBoundingClientRect());
    const notes = [...el.querySelectorAll(".abcjs-notehead")].map((e) => e.getBoundingClientRect());
    return {
      svg: [svg?.width, svg?.height],
      rows: rows.length,
      width: Math.round(rows[0]?.width ?? 0),
      height: Math.round(rows[0]?.height ?? 0),
      heads: notes.length,
      headSize: Math.min(...notes.map((n) => n.height)),
      contained:
        !!svg &&
        notes.length > 0 &&
        notes.every(
          (n) => n.left >= svg.left && n.right <= svg.right && n.top >= svg.top && n.bottom <= svg.bottom,
        ) &&
        svg.right <= innerWidth &&
        document.documentElement.scrollWidth <= innerWidth,
    };
  });
}

test("the ledger note stays visibly distinct on desktop and a narrow phone", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto(url);
  const staff = page.getByTestId("trial-staff");
  await expect(staff.locator("g.abcjs-note")).toHaveCount(6);
  const big = await size(page);
  await staff.screenshot({ path: info.outputPath("desktop.png") });
  console.log("QA desktop", JSON.stringify(big));
  await page.setViewportSize({ width: 320, height: 700 });
  await expect.poll(async () => (await size(page)).rows, { timeout: 2000 }).toBe(2);
  const small = await size(page);
  await staff.screenshot({ path: info.outputPath("phone.png") });
  console.log("QA phone", JSON.stringify(small));
  expect(big.height).toBeGreaterThanOrEqual(40);
  expect(big.width).toBeGreaterThan(500);
  expect(small.height).toBeGreaterThanOrEqual(32);
  for (const metrics of [big, small]) {
    expect(metrics.headSize).toBeGreaterThanOrEqual(7.5);
    expect(metrics.heads).toBe(6);
    expect(metrics.contained).toBe(true);
  }
  const tree = await page.getByRole("figure").ariaSnapshot();
  expect(tree).toMatch(/3\/4.*ledger line below.*line 1 from the bottom.*(sharp|flat).*bar 2/);
  expect(tree).not.toMatch(/[A-G][#♯b♭]?\d|degree|solfege/);
  await page.setViewportSize({ width: 1376, height: 900 });
  await expect.poll(async () => (await size(page)).rows).toBe(1);
  expect(errors).toEqual([]);
});

for (const kind of ["lead", "rhythm"]) {
  test(`all the ${kind} bars remain visible at phone width`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(`${url}?${kind}`);
    const staff = page.getByTestId("trial-staff");
    const lead = kind === "lead";
    await expect(staff.locator("g.abcjs-note")).toHaveCount(lead ? 12 : 16);
    const metrics = await size(page);
    console.log(`QA ${kind}`, JSON.stringify(metrics));
    expect(metrics.contained).toBe(true);
    expect(metrics.rows).toBeGreaterThanOrEqual(2);
    expect(metrics.headSize).toBeGreaterThanOrEqual(7);
    if (lead) {
      await expect(staff).toContainText("Am");
      expect(await page.getByRole("figure").ariaSnapshot()).toContain("C, Am, F, G");
    }
  });
}

test("a failed drawing exposes positions and offers a keyboard retry without sound or pitch names", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = Document.prototype.createElementNS;
    Document.prototype.createElementNS = new Proxy(original, {
      apply(target, receiver, args) {
        if (args[1] === "svg" && document.querySelector('[data-testid="trial-staff"]')) {
          Document.prototype.createElementNS = original;
          throw Error("Synthetic first drawing failure");
        }
        return Reflect.apply(target, receiver, args);
      },
    });
  });
  await page.goto(url);
  const figure = page.getByRole("figure");
  await expect(figure.getByRole("status")).toContainText("Read the notation in words");
  await expect(figure.locator("figcaption")).toContainText("first ledger line below");
  await expect(figure.locator("figcaption")).not.toHaveClass(/sr-only/);
  expect(await figure.ariaSnapshot()).not.toMatch(/Hear it|[A-G][#♯b♭]?\d|degree|solfege/);
  await figure.getByRole("button", { name: "Try drawing again" }).press("Enter");
  await expect(figure.locator("g.abcjs-note")).toHaveCount(6);
  await expect(figure.getByRole("status")).toHaveCount(0);
  await expect(figure.locator("figcaption")).toHaveClass(/sr-only/);
});
