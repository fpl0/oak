import type { TranscriptionDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api, seed } from "./support.ts";

for (const reply of ["delayed", "lost", "delayed after a lost reply"] as const) {
  test(`an edit after Save survives reload when the recording save reply is ${reply}`, async ({ page }) => {
    await page.routeWebSocket(/.*/, () => {});
    await seed(page, "own-audio project");
    const list = await api<{ items: { id: string; sourceKind: string }[] }>(page, "GET", "/transcriptions");
    const own = list.body.items.find((t) => t.sourceKind === "own-audio");
    if (!own) throw new Error("Missing recording");
    const path = `/transcriptions/${own.id}`;
    const read = async () => (await api<TranscriptionDetail>(page, "GET", path)).body;
    await page.goto(`/transcribe/${own.id}`);
    const editor = page.locator(".cm-content").first();
    const write = async (code: string) => {
      await editor.click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.insertText(code);
      await expect(editor).toHaveText(code);
    };
    const saved = 'mel: note("a3 b3 a3").s("piano")';
    const next = 'mel: note("c4 g4 a4 f4").s("piano")';
    if (reply === "delayed after a lost reply") {
      const first = 'mel: note("g3 a3 b3").s("piano")';
      await write(first);
      await page.route(
        `**/api${path}/versions`,
        async (route) => {
          await route.fetch();
          await route.abort();
        },
        { times: 1 },
      );
      await page.getByTestId("save-version").click();
      await expect(page.getByText("Couldn't save the version", { exact: true })).toBeVisible();
      expect((await read()).versions.at(-1)?.code).toBe(first);
    }
    const version = (await read()).currentVersion;
    await write(saved);
    let resume!: () => void;
    const hold = new Promise<void>((resolve) => {
      resume = resolve;
    });
    await page.route(
      `**/api${path}/versions`,
      async (route) => {
        const response = await route.fetch();
        if (reply === "lost") return route.abort();
        await hold;
        // The reload can already have cancelled this request.
        await route.fulfill({ response }).catch(() => {});
      },
      { times: 1 },
    );
    try {
      await page.getByTestId("save-version").click();
      await expect.poll(async () => (await read()).currentVersion).toBe(version + 1);
      if (reply === "lost")
        await expect(page.getByText("Couldn't save the version", { exact: true })).toBeVisible();
      await write(next);
      await expect(page.getByTestId("recording-draft")).toContainText("Draft kept");
      await page.reload();
    } finally {
      resume();
    }

    await expect(editor).toHaveText(next);
    await expect(page.getByTestId("recording-draft")).toContainText("Draft restored");
    await expect(page.getByTestId("version-state")).toHaveText("Unsaved code");
    expect((await read()).versions.at(-1)?.code).toBe(saved);
    await page.getByTestId("save-version").click();
    await expect(page.getByTestId("version-state")).toHaveText(`Saved v${version + 2}`);
    await page.reload();
    await expect(editor).toHaveText(next);
    await expect(page.getByTestId("recording-draft")).toHaveCount(0);
  });
}
