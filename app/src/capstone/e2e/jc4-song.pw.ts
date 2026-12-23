import type { SketchDetail, SketchListing } from "@oak/api";
import { expect, test } from "@playwright/test";
import body from "../../../../content/repertoire/body-and-soul/song.ts";
import { api, setCode, watchErrors } from "./w5-support.ts";
import { finishSession } from "./w7-support.ts";

test("JC4 keeps Body and Soul through reload, analysis and the locked-melody session", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await api(page, "POST", "/dev/seed", { point: "JC4 open" });
  const errors = watchErrors(page);
  await page.goto("/capstone/JC4");
  await expect(page.getByRole("radio", { name: "Georgia on My Mind" })).toBeChecked({ timeout: 60_000 });
  await page.getByRole("radio", { name: "Body and Soul" }).click();
  await page.getByRole("button", { name: "Start session 1 of 3", exact: true }).click();
  const analysis = page.getByTestId("jc4-analysis");
  await expect(analysis).toContainText("Body and Soul", { timeout: 60_000 });

  // Before the first check the draft is a tagged sketch and has no capstone link yet.
  const sketches = await api<{ items: SketchListing[] }>(page, "GET", "/sketches?origin=capstone");
  const starter = sketches.items.find((s) => s.originId === "JC4" && !s.archived);
  if (!starter) throw new Error("Missing JC4 draft");
  const draft = await api<SketchDetail>(page, "GET", `/sketches/${starter.id}`);
  expect(draft.tags).toContain("song.body-and-soul");
  expect(draft.tags).not.toContain("song.georgia-on-my-mind");
  expect(draft.versions[0]).toMatchObject({
    bpm: 68,
    key: { tonic: "Db", mode: "major" },
    meter: "4/4",
    code: expect.stringContaining(`mel: ${body.answerKey.layers.melody}`),
  });

  await page.reload();
  await expect(analysis).toContainText("Body and Soul");
  await expect(page.getByTestId("finish-session")).toBeDisabled();
  await page.getByTestId("check-track").click();
  await expect(page.getByRole("status").filter({ hasText: "Devices: 0 of 4" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByTestId("finish-session")).toBeDisabled();
  await analysis.getByTestId("analysis-check").click();
  await analysis.getByTestId("analysis-reveal").click();
  await expect(page.getByTestId("jc4-analysis-done")).toBeVisible();
  await finishSession(page, "JC4", 1, 3, false);
  const card = page.getByTestId("reharm-card");
  await expect(card).toContainText("Reharmonising Body and Soul", { timeout: 60_000 });
  await expect(card.getByTestId("melody-locked")).toBeVisible();
  await expect(card.getByTestId("melody-touched")).toHaveCount(0);
  await expect(card.getByTestId("device-tally")).toContainText("No device yet");
  await expect(page.getByTestId("device-count")).toHaveText("0 of 4 · 3 needed");

  // Edit only the chart. The first substitution replaces the second chord of bar 2,
  // then a backdoor leads into bar 9 and a secondary ii–V leads to F at bar 23.
  const source = draft.versions[0]?.code;
  if (!source) throw new Error("Missing JC4 starter");
  const changed = source
    .replace("[Ebm7 Ab7]", "[Ebm7 D7b13]")
    .replace("[Db6 Bbm7] Ebm7", "[Db6@2 Gbm7 B7] [Db6 Ebm7]")
    .replace(" C [F G7]", " [C@2 Gm7 C7] [F G7]");
  await setCode(page, "JC4", changed);
  await expect(card.getByTestId("device-tally")).toContainText("3 different devices of 3", {
    timeout: 45_000,
  });
  await expect(card.getByTestId("reharm-devices")).toContainText("the song has A♭7 in this bar");
  await expect(page.getByTestId("device-count")).toHaveText("3 of 4");
  await finishSession(page, "JC4", 2, 3);
  await expect(page.getByTestId("voice-leading-card")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("req-count")).toHaveText(/^(\d+) of \1 met$/);
  expect(errors).toEqual([]);
});
