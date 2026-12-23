import { expect, type Page, test } from "@playwright/test";
import { noHmr, patchProfile, resetData } from "./helpers.ts";
import { stack } from "./playwright.config.ts";

// Synthetic tracks only. Keep Chromium on fake devices even if the override fails.
test.use({
  launchOptions: {
    args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-device-for-media-stream"],
  },
});

test.beforeEach(async ({ request, page }) => {
  await resetData(request, stack.apiURL);
  await patchProfile(request, stack.apiURL, { inputKind: "builtin", outputKind: "wired", noiseFloorDb: -60 });
  await noHmr(page);
  await page.addInitScript(() => {
    let count = 0;
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const flags = document.documentElement.dataset;
      flags.opens = String(++count);
      const requested = typeof constraints?.audio === "object" ? constraints.audio.deviceId : null;
      flags.input =
        typeof requested === "object" && requested && "exact" in requested
          ? String(requested.exact)
          : "default";
      if (flags.input === "gone") throw new DOMException("Test unavailable", "OverconstrainedError");
      if (flags.deny) throw new DOMException("Test denied", "NotAllowedError");
      const ctx = new AudioContext();
      const dest = ctx.createMediaStreamDestination();
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.frequency.value = 440;
      gain.gain.value = flags.silent ? 0 : 0.1;
      tone.connect(gain).connect(dest);
      tone.start();
      const track = dest.stream.getAudioTracks()[0] as MediaStreamTrack;
      if (flags.liveDevice) {
        const id = flags.liveDevice;
        track.getSettings = () => (id === "unlabelled" ? {} : { deviceId: id });
      }
      const stop = track.stop.bind(track);
      track.stop = () => {
        if (track.readyState === "ended") return;
        stop();
        flags.closed = String(count);
        void ctx.close();
      };
      window.addEventListener("test-mic-ended", () => track.dispatchEvent(new Event("ended")), {
        once: true,
      });
      return dest.stream;
    };
  });
});

async function unplug(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("test-mic-ended")));
}

test("a denied mic can be retried and a closed live meter never counts stale sound", async ({ page }) => {
  await page.goto("/settings/voice/setup?part=mic");
  await page.evaluate(() => {
    document.documentElement.dataset.deny = "yes";
  });
  await page.getByTestId("mic-allow").click();
  await expect(page.getByTestId("mic-denied")).toBeVisible();
  await page.evaluate(() => {
    delete document.documentElement.dataset.deny;
  });
  await page.getByTestId("result-retry").click();
  await expect(page.getByTestId("mic-live")).toBeVisible();
  await expect(page.getByTestId("result-continue")).toBeEnabled();
  await page.keyboard.press("ControlOrMeta+Shift+m");
  await expect(page.locator("html")).toHaveAttribute("data-closed", "2");
  await expect(page.getByTestId("mic-live")).toHaveCount(0, { timeout: 1400 });
  await expect(page.getByTestId("step-status")).toContainText(/microphone stopped/i);
  await page.getByTestId("mic-allow").press("Enter");
  await expect(page.getByTestId("mic-live")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-opens", "3");
});

test("an interrupted quiet check saves nothing and can be retried", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/profile/calibration") && r.method() === "POST") writes.push(r.method());
  });
  await page.goto("/settings/voice/setup?part=noise");
  await page.evaluate(() => {
    document.documentElement.dataset.silent = "yes";
  });
  const start = page.getByTestId("noise-start");
  await start.click();
  await expect(page.locator("html")).toHaveAttribute("data-opens", "1");
  await unplug(page);
  await expect(page.locator("html")).toHaveAttribute("data-closed", "1");
  await expect(page.getByTestId("step-status")).toContainText(/microphone stopped/i, { timeout: 4500 });
  expect(writes).toEqual([]);
  await start.press("Enter");
  await expect(page.getByTestId("result-continue")).toBeEnabled({ timeout: 8000 });
  expect(writes).toHaveLength(1);
});

for (const part of ["first-sing", "match"]) {
  test(`interruption stops ${part} without grading a partial take or reopening the microphone`, async ({
    page,
  }) => {
    await page.goto(`/settings/voice/setup?part=${part}`);
    const start = page.getByTestId(`${part}-start`);
    await start.click();
    await expect(page.getByTestId(`${part}-status`)).toContainText(/sing it back|hold it/i, {
      timeout: 12000,
    });
    await unplug(page);
    await expect(page.getByTestId("step-status")).toContainText(/microphone stopped/i, { timeout: 2000 });
    await expect(page.getByTestId("match-trials")).toHaveCount(0);
    await expect(page.getByTestId("first-sing-takes")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-opens", "1");
    await (part === "match" ? page.getByTestId("result-retry") : start).press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-opens", "2");
  });
}

test("the singing widget discards an interrupted take and retries without a graded miss", async ({
  page,
}) => {
  await page.goto("/src/answers/dev/gallery.html?only=mic&state=idle&pin=1");
  const widget = page.locator('[data-live="mic"]');
  const phase = widget.getByTestId("sing-phase");
  const sing = widget.getByRole("button", { name: "Sing", exact: true });
  await sing.click();
  await expect(phase).toHaveText(/Get ready|Sing now|Count-in/);
  await unplug(page);
  await expect(widget.getByRole("alert")).toContainText(/microphone stopped/i, { timeout: 1600 });
  await expect(phase).not.toContainText("Done");
  await expect(sing).toBeEnabled();
  await sing.press("Enter");
  await expect(phase).toHaveText(/Get ready|Sing now|Count-in/);
  await expect(widget.getByRole("alert")).toHaveCount(0);
  await expect(phase).toContainText("Done", { timeout: 15000 });
});

test("stopping between pitch matches never starts the next microphone request", async ({ page }) => {
  await page.goto("/settings/voice/setup?part=match");
  await page.getByTestId("match-start").click();
  await expect(page.getByTestId("match-status")).toContainText("Next note", { timeout: 12000 });
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("match-start")).toBeEnabled({ timeout: 3000 });
  await expect(page.locator("html")).toHaveAttribute("data-opens", "1");
  await expect(page.getByTestId("match-trials")).toHaveCount(0);
});

test("permission retry goes back to the requested speaker check", async ({ page }) => {
  await page.goto("/settings/voice/setup?part=bleed");
  await page.evaluate(() => {
    document.documentElement.dataset.deny = "yes";
  });
  await page.getByTestId("bleed-start").click();
  await expect(page.getByTestId("mic-denied")).toBeVisible();
  await page.evaluate(() => {
    delete document.documentElement.dataset.deny;
  });
  await page.getByTestId("result-retry").press("Enter");
  await expect(page.getByTestId("mic-live")).toBeVisible();
  await expect(page.getByTestId("result-continue")).toBeEnabled();
  await page.getByTestId("result-continue").press("Enter");
  await expect(page.getByTestId("bleed-start")).toBeVisible();
  await expect(page.getByTestId("noise-start")).toHaveCount(0);
});

test("returning to sung practice can retry a blocked or interrupted trial without submitting it", async ({
  page,
  request,
}) => {
  await patchProfile(request, stack.apiURL, { inputDeviceId: "selected-test-device" });
  const submissions: string[] = [];
  await page.route(/\/api\/drills\/sessions\/[^/]+\/trials$/, (route) => {
    submissions.push(route.request().method());
    return route.abort();
  });
  const familyId = "fam.pit.match";
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        budgetSec: 300,
        plannedSec: 30,
        label: "Today's review",
        moreAvailable: false,
        items: [
          {
            id: `${new Date().toISOString().slice(0, 10)}:w:0`,
            kind: "family-set",
            familyId,
            members: [],
            cardIds: [familyId],
            level: 1,
            trials: 4,
            estSec: 30,
            mic: true,
            rated: true,
          },
        ],
      },
    }),
  );
  await page.goto("/practice/review");
  const start = page.getByTestId("drill-start");
  await expect(start).toBeEnabled({ timeout: 15000 });
  await expect(page.locator("html")).not.toHaveAttribute("data-opens", /./);
  await page.evaluate(() => {
    document.documentElement.dataset.deny = "yes";
  });
  await start.press("Enter");
  await expect(page.getByText(/microphone access is blocked/i)).toBeVisible();
  await page.evaluate(() => {
    delete document.documentElement.dataset.deny;
  });
  const retry = page.getByTestId("result-retry");
  await retry.press("Enter", { timeout: 3000 });
  await expect(page.getByRole("button", { name: "Microphone is live. Close it" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-input", "selected-test-device", { timeout: 800 });
  await unplug(page);
  await expect(page.getByText(/microphone stopped/i)).toBeVisible({ timeout: 1200 });
  await expect(retry).toBeEnabled();
  await retry.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-opens", "3");
  await expect(page.getByText(/microphone stopped/i)).toHaveCount(0);
  expect(submissions).toEqual([]);
});

test("a missing calibrated mic asks before retrying with the default input", async ({ page, request }) => {
  await patchProfile(request, stack.apiURL, { inputDeviceId: "gone" });
  await page.goto("/settings/voice/setup?part=noise");
  await page.getByTestId("noise-start").click();
  await expect(page.getByTestId("mic-none")).toContainText(/default/i, { timeout: 3000 });
  await expect(page.getByTestId("mic-none")).toContainText("Microphone unavailable");
  await expect(page.getByTestId("mic-none")).toContainText("Reconnect your microphone or");
  await expect(page.locator("html")).toHaveAttribute("data-opens", "1");
  await page.getByTestId("result-retry").press("Enter");
  await expect(page.getByTestId("mic-live")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-input", "default");
  await expect(page.locator("html")).toHaveAttribute("data-opens", "2");
});

for (const id of ["working", "unlabelled"]) {
  test(`the replacement input (${id}) survives a move from speaker check to quiet check`, async ({
    page,
    request,
  }) => {
    await patchProfile(request, stack.apiURL, { inputDeviceId: "gone" });
    await page.goto("/settings/voice/setup?part=bleed");
    await page.getByTestId("bleed-start").click();
    await expect(page.getByTestId("mic-none")).toBeVisible();
    await page.evaluate((id) => {
      document.documentElement.dataset.liveDevice = id;
    }, id);
    await page.getByTestId("result-retry").press("Enter");
    const next = page.getByTestId("result-continue");
    await expect(next).toBeEnabled();
    await next.click();
    await page.evaluate(() => {
      document.documentElement.dataset.silent = "yes";
    });
    await page.getByTestId("bleed-start").click();
    await expect(page.getByTestId("bleed-result")).toBeVisible({ timeout: 8000 });
    await next.click();
    await page.getByTestId("setup-done").getByRole("link").click();
    await page.getByTestId("rerun-noise").click();
    const saved = page.waitForRequest("**/api/profile/calibration");
    await page.getByTestId("noise-start").click();
    await expect(page.getByTestId("noise-result")).toBeVisible({ timeout: 8000 });
    expect((await saved).postDataJSON().patch.inputDeviceId).toBe(id === "working" ? "working" : null);
    await expect(page.locator("html")).toHaveAttribute(
      "data-input",
      id === "working" ? "working" : "default",
    );
  });
}

test("a denied singing widget offers permission recovery and can open a fresh take", async ({ page }) => {
  await page.goto("/src/answers/dev/gallery.html?only=mic&state=idle&pin=1");
  const widget = page.locator('[data-live="mic"]');
  const sing = widget.getByRole("button", { name: "Sing", exact: true });
  await page.evaluate(() => {
    document.documentElement.dataset.deny = "yes";
  });
  await sing.click();
  await expect(widget.getByRole("alert")).toContainText(/allow microphone access/i);
  await page.evaluate(() => {
    delete document.documentElement.dataset.deny;
  });
  await widget.getByRole("button", { name: "Sing it after all" }).press("Enter");
  await sing.press("Enter");
  await expect(widget.getByTestId("sing-phase")).toHaveText(/Get ready|Sing now|Count-in/);
  await expect(widget.getByRole("alert")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-opens", "2");
});

test("an interrupted live hum returns to Try again instead of drafting partial input", async ({ page }) => {
  await page.goto("/settings/voice");
  await page.getByTestId("capture-button").first().click({ timeout: 15000 });
  const capture = page.getByTestId("capture-dialog");
  await capture.getByText("Hum", { exact: true }).first().click({ timeout: 2000 });
  await page.getByTestId("capture-hum-start").click({ timeout: 4000 });
  await page.getByTestId("hum-start").click({ timeout: 4000 });
  await expect(page.getByText("Count in…", { exact: true })).toBeVisible();
  await unplug(page);
  await expect(page.getByText(/microphone stopped/i)).toBeVisible({ timeout: 1200 });
  await expect(page.getByTestId("hum-start")).toHaveText("Try again");
  await expect(page.getByTestId("hum-draft")).toHaveCount(0);
  await page.getByTestId("hum-start").press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-opens", "2");
});

test("denied first note tells the learner how to allow microphone access and recover", async ({ page }) => {
  await page.goto("/settings/voice/setup?part=first-sing");
  await page.evaluate(() => {
    document.documentElement.dataset.deny = "yes";
  });
  const start = page.getByTestId("first-sing-start");
  await start.click();
  await expect(page.getByTestId("step-status")).toContainText(/microphone access is off.*allow it/i, {
    timeout: 6500,
  });
  await expect(page.getByTestId("step-status")).not.toContainText("@oak/audio");
  await page.evaluate(() => {
    delete document.documentElement.dataset.deny;
  });
  await start.press("Enter");
  await expect(page.getByTestId("take-stop")).toBeVisible();
  await expect(page.getByTestId("first-sing-takes")).toHaveCount(0);
});

test("the microphone close button leaves a range check ready for a fresh attempt", async ({ page }) => {
  await page.goto("/settings/voice/setup?part=range");
  await page.getByTestId("range-start").click();
  await page.getByRole("button", { name: "Microphone is live. Close it" }).click({ timeout: 8000 });
  await expect(page.getByTestId("step-status")).toContainText(/microphone stopped/i, { timeout: 1600 });
  await expect(page.getByTestId("range-start")).toBeEnabled();
  await expect(page.getByTestId("range-result")).toHaveCount(0);
  await expect(page.getByTestId("range-unclear")).toHaveCount(0);
});

for (const part of ["noise", "bleed", "match"]) {
  test(`a completed ${part} check waits for its save and retries the same measurement`, async ({
    page,
    request,
  }) => {
    await patchProfile(request, stack.apiURL, { noiseFloorDb: null });
    const writes: unknown[] = [];
    let release: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/profile/calibration", async (route) => {
      writes.push(route.request().postDataJSON());
      if (writes.length === 1) {
        await pending;
        return route.fulfill({ status: 503, json: { message: "Unavailable" } });
      }
      return route.continue();
    });
    await page.goto(`/settings/voice/setup?part=${part}`);
    await page.evaluate(() => {
      document.documentElement.dataset.silent = "yes";
    });
    const next = page.getByTestId("result-continue");
    await page.getByTestId(`${part}-start`).click();
    try {
      await expect.poll(() => writes.length, { timeout: 30000 }).toBe(1);
      await expect(next).toHaveCount(0, { timeout: 500 });
    } finally {
      release?.();
    }
    await expect(page.getByTestId("step-status")).toContainText(/save.*without.*microphone/i, {
      timeout: 1800,
    });
    await expect(next).toBeDisabled();
    const attempts = await page.locator("html").getAttribute("data-opens");
    await page.getByTestId("result-retry").press("Enter");
    await expect(next).toBeEnabled();
    expect(writes).toHaveLength(2);
    expect(writes[1]).toEqual(writes[0]);
    expect(await page.locator("html").getAttribute("data-opens")).toBe(attempts);
  });
}

for (const part of ["range", "match", "first-sing", "capture", "mic", "noise", "bleed"]) {
  test(`Quiet mode in a second tab closes an active ${part} take`, async ({ page }) => {
    const settings = await page.context().newPage();
    await noHmr(settings);
    await settings.goto("/settings/voice");
    const control = settings.getByTestId("quiet-control");
    await expect(control).toHaveAttribute("data-quiet", "0");
    if (part === "capture") {
      await page.goto("/settings/audio");
      await page.getByTestId("capture-button").first().click();
      await page.getByTestId("capture-hum-start").click();
      await page.getByTestId("hum-start").click();
    } else {
      await page.goto(`/settings/voice/setup?part=${part}`);
      await page.getByTestId(part === "mic" ? "mic-allow" : `${part}-start`).click();
    }
    await expect(page.getByRole("button", { name: /Microphone is live/ })).toBeVisible({ timeout: 10000 });
    const toggle = control.getByRole("switch");
    await toggle.click();
    await expect(control).toHaveAttribute("data-quiet", "1");
    await expect(page.locator("html")).toHaveAttribute("data-closed", "1", { timeout: 1800 });
    await expect(page.getByText(/Quiet mode is on/).first()).toBeVisible({ timeout: 2000 });
    await expect(page.getByRole("button", { name: /Microphone is live/ })).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-opens", "1");
    await toggle.click();
    await expect(control).toHaveAttribute("data-quiet", "0");
    const start = page.getByTestId(
      part === "capture" ? "hum-start" : part === "mic" ? "mic-allow" : `${part}-start`,
    );
    await expect(start).toBeEnabled();
    await expect(page.locator("html")).toHaveAttribute("data-opens", "1");
    await settings.close();
  });
}

test("capture waits for the Quiet mode check before offering the microphone", async ({ page, request }) => {
  const response = await request.put(`${stack.apiURL}/api/voice/quiet`, {
    headers: { "x-oak": "1", origin: stack.apiURL },
    data: { quiet: true, scope: "today" },
  });
  expect(response.ok()).toBe(true);
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/voice", async (route) => {
    await wait;
    await route.continue();
  });
  try {
    await page.goto("/settings/audio");
    await page.getByTestId("capture-button").first().click();
    const hum = page.getByTestId("capture-hum-start");
    await expect(hum).toBeVisible();
    await expect(hum).toBeDisabled({ timeout: 900 });
    await page.getByTestId("capture-dialog").getByRole("radio", { name: "Tap" }).click();
    await expect(page.getByTestId("capture-tap-start")).toBeVisible();
  } finally {
    release();
  }
  await page.getByTestId("capture-dialog").getByRole("radio", { name: "Hum" }).click();
  await expect(page.getByText(/Quiet mode is on/)).toBeVisible();
  await expect(page.getByTestId("capture-hum-start")).toBeDisabled();
  await expect(page.locator("html")).not.toHaveAttribute("data-opens", /./);
});

test("calibrating a new microphone refreshes Quiet mode before returning to Settings", async ({
  page,
  request,
}) => {
  await patchProfile(request, stack.apiURL, { inputKind: "none", quiet: true });
  await page.goto("/settings/voice");
  await page.getByTestId("quiet-setup-mic").click();
  await page.getByTestId("mic-allow").click();
  const next = page.getByTestId("result-continue");
  await next.click();
  await page.evaluate(() => {
    document.documentElement.dataset.silent = "yes";
  });
  await page.getByTestId("noise-start").click();
  await expect(page.getByTestId("noise-result")).toBeVisible({ timeout: 8000 });
  await next.click();
  await page.getByTestId("bleed-start").click();
  await expect(page.getByTestId("bleed-result")).toBeVisible({ timeout: 8000 });
  await next.click();
  await page.getByTestId("setup-done").getByRole("link").click();
  await expect(page.getByTestId("quiet-control")).toHaveAttribute("data-quiet", "0", { timeout: 1000 });
});
