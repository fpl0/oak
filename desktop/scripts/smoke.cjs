// From desktop, after packaging: node scripts/smoke.cjs [path/to/Oak.app].
// Exercise the signed shell and its bundled server. Both runs share only
// the temporary learner and browser profile created here.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { _electron, expect: check } = require("@playwright/test");
const expect = check.configure({ timeout: 20000 });

const bundle = path.resolve(process.argv[2] || path.join(__dirname, "../release/mac-arm64/Oak.app"));
const executablePath = path.join(bundle, "Contents/MacOS/Oak");
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "oak-native-")));
const profile = path.join(root, "profile");
const data = path.join(root, "data");
const output = process.env.OAK_SMOKE_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });

async function checkRestoredFont(page) {
  const { origin } = new URL(page.url());
  const read = async (endpoint) => {
    const response = await page.request.get(`${origin}/api/${endpoint}`, {
      headers: { origin, "X-Oak": "1" },
    });
    assert.equal(response.status(), 200, endpoint);
    return response;
  };
  const revision = "x-oak-course-revision";
  const previous = (await read("bootstrap")).headers()[revision];
  const backup = await read("backup/export?audio=0");
  await page.goto(`${origin}/settings/appearance`);
  const contrast = page.getByRole("switch", { name: "High contrast" });
  await contrast.click();
  await expect(contrast).toBeChecked();
  await page.getByRole("link", { name: "Data", exact: true }).click();
  await expect(page.getByRole("button", { name: "Export backup" })).toBeVisible();
  // Keep the native confirmation dialog out of an unattended run. Accept only this temporary archive.
  await page.evaluate(() => {
    const confirm = window.confirm;
    window.confirm = (question) => {
      window.confirm = confirm;
      return question.includes("smoke.oakbackup");
    };
  });
  await page.locator('input[accept*="oakbackup"]').setInputFiles({
    name: "smoke.oakbackup",
    mimeType: "application/zip",
    buffer: await backup.body(),
  });
  await expect(page.getByText("Backup restored", { exact: true })).toBeVisible();
  const restored = await read("bootstrap");
  const current = restored.headers()[revision];
  assert.ok(previous && current && current !== previous, "Restore must replace the course revision");
  assert.equal((await restored.json()).settings.editorFontSize, 15);

  // Use Oak's own navigation so the key goes to the same renderer that imported the archive.
  await page.getByRole("link", { name: "Appearance", exact: true }).click();
  await expect(contrast).toBeChecked();
  const slider = page.getByRole("slider", { name: "Editor font size" });
  await expect(page.locator("html")).toHaveCSS("--oak-editor-size", "15px");
  await expect(slider).toHaveValue("15");
  await slider.scrollIntoViewIfNeeded();
  await slider.focus();
  await expect(slider).toBeFocused();
  const keys = await slider.evaluateHandle((input) => {
    const received = [];
    input.addEventListener("keydown", (e) => received.push([e.key, e.isTrusted]));
    return received;
  });
  const writes = [];
  page.on("response", (response) => {
    if (response.url() === `${origin}/api/settings/editorFontSize`) writes.push(response);
  });
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await keys.jsonValue(), [["ArrowRight", true]], "Font slider must receive one keydown");
  await expect(slider).toHaveValue("16");
  await expect.poll(() => writes.length).toBe(1);
  assert.equal(writes[0].status(), 200);
  const request = writes[0].request();
  assert.equal(request.method(), "PUT");
  assert.equal(request.headers()[revision], current);
  assert.equal(request.postDataJSON().value, 16);
  const persisted = await read("bootstrap");
  assert.equal((await persisted.json()).settings.editorFontSize, 16);
  await page.reload();
  await expect(slider).toHaveValue("16");
  await expect(page.locator("html")).toHaveCSS("--oak-editor-size", "16px");
  await expect(contrast).toBeChecked();
  assert.equal(writes.length, 1, "The single keypress must only save once");
  console.log("Restored backup, High contrast and one ArrowRight font edit persisted after reload.");
}

async function run(reopen) {
  const env = { ...process.env, OAK_DATA_DIR: data };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({
    executablePath,
    timeout: 45000,
    env,
    args: [`--user-data-dir=${profile}`],
  });
  let page;
  const shot = async (name) => {
    if (output && page) await page.screenshot({ path: path.join(output, `${name}.png`) });
  };
  try {
    page = await app.firstWindow({ timeout: 45000 });
    page.setDefaultTimeout(25000);
    assert.equal(fs.realpathSync(await app.evaluate(({ app }) => app.getPath("userData"))), profile);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\//, { timeout: 60000 });
    assert.ok(fs.existsSync(path.join(data, "oak.db")), "Bundled server needs its own database");
    const id = (name) => page.getByTestId(name);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const step = (name) => expect(id("onboarding")).toHaveAttribute("data-step", name);
    const size = async (w, h) => {
      await app.evaluate(
        ({ BrowserWindow }, [width, height]) => {
          BrowserWindow.getAllWindows()[0].setSize(width, height);
        },
        [w, h],
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(w);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
        .toBeLessThanOrEqual(1);
    };
    const audible = () =>
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.isCurrentlyAudible());
    if (!reopen) {
      await expect(page.getByRole("heading", { name: "Welcome to Oak" })).toBeVisible();
      await shot("first-open");
      await page.getByRole("link", { name: "Begin", exact: true }).click();
      await step("welcome");
      await shot("welcome");
      await size(960, 640);
      await id("start-sound").click();
      await step("loop");
      await expect.poll(audible).toBe(true);
      await id("loop-continue").click();
      await step("edit");
      await id("transport").getByTestId("play-toggle").click();
      await expect.poll(audible).toBe(false);
      await button("Select the boxed number").click();
      await page.keyboard.type("2");
      await expect(page.locator(".oak-mark-target")).toHaveText("2");
      await shot("edit");
      await button("Play my edit").click();
      await step("react");
      await button("Piano alone").click();
      await expect.poll(audible).toBe(true);
      await id("react-actions").getByTestId("result-continue").click();
      await step("prefs");
      await id("flavour-pop").click();
      await button("Play in Quiet mode").click();
      await step("first-sing");
      await expect(id("onboarding")).toHaveAttribute("data-quiet", "1");
      await id("first-sing-start").press("Enter");
      await id("first-sing-heard").waitFor();
      await id("part-actions").getByTestId("result-continue").press("Enter");
      await step("sketch");
      await id("select-melody").click();
      await page.keyboard.type("0 ~ 2 ~");
      await expect(page.locator(".cm-content")).toContainText("[0 ~ 2 ~]");
      await page.keyboard.press("ControlOrMeta+Enter");
      await expect.poll(audible).toBe(true);
      await id("sketch-save").click();
      await step("coda");
      await button("Finish and open Sketch 001 in Studio").click();
      await expect(page.locator(".cm-content")).toContainText("[0 ~ 2 ~]");
      await shot("studio-small");
      await size(1440, 920);
      const palette = page.getByRole("dialog", { name: "Command palette" });
      await button("Command palette").click();
      await expect(palette).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(palette).toBeHidden();
      await id("studio-tools").getByRole("radio", { name: "All tools" }).click();
      await expect(id("loop-control")).toBeVisible();
      await shot("studio-full");
      const studioCode = id("editor-root").locator(".cm-content");
      await id("compose-view").click();
      await expect(studioCode).toBeFocused();
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.type(" // quiet take");
      await page.keyboard.press("ControlOrMeta+Shift+e");
      await expect(id("compose-view")).toHaveAttribute("aria-pressed", "false");
      await expect(studioCode).toBeFocused();
      await expect(studioCode).toContainText("// quiet take");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(studioCode).not.toContainText("// quiet take");
      await expect(studioCode).toContainText("[0 ~ 2 ~]");
      console.log("Bundled audio, first edit, Quiet mode, save, Studio and header controls passed.");
    } else {
      await expect(page.getByRole("heading", { name: "Welcome to Oak" })).toHaveCount(0);
      await page.locator(`a[data-nav="studio"]`).click();
      await page.getByText("Sketch 001", { exact: true }).first().click();
      await expect(page.locator(".cm-content")).toContainText("[0 ~ 2 ~]");
      await expect(id("studio-tools").getByRole("radio", { name: "All tools" })).toHaveAttribute(
        "aria-checked",
        "true",
      );
      // Synthetic local learner only. A silent/blank result in the packaged
      // renderer can still pass a separate Vite browser walkthrough.
      await page.locator(`a[data-nav="transcribe"]`).click();
      await page.getByText("No file? Try an Oak recording").click();
      await button("Short duet").click();
      const draft = page.locator(".cm-content").first();
      await expect(id("transport-play")).toBeEnabled();
      await expect(draft).toHaveText("");
      await id("transport-play").click();
      await expect.poll(audible).toBe(true);
      await id("transport-play").click();
      await expect.poll(audible).toBe(false);
      const ear = id("by-ear");
      const action = (name) => ear.getByRole("button", { name, exact: true }).click();
      const take = 'melody: note("<[d4 e4 g4@2] [a4 g4 f4@2] [d4 ~ e4 d4] [c4@3 ~]>")';
      await draft.click();
      await page.keyboard.insertText(take);
      await action("Save before checking");
      await expect(ear).toContainText("Saved v1");
      await action("Check by ear");
      await action("Check this part");
      await expect(ear).toContainText("Bar 1, beat 1");
      await action("Hear two beats");
      await expect.poll(audible).toBe(true);
      await expect(ear).toContainText("Your draft · two beats");
      await action("Stop two beats");
      await action("Select in draft");
      await page.keyboard.insertText("c4");
      const fixed = take.replace("d4 e4", "c4 e4");
      await expect(draft).toHaveText(fixed);
      await action("Check this part");
      await expect(ear).toContainText("All 4 bars match");
      await action("Show Oak’s count");
      await action("Use this count");
      await expect(id("grid-summary")).toContainText("88 BPM");
      await id("save-version").click();
      await expect(id("version-state")).toHaveText("Saved v2");
      await shot("duet-fixed");
      await page.reload();
      await expect(draft).toHaveText(fixed);
      await id("transcription-variation").getByRole("button", { name: "Write in Studio" }).click();
      await expect(page).toHaveURL(/\/studio\/[^/?]+$/);
      await expect(draft).toHaveText(fixed);
      await shot("duet-in-studio");
      console.log("Bundled duet playback, blank draft, local correction, reload and Studio transfer passed.");
      await page.locator(`a[data-nav="oak"]`).click();
      const next = page.getByRole("link", { name: /What's next/ }).first();
      await expect(next).toBeVisible();
      await shot("tree");
      const href = await next.getAttribute("href");
      assert.ok(href && !href.startsWith("#"));
      const target = new URL(href, page.url());
      assert.equal(target.origin, new URL(page.url()).origin);
      await next.click();
      await expect.poll(() => new URL(page.url()).pathname).toBe(target.pathname);
      console.log("Relaunch, saved notes, tools and What's next passed.");
      await checkRestoredFont(page);
    }
    assert.deepEqual(errors, []);
  } catch (e) {
    await shot("failure").catch(() => {});
    if (page && output)
      fs.writeFileSync(
        path.join(output, "failure.txt"),
        await page
          .locator("body")
          .ariaSnapshot({ timeout: 4000 })
          .catch(() => ""),
      );
    throw e;
  } finally {
    await app.close();
  }
}

async function main() {
  try {
    await run(false);
    await run(true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
