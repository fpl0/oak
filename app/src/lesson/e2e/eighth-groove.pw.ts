import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the eighth-note brief checks the rhythm inside the group and hears custom drum lines", async ({
  page,
}) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  await seed(page, "after U01.L03");
  await page.goto("/learn/U01.L04?step=S8");
  await stepIs(page, "S8");
  const list = page.getByTestId("make-checklist");
  const status = page.getByTestId("make-status");
  const code = page.getByTestId("editor-root").locator(".cm-content");
  const write = async (parts: string) => {
    await code.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`setcpm(106/4)\n${parts}`);
  };
  const rule = (id: string) => list.locator(`[data-rule="${id}"]`);
  await expect(rule("brackets")).toContainText("one beat split in two");
  await write('pulse: s("bd [bd] sd ~ bd ~ sd ~")');
  await expect(status).toContainText("second half");
  await expect(rule("brackets")).toHaveAttribute("data-ok", "0");
  await expect(rule("backbeat")).toHaveAttribute("data-ok", "1");
  await write('shimmer: s("[hh hh]*4")');
  await expect(status).toContainText("Brief met.");
  await expect(rule("brackets")).toHaveAttribute("data-ok", "1");
  await expect(rule("backbeat")).toHaveAttribute("data-ok", "0");
  await write('thump: s("bd [~ bd] ~ ~")\ncrackle: s("~ sd ~ sd")');
  await expect(rule("kick-on-an-and")).toHaveAttribute("data-ok", "1");
  await expect(rule("backbeat")).toHaveAttribute("data-ok", "1");
  await expect(rule("brackets")).toHaveAttribute("data-ok", "1");
  await expect(status).toContainText("Brief met.");
});
