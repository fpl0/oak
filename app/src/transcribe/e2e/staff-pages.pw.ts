import { expect, test } from "@playwright/test";
import { FOLK_ID, folkProject, standIn } from "./song-fixtures.ts";
import { seed } from "./support.ts";

test("a checked phrase displays only its own pickup and the following notes in their original bars", async ({
  page,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await seed(page, "own-audio project");
  const project = {
    ...folkProject(),
    study: {
      style: "Folk",
      listenFor: "Follow the pickup.",
      passed: ["p1"],
      shown: ["p2"],
      phrases: [
        [1, 4],
        [5, 8],
      ],
    },
  };
  await standIn(page, project);
  await page.goto(`/transcribe/${FOLK_ID}`);
  const study = page.getByTestId("study-comparison");
  const staff = study.getByTestId("reference-staff");
  await expect(study).toContainText("pickup into bar 5");
  // Bar 4's first note is in phrase 1. Its last note is in phrase 2.
  await expect(staff.locator(".abcjs-bar-number")).toHaveText(["4"]);
  await expect(staff.locator(".abcjs-note")).toHaveCount(14);
  await study.screenshot({ path: info.outputPath("checked-phrase.png") });
  await study.getByRole("combobox").selectOption("p1");
  await expect(study).toContainText("pickup into bar 1");
  await expect(staff.locator(".abcjs-note")).toHaveCount(13);
  await expect(staff.locator(".abcjs-bar-number")).toHaveCount(0);
});
