import { expect, test } from "@playwright/test";
import { silverKeys } from "../../../../e2e/support/writing.ts";

for (const width of [820, 1366])
  test(`keep a guided ear draft while discussing a jump at ${width}px`, async ({ page }) => {
    test.setTimeout(100000);
    await page.routeWebSocket(/.*/, () => {});
    await page.setViewportSize({ width, height: 800 });
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().includes("/api/tutor/")) sent.push(r.postData() ?? "");
    });
    await page.goto("/practice");
    const rail = page.getByTestId("tutor-toggle");
    const wasOpen = await rail.getAttribute("aria-pressed");
    await page.getByRole("button", { name: "Open listening room" }).click();
    const room = page.getByRole("dialog", { name: "Listening room" });
    const button = (name: string) => room.getByRole("button", { name, exact: true });
    await room.getByRole("radio", { name: "Write by ear" }).click();
    await room.getByLabel("Choose a challenge").selectOption({ label: "Unit 2 · Three silver keys" });
    await button("New take from blank").click();
    await expect(button("Draft a tutor question")).toHaveCount(0);
    const editor = room.locator(".cm-content");
    await expect(editor).toHaveText("", { timeout: 30000 });
    await button("Hear the part").click();
    await expect(button("Hear the part")).toBeVisible({ timeout: 20000 });
    await editor.focus();
    const take = Number((await room.textContent())?.match(/Take (\d+) ·/)?.[1]);
    const line = silverKeys[take - 1];
    if (!line) throw Error();
    const code =
      width === 820
        ? 'note("a3 b3 a3 b3").s("piano")'
        : `note("${line.replace(/f#4(?!.*f#4)/, "g4")}").s("vibes")`;
    await page.keyboard.insertText(code);
    await button("Play mine").click();
    await expect(button("Check my part")).toBeEnabled({ timeout: 20000 });
    await button("Check my part").click();
    const compare = button(width === 820 ? "Compare first notes" : "Compare this jump");
    await compare.click();
    await expect(room).toContainText("On piano · Target");
    await expect(room).toContainText("On piano · My part");
    await expect(compare).toBeVisible();
    const ask = button("Draft a tutor question");
    await ask.click();
    const chat = page.getByRole("dialog", { name: "Tutor · Ear practice" });
    const box = chat.getByTestId("composer");
    await expect(box).toBeFocused();
    await expect(box).toHaveValue(width === 820 ? /first note.*reference pitch/ : /unsure about a jump/);
    await expect(page.getByTestId("tutor-chat")).toHaveCount(1);
    const draft = `${await box.inputValue()} What should I play first?`;
    await box.fill(draft);
    expect(sent).toEqual([]);
    await chat.getByRole("button", { name: "Back to my music" }).click();
    await expect(chat).not.toBeVisible();
    await expect(editor).toHaveText(code);
    await expect(ask).toBeFocused();
    await ask.click();
    await expect(box).toHaveValue(draft);
    await box.press("Enter");
    await expect(chat.getByTestId("tutor-live")).toContainText("degree 1 is home", { timeout: 20000 });
    expect(sent).toHaveLength(1);
    const post = JSON.parse(sent[0] ?? "");
    expect(post.thread).toEqual({ subjectKind: "general", subjectId: "general" });
    expect(sent[0]).toContain("What should I play first?");
    expect(sent[0]).not.toMatch(/vibes|Three silver keys|a3 b3|f#4|note\(|U02/);
    await chat.getByRole("button", { name: "Back to my music" }).click();
    await expect(ask).toBeFocused();
    await expect(editor).toHaveText(code);
    await expect(room).toContainText("This take is guided");
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`note("${line}").s("vibes")`);
    await expect(compare).toHaveCount(0);
    await button("Play mine").click();
    await expect(button("Check my part")).toBeEnabled({ timeout: 20000 });
    const saving = page.waitForRequest(
      (r) => r.method() === "POST" && r.url().endsWith("/api/listening/recall"),
    );
    await button("Check my part").click();
    expect((await saving).postDataJSON()).toMatchObject({
      result: "guided",
      supports: ["correction", "jump"],
    });
    await expect(room).toContainText("First match · Correction · Pitch comparison");
    await expect(room).toContainText("How you matched the recording");
    await expect(room).not.toContainText("couldn’t save your review date");
    if (width === 820) {
      // The A/B question belongs to this comparison, separate from the
      // earlier hint. Only the learner's explicit message should travel.
      const reply = async (value: string, reason: string) => {
        await editor.focus();
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.insertText(value);
        await button("Play both").click();
        const why = room.getByLabel("What did you keep, and why?");
        await why.fill(reason, { timeout: 25000 });
      };
      await reply('note("a3 b3 a3 ~").s("vibes")', "An early rest makes my first ending breathe.");
      await button("Keep A and try B").click();
      const last = 'note("e4 ~ d4 d4").s("vibes")';
      await reply(last, "My second ending repeats for the dancers.");
      await ask.click();
      await expect(box).toHaveValue(/^I have two replies.*listen to A and B/);
      expect(sent).toHaveLength(1);
      const mine = `${await box.inputValue()} I want a dancing feel.`;
      await box.fill(mine);
      await chat.getByRole("button", { name: "Back to my music" }).click();
      await expect(editor).toHaveText(last);
      await expect(room).toContainText("An early rest makes");
      await expect(room).toContainText("My second ending");
      await ask.click();
      await expect(box).toHaveValue(mine);
      await box.press("Enter");
      await expect.poll(() => sent.length).toBe(2);
      const comparePost = JSON.parse(sent[1] ?? "");
      expect(comparePost.thread).toEqual({ subjectKind: "general", subjectId: "general" });
      expect(sent[1]).toContain("I want a dancing feel.");
      expect(sent[1]).not.toMatch(/e4 ~|a3 b3|breathe|dancers|vibes|Three silver keys|f#4|note\(|U02/);
      await chat.getByRole("button", { name: "Back to my music" }).click();
      await expect(editor).toHaveText(last);
      await expect(room.getByLabel("What did you keep, and why?")).toHaveValue(
        "My second ending repeats for the dancers.",
      );
    }
    await room.getByRole("button", { name: "Close", exact: true }).click();
    await expect(rail).toHaveAttribute("aria-pressed", wasOpen ?? "false");
  });
