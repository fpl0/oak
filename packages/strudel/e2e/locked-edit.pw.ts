import { expect, type Page, test } from "@playwright/test";
import type { EditorHandle, EditorOptions } from "../src/types.ts";
import { openPage } from "./helpers.ts";

type TestPage = Window & {
  __oak: {
    mountImperative(id: string, code: string, opts: Partial<EditorOptions>): EditorHandle;
  };
  locked: EditorHandle;
  edits: string[];
  announcements: string[];
};

const code = 's("bd").fast(2)';
const amount = { from: 13, to: 14 };
const id = "oak_lock_0_";

test("reopened multiline drafts keep both live regions through typing and starter resets", async ({
  page,
}) => {
  const errors = await openPage(page);
  const starter = 's("a")\nn("b")';
  const draft = 's("aaaa")\n.fast(2)\nn("")';
  await page.evaluate(
    ({ id, starter, draft }) => {
      const w = window as unknown as TestPage;
      const permissions = {
        starter,
        editable: [
          { from: 0, to: starter.indexOf("\n") },
          { from: starter.indexOf("b"), to: starter.indexOf("b") + 1 },
        ],
      };
      const h = w.__oak.mountImperative(id, draft, { readOnly: permissions });
      w.locked = h;
      // A controlled host supplies the starter's original ranges again after every keystroke.
      h.view.dom.addEventListener("keyup", () => h.setEditable({ ...permissions }));
      h.view.focus();
    },
    { id, starter, draft },
  );
  const ranges = () => page.evaluate(() => (window as unknown as TestPage).locked.editableRanges());
  const move = (at: number) =>
    page.evaluate((pos) => {
      const h = (window as unknown as TestPage).locked;
      h.view.dispatch({ selection: { anchor: pos } });
      h.view.focus();
    }, at);
  const value = () => page.evaluate(() => (window as unknown as TestPage).locked.getCode());
  const end = draft.lastIndexOf("\n");
  const empty = draft.lastIndexOf('"');
  expect(await ranges()).toEqual([
    { from: 0, to: end },
    { from: empty, to: empty },
  ]);
  await move(end);
  await page.keyboard.type(".slow(2)");
  await move(empty + 8);
  await page.keyboard.type("abc");
  expect(await value()).toBe('s("aaaa")\n.fast(2).slow(2)\nn("abc")');
  await move(end + 10);
  await page.keyboard.type("z");
  await expect(page.locator(".oak-locked-edit")).toBeVisible();
  await page.evaluate((text) => (window as unknown as TestPage).locked.setCode(text), starter);
  expect(await ranges()).toEqual([
    { from: 0, to: starter.indexOf("\n") },
    { from: starter.indexOf("b"), to: starter.indexOf("b") + 1 },
  ]);
  await move(starter.indexOf("b"));
  await page.keyboard.type("123");
  expect(await value()).toBe('s("a")\nn("123b")');
  await page.keyboard.press("ControlOrMeta+z");
  expect(await value()).toBe(starter);
  await page.keyboard.press("ControlOrMeta+z");
  expect(await value()).toBe('s("aaaa")\n.fast(2).slow(2)\nn("abc")');
  expect(await ranges()).toEqual([
    { from: 0, to: end + 8 },
    { from: empty + 8, to: empty + 11 },
  ]);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  expect(await value()).toBe(starter);
  expect(await ranges()).toEqual([
    { from: 0, to: starter.indexOf("\n") },
    { from: starter.indexOf("b"), to: starter.indexOf("b") + 1 },
  ]);
  expect(errors).toEqual([]);
});

async function setup(page: Page, editable = [amount]) {
  const errors = await openPage(page);
  await page.evaluate(
    ({ id, code, editable }) => {
      const w = window as unknown as TestPage;
      w.edits = [];
      w.announcements = [];
      const editor = w.__oak.mountImperative(id, code, {
        readOnly: { editable },
        onChange: (value) => w.edits.push(value),
      });
      w.locked = editor;
      editor.setMarks(editable.map((range) => ({ range, kind: "target" })));
      const live = editor.view.dom.querySelector('[aria-live="polite"]');
      if (!live) throw new Error("Missing editor live region");
      new MutationObserver(() => {
        if (live.textContent?.trim()) w.announcements.push(live.textContent);
      }).observe(live, { childList: true, subtree: true });
      editor.view.focus();
    },
    { id, code, editable },
  );
  const root = page.getByTestId(id);
  const status = root.locator(".oak-locked-edit");
  const content = root.locator(".cm-content");
  const read = () =>
    page.evaluate(() => {
      const w = window as unknown as TestPage;
      const { anchor, head } = w.locked.view.state.selection.main;
      return { code: w.locked.getCode(), anchor, head, edits: w.edits, announcements: w.announcements };
    });
  return { errors, status, content, read };
}

test("typing outside a box explains the lock once and lets Tab return to the editable code", async ({
  page,
}) => {
  const { status, content, read, errors } = await setup(page);
  await page.keyboard.type("abc");
  await expect(status).toBeVisible();
  await expect(status).toContainText(/locked.*outline/i);
  await expect(content).toBeFocused();
  expect(await read()).toMatchObject({
    code,
    anchor: 0,
    head: 0,
    edits: [],
    announcements: [expect.stringMatching(/locked.*outline/i)],
  });
  await page.keyboard.press("Tab");
  await expect(status.getByRole("button", { name: /select editable code/i })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(status).toHaveCount(0);
  await expect(content).toBeFocused();
  expect(await read()).toMatchObject({ code, anchor: 13, head: 14 });
  await page.keyboard.type("3");
  expect(await read()).toMatchObject({ code: 's("bd").fast(3)', edits: ['s("bd").fast(3)'] });
  expect(errors).toEqual([]);
});

test("a paste across a locked boundary is rejected as a whole and preserves the selection", async ({
  page,
}) => {
  const { status, content, read, errors } = await setup(page);
  await page.evaluate(() => {
    (window as unknown as TestPage).locked.view.dispatch({ selection: { anchor: 14, head: 12 } });
  });
  // Keep the OS clipboard out of this check.
  await content.evaluate((element) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "9");
    element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  });
  await expect(status).toBeVisible();
  expect(await read()).toMatchObject({ code, anchor: 14, head: 12, edits: [] });
  await page.keyboard.press("Escape");
  await expect(status).toHaveCount(0);
  expect(await read()).toMatchObject({ code, anchor: 14, head: 12, edits: [] });
  await page.keyboard.press("Backspace");
  await expect(status).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(content).toBeFocused();
  expect(await read()).toMatchObject({ code, anchor: 14, head: 12, edits: [] });
  await page.keyboard.press("Delete");
  await expect(status).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(status).toHaveCount(0);
  await page.keyboard.type("5");
  expect(await read()).toMatchObject({ code: 's("bd").fast(25)' });
  expect(errors).toEqual([]);
});

test("a mixed edit changes nothing and the next valid edit clears the message", async ({ page }) => {
  const { status, read, errors } = await setup(page);
  await page.evaluate((amount) => {
    const { view } = (window as unknown as TestPage).locked;
    view.dispatch({
      changes: [
        { from: 0, insert: "_" },
        { ...amount, insert: "9" },
      ],
      userEvent: "input",
    });
  }, amount);
  await expect(status).toBeVisible();
  expect(await read()).toMatchObject({ code, edits: [] });
  await page.evaluate((amount) => {
    const { view } = (window as unknown as TestPage).locked;
    view.dispatch({ changes: { ...amount, insert: "7" }, userEvent: "input" });
  }, amount);
  await expect(status).toHaveCount(0);
  expect(await read()).toMatchObject({ code: 's("bd").fast(7)', edits: ['s("bd").fast(7)'] });
  expect(errors).toEqual([]);
});

test("recovery follows mapped gaps, including an empty one, and clears on reconfiguration", async ({
  page,
}) => {
  const { status, content, read, errors } = await setup(page, [
    { from: 3, to: 5 },
    { from: 15, to: 15 },
  ]);
  await page.evaluate(() => {
    const editor = (window as unknown as TestPage).locked;
    editor.view.dispatch({ changes: { from: 3, to: 5, insert: "rim" } });
    editor.view.dispatch({ selection: { anchor: 14 } });
  });
  await page.keyboard.type("x");
  await status.getByRole("button", { name: /select nearest gap/i }).click({ timeout: 3000 });
  await expect(content).toBeFocused();
  await expect(status).toHaveCount(0);
  expect(await read()).toMatchObject({ anchor: 16, head: 16, code: 's("rim").fast(2)' });
  await page.keyboard.insertText(".slow(2)");
  expect(await read()).toMatchObject({ code: 's("rim").fast(2).slow(2)' });
  await page.evaluate(() =>
    (window as unknown as TestPage).locked.view.dispatch({ selection: { anchor: 0 } }),
  );
  await page.keyboard.type("x");
  await expect(status).toBeVisible();
  await page.evaluate(() => (window as unknown as TestPage).locked.setEditable(undefined));
  await expect(status).toHaveCount(0);
  await page.keyboard.type("z");
  expect(await read()).toMatchObject({ code: 'zs("rim").fast(2).slow(2)' });
  expect(errors).toEqual([]);
});
