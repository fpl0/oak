import type { AlbumTrack, CourseProgress, Goal, Sketch, SketchSaved, SkillMap } from "@oak/api";
import { expect, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";
import { api, expectNoOverflow } from "./support.ts";

test("Audition, create and finish a project from its editable Studio score", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/");
  await page.getByTestId("today-card").waitFor();
  await page.keyboard.press("g");
  await page.keyboard.press("g");
  await expect(page.getByRole("heading", { name: "Your goals" })).toBeVisible();
  for (const id of ["canopy", "nightfall", "tideline"]) {
    const button = page.getByTestId(`preview-${id}`);
    await button.click();
    await expect(button).toHaveAttribute("data-state", "playing", { timeout: 20000 });
    await expect(page.locator('[data-state=playing][data-testid^="preview-"]')).toHaveCount(1);
  }
  await page.getByRole("button", { name: "Use Tideline as a goal" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Goal name").fill("Resolve the last three notes");
  await dialog.getByRole("button", { name: "Create goal" }).click();
  const goal = page.getByTestId("goal").filter({ hasText: "Resolve the last three notes" });
  await expect(goal).toBeVisible();
  await expect(goal).toBeFocused();
  await goal.getByRole("button", { name: "Play Tideline original" }).click();
  await goal.getByRole("button", { name: "Stop Tideline original" }).click();
  await expectNoOverflow(page);
  await goal.getByRole("checkbox").first().check();
  await expect(goal.getByText("1 of 4 steps")).toBeVisible();
  await page.reload();
  await expect(goal.getByRole("checkbox").first()).toBeChecked();
  await goal.getByRole("button", { name: "Create Tideline sketch" }).click();
  await expect(page.getByTestId("sketch-title")).toHaveText(/^Tideline/, { timeout: 25000 });
  await expect(page.locator(".cm-content").first()).toContainText("G4:major");
  await expect(page.getByRole("combobox", { name: "Length" })).toHaveValue("8");
  await expect(page.getByTestId("bar-counter")).toContainText(/\/\s*8$/);
  await page.goto("/");
  await expect(page.getByTestId("goal-glance")).toContainText("Find the last");
  await page
    .getByTestId("goal-glance")
    .getByRole("link", { name: "Pinned goal", exact: false })
    .first()
    .click();
  await expect(goal.getByRole("link", { name: "Open sketch" })).toBeVisible();
  for (const i of [1, 2, 3]) {
    await goal.getByRole("checkbox").nth(i).check();
    await expect(goal.getByText(`${i + 1} of 4 steps`)).toBeVisible();
  }
  await expect(goal).toHaveAttribute("data-complete", "true");
  await goal.getByRole("button", { name: "Edit goal" }).click();
  page.once("dialog", (d) => d.accept());
  await dialog.getByRole("button", { name: "Delete goal" }).click();
  await expect(goal).toHaveCount(0);
});

test("Listening room keeps the answer hidden when playback is cut short, then reveals the two parts", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  await page.getByRole("button", { name: "Open listening room" }).click();
  const room = page.getByRole("dialog", { name: "Listening room" });
  const answer = room.getByRole("button", { name: "Take A", exact: true });
  const play = (letter: string) => room.getByRole("button", { name: `Play take ${letter}` });
  await play("A").click();
  await room.getByRole("button", { name: "Stop take A" }).click();
  await expect(answer).toBeDisabled();
  for (const letter of ["A", "B"]) {
    await play(letter).click();
    await expect(play(letter)).toBeVisible({ timeout: 20000 });
  }
  await expect(answer).toBeEnabled();
  await answer.click();
  await expect(room.locator("code")).toHaveCount(2);
  await room.getByRole("button", { name: "Next challenge" }).click();
  await expect(answer).toBeDisabled();
  await room.getByRole("combobox").selectOption({ label: "Unit 13 · Lean on the offbeat" });
  await room.getByRole("button", { name: "Show the code" }).click();
  await expect(room).toContainText("swingBy");
  await room.getByLabel("Add a three-step goal for this sketch").check();
  await room.getByRole("button", { name: "Try it in Studio" }).click();
  await expect(page.getByTestId("sketch-title")).toHaveText(/^Lean on the offbeat/, { timeout: 25000 });
  await expect(page.locator(".cm-content").first()).toContainText(".swingBy");
  await expect(page.getByRole("combobox", { name: "Length" })).toHaveValue("2");
  await expect(page.getByTestId("bar-counter")).toContainText(/\/\s*2$/);
  const prompt = page.getByTestId("sketch-goal");
  await prompt.getByRole("button", { name: "Finish step" }).click();
  await expect(prompt).toContainText("1 of 3 steps");
});

test("by-ear reconstruction requires listening to both versions and guides a retry without giving it away", async ({
  page,
  request,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  await page.getByRole("button", { name: "Rebuild by ear" }).click();
  const room = page.getByRole("dialog", { name: "Listening room" });
  const check = room.getByRole("button", { name: "Check my version" });
  const tick = (n: number, sound: string) =>
    room.getByRole("group", { name: `And of ${n}` }).getByRole("button", { name: sound, exact: true });
  await room.getByRole("button", { name: "Play reference" }).click();
  for (const n of [1, 2, 3]) await tick(n, "hh").click();
  await expect(check).toBeDisabled();
  await room.getByRole("button", { name: "Stop reference" }).click();
  await room.getByRole("button", { name: "Play reference" }).click();
  await expect(room.getByText("Play your version to the end, then check it.")).toBeVisible({
    timeout: 20000,
  });
  const play = room.getByRole("button", { name: "Play my version" });
  await play.click();
  await expect(check).toBeEnabled({ timeout: 20000 });
  await check.click();
  await expect(room.getByText("Listen again · And of 2")).toBeVisible();
  await tick(2, "~").click();
  await expect(check).toBeDisabled();
  await play.click();
  await expect(check).toBeEnabled({ timeout: 20000 });
  await check.click();
  await expect(room.getByText("You matched the phrase.")).toBeVisible();
  await expect(room.getByText(/Try it from memory on/)).toBeVisible();
  const history = await api(request, "GET", "/api/listening/recall");
  expect(history).toMatchObject({
    items: expect.arrayContaining([expect.objectContaining({ unit: "U01", level: 0, result: "guided" })]),
  });
  await page.keyboard.press("Escape");
  await expect(page.getByText("Your next listening review")).toBeVisible();
  // A second exercise can be due on the same day. Choose the one just matched.
  const more = page.getByTestId("more-listening");
  if (await more.isVisible()) await more.locator("summary").click();
  const exercise = more.getByRole("button", { name: "Practise early · The missing tick" });
  if (await exercise.isVisible()) await exercise.click();
  else await page.getByRole("button", { name: "Practise early", exact: true }).click();
  await room.getByRole("button", { name: "Play backing only" }).click();
  await tick(1, "hh").click();
  await tick(2, "~").click();
  await tick(3, "hh").click();
  await expect(room.getByText("Play your version to the end, then check it.")).toBeVisible({
    timeout: 20000,
  });
  await play.click();
  await expect(check).toBeEnabled({ timeout: 20000 });
  await check.click();
  await expect(room.getByText("You matched the phrase.")).toBeVisible();
  expect(await api(request, "GET", "/api/listening/recall")).toEqual(history);
});

test("an automatic target counts a new lesson once, and restart keeps the music", async ({
  page,
  request,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/goals");
  await page.getByRole("button", { name: "Finish 3 new lessons" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Target number of lessons").fill("2");
  await expect(dialog.getByLabel("Goal name")).toHaveValue("Finish 2 new lessons");
  await dialog.getByRole("button", { name: "Create goal" }).click();
  const goal = page.getByTestId("goal").filter({ hasText: "Finish 2 new lessons" });
  await expect(goal).toContainText("0 of 2 lessons");
  const lesson = { ids: ["U02.L02"] };
  await api(request, "POST", "/__e2e/complete-lessons", lesson);
  await api(request, "POST", "/__e2e/complete-lessons", lesson);
  await page.reload();
  await expect(goal).toContainText("1 of 2 lessons");
  const before = await api(request, "GET", "/api/sketches");
  await page.goto("/settings/data");
  await page.getByRole("button", { name: "Restart course…" }).click();
  await dialog.getByRole("textbox").fill("RESET OAK");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Restart course…" }).click();
  const restart = dialog.getByRole("button", { name: "Restart course" });
  await expect(restart).toBeDisabled();
  await dialog.getByRole("textbox").fill("RESET OAK");
  page.once("dialog", (d) => d.accept());
  await restart.click();
  await expect(page.getByTestId("today-card")).toHaveAttribute("data-state", "first-run");
  expect(await api(request, "GET", "/api/goals")).toEqual({ items: [] });
  expect(await api(request, "GET", "/api/sketches")).toEqual(before);
});

test("a custom project can start and reopen a new sketch with its own checklist", async ({
  page,
  request,
}, testInfo) => {
  await page.routeWebSocket(/.*/, () => {});
  const sketches = async () => (await api<{ items: Sketch[] }>(request, "GET", "/api/sketches")).items;
  const goals = async () => (await api<{ items: Goal[] }>(request, "GET", "/api/goals")).items;
  const before = await sketches();
  const prior = await goals();
  const title = "Write a chorus in two big beats";
  await page.goto("/goals");
  const create = page.getByRole("button", { name: "New goal" });
  const form = page.getByRole("dialog");
  const source = form.getByLabel("Studio sketch");
  const name = form.getByLabel("Goal name");
  const sketch = form.getByLabel("Sketch title");
  await create.click();
  await name.fill(title);
  await source.selectOption({ label: "Create a new blank sketch" });
  await expect(sketch).toHaveValue(title);
  await form.getByRole("button", { name: "Cancel" }).click();
  expect(await sketches()).toEqual(before);
  expect(await goals()).toEqual(prior);

  await create.click();
  await source.selectOption({ label: "Create a new blank sketch" });
  await name.fill("Try a chorus");
  await expect(sketch).toHaveValue("Try a chorus");
  await sketch.fill("Low water");
  await name.fill(title);
  await expect(sketch).toHaveValue("Low water");
  await form.getByLabel("Tempo").fill("72");
  await form.getByLabel("Meter").selectOption("6/8");
  await expect(form).toContainText("72 dotted quarters/min");
  await form.getByLabel("Step 1", { exact: true }).fill("Place the kick on the first beat");
  await form.getByRole("button", { name: "Add step" }).click();
  await form.getByLabel("Step 2", { exact: true }).fill("Practise counting that rhythm");
  await form.getByLabel("Open step 2 in").selectOption("practice");
  await expectNoOverflow(page);
  await form.screenshot({ path: testInfo.outputPath("new-project.png") });
  await form.getByRole("button", { name: "Create goal and sketch" }).click();
  const goal = page.getByTestId("goal").filter({ hasText: title });
  await expect(goal).toBeFocused();
  const saved = (await goals()).find((g) => g.title === title);
  if (!saved?.sketchId) throw new Error("Missing linked sketch");
  expect(saved.progress).toBe(0);
  expect(saved.total).toBe(2);
  const added = await sketches();
  expect(added).toHaveLength(before.length + 1);
  expect(added.find((s) => s.id === saved.sketchId)).toMatchObject({
    title: "Low water",
    originKind: "free",
  });
  await page.reload();
  const open = goal.getByRole("link", { name: "Open sketch" });
  await expect(open).toHaveAttribute("href", `/studio/${saved.sketchId}`);
  await open.click();
  await expect(page.getByTestId("sketch-title")).toHaveText("Low water", { timeout: 30000 });
  await expect(page.locator(".cm-content").first()).toContainText("setcpm(72/2)");
  const steps = page.getByTestId("sketch-goal");
  await expect(steps).toContainText("Place the kick");
  await steps.getByRole("button", { name: "Finish step" }).click();
  await expect(steps).toContainText("Practise counting");
  await steps.getByRole("link", { name: /1 of 2/ }).click();
  await expect(goal.getByRole("link", { name: "Open Practice" })).toBeVisible();
  await expect(open).toBeVisible();

  // Switching away from a new blank in Edit keeps the old link and completed step.
  await goal.getByRole("button", { name: "Edit goal" }).click();
  await expect(source).toHaveValue(saved.sketchId);
  await source.selectOption({ label: "Create a new blank sketch" });
  await source.selectOption(saved.sketchId);
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form).toBeHidden();
  await page.reload();
  await expect(goal.getByText("1 of 2 steps")).toBeVisible();
  await expect(open).toHaveAttribute("href", `/studio/${saved.sketchId}`);
  expect(await sketches()).toEqual(added);
});

test("an Album step follows the linked B-side, then hands off to Practice and Today", async ({
  page,
  request,
}, testInfo) => {
  await page.routeWebSocket(/.*/, () => {});
  const make = async (title: string) => {
    const { sketch } = await api<SketchSaved>(request, "POST", "/api/sketches", {
      title,
      originKind: "free",
      originId: null,
      sessionId: null,
      bpm: 84,
      meter: "4/4",
      code: 'setcpm(84/4)\\nmel: note("C4 E4 G4 ~").s("piano")',
      key: null,
      analysis: null,
      note: null,
      tutorAssisted: false,
      band: null,
      flags: { lockedTools: [], previewTools: [] },
      ranOk: false,
    });
    return sketch.id;
  };
  const publish = (sketchId: string, title: string) =>
    api<AlbumTrack>(request, "POST", "/api/album/tracks", {
      title,
      sketchId,
      sketchVersion: 1,
      capstoneId: null,
      side: "Bside",
      flavour: null,
      linerNotesMd: "",
      theoryTags: [],
      attribution: null,
    });
  const mine = await make("Hush");
  const track = await publish(mine, "Hush at dusk");
  const other = await publish(await make("Night"), "Dark sky");
  const base = { kind: "project", target: null, targetDate: null, note: "" };
  const pin = await api<Goal>(request, "POST", "/api/goals", {
    ...base,
    title: "Keep my own pin",
    pinned: true,
    steps: [{ text: "Look at the plan", destination: "today", done: false }],
  });
  const goal = await api<Goal>(request, "POST", "/api/goals", {
    ...base,
    title: "Hear the ending",
    sketchId: mine,
    pinned: false,
    steps: [
      { text: "Listen through the rest", destination: "album", done: false },
      { text: "Clap it from memory", destination: "practice", done: false },
      { text: "Plan the next session", destination: "today", done: false },
    ],
  });
  const card = page.getByTestId("goal").filter({ hasText: goal.title });
  const strip = page.getByTestId("project-step");
  const finish = strip.getByRole("button", { name: "Finish step" });
  await page.goto(`/album/${other.id}`);
  await expect(page.getByRole("link", { name: "Open the sketch" })).toBeVisible({ timeout: 30000 });
  await expect(strip).toHaveCount(0);
  await page.goto("/album");
  const trackLink = strip.getByRole("link", { name: /Open track · Hush at dusk/ });
  await expect(trackLink).toHaveAttribute("href", `/album/${track.id}`);
  await expect(strip).not.toContainText(other.title);
  await strip.getByRole("link", { name: "Open sketch" }).click();
  const linked = page.getByTestId("sketch-goal");
  await expect(linked).toContainText(goal.title, { timeout: 30000 });
  await linked.getByRole("link", { name: /Open track · Hush at dusk/ }).click();
  await expect(strip).toContainText("Listen through the rest");
  await expectNoOverflow(page);
  await strip.screenshot({ path: testInfo.outputPath("track-step.png") });
  await strip.getByRole("link", { name: /All goals/ }).click();
  await expect(card).toContainText("0 of 3 steps");
  await card.getByRole("link", { name: /Open track · Hush at dusk/ }).click();
  await finish.click();
  await expect(strip).toHaveCount(0);
  await page.getByRole("button", { name: "All goals" }).click();
  await card.getByRole("link", { name: "Open Practice" }).click();
  await expect(strip).toContainText("Clap it from memory");
  await page.reload();
  await finish.click();
  await page.getByRole("button", { name: "All goals" }).click();
  await card.getByRole("link", { name: "Open Today" }).click();
  const today = page.getByTestId("goal-glance");
  await expect(today).toContainText("Plan the next session");
  const activity = async () => {
    const [progress, skills, streak] = await Promise.all([
      api<CourseProgress>(request, "GET", "/api/lessons/progress"),
      api<SkillMap>(request, "GET", "/api/skills/map"),
      api(request, "GET", "/api/streak"),
    ]);
    // Unstarted lessons and skills get a new read-time stamp on each query.
    const lessons = progress.lessons.map((l) => (l.startedAt ? l : { ...l, updatedAt: null }));
    const nodes = skills.nodes.map((s) => (s.introducedAt ? s : { ...s, updatedAt: null }));
    return { progress: { ...progress, lessons }, skills: { ...skills, nodes }, streak };
  };
  const before = await activity();
  await today.getByRole("button", { name: "Finish step" }).click();
  await expect(today).toContainText("Goal reached");
  expect(await activity()).toEqual(before);
  const { items } = await api<{ items: Goal[] }>(request, "GET", "/api/goals");
  expect(items.find((g) => g.id === goal.id)).toMatchObject({ progress: 3, pinned: false });
  expect(items.find((g) => g.id === pin.id)).toEqual(pin);
  await page.goto(`/album/${track.id}`);
  await expect(page.getByRole("link", { name: "Open the sketch" })).toBeVisible();
  await expect(strip).toHaveCount(0);

  // The cut on the Shelf is still reachable and labelled separately.
  const archived = await request.patch(`${stack.apiURL}/api/sketches/${mine}`, {
    headers: { "x-oak": "1", origin: stack.apiURL },
    data: { archived: true },
  });
  expect(archived.ok()).toBe(true);
  await api(request, "POST", "/api/album/tracks", {
    title: "Rough take",
    sketchId: mine,
    sketchVersion: 1,
    capstoneId: null,
    side: "Bside",
    flavour: null,
    linerNotesMd: "",
    theoryTags: [],
    attribution: null,
    shelved: true,
  });
  await api(request, "POST", "/api/goals", {
    ...base,
    title: "Compare my cuts",
    sketchId: mine,
    pinned: false,
    steps: [{ text: "Compare the endings", destination: "album", done: false }],
  });
  await page.goto("/goals");
  const compare = page.getByTestId("goal").filter({ hasText: "Compare my cuts" });
  await expect(compare.getByRole("link", { name: "Open archived sketch" })).toBeVisible();
  await compare.getByRole("link", { name: "Open Album" }).click();
  await expect(trackLink).toBeVisible();
  await strip.getByRole("link", { name: /Open on the Shelf · Rough take/ }).click();
  await expect(strip).toContainText("Compare the endings");
  await expect(page.getByRole("link", { name: "Open archived sketch" })).toHaveAttribute(
    "href",
    `/studio/${mine}`,
  );
  await finish.click();
  await expect(page.getByText("Goal reached", { exact: true })).toBeVisible();
  await expect(strip).toHaveCount(0);
});

test("an unlinked project can finish its steps in Transcribe and the Studio sketchbook", async ({
  page,
  request,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 390, height: 844 });
  const title = "Borrow a rhythm for the chorus";
  await api(request, "POST", "/api/goals", {
    kind: "project",
    title,
    target: null,
    targetDate: null,
    note: "",
    pinned: false,
    steps: [
      { text: "Find the repeated rhythm in the first bar", destination: "transcribe", done: false },
      { text: "Choose an old sketch for a variation", destination: "studio", done: false },
    ],
  });
  await page.goto("/goals");
  const goal = page.getByTestId("goal").filter({ hasText: title });
  const strip = page.getByTestId("project-step");
  await goal.getByRole("link", { name: "Open Transcribe" }).click();
  await expect(strip).toContainText("Find the repeated rhythm", { timeout: 20000 });
  await expectNoOverflow(page);
  await strip.getByRole("button", { name: "Finish step" }).click();
  await page.getByRole("button", { name: "All goals" }).click();
  await goal.getByRole("link", { name: "Open Studio" }).click();
  await expect(strip).toContainText("Choose an old sketch", { timeout: 20000 });
  await expectNoOverflow(page);
  await strip.getByRole("button", { name: "Finish step" }).click();
  await expect(strip).toHaveCount(0);
  await page.goto("/goals");
  await expect(goal).toHaveAttribute("data-complete", "true");
});

test("two same-day listening reviews can be recalled independently in Practice", async ({
  page,
  request,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const path = "/api/listening/recall";
  for (const unit of ["U05.L02", "U16.L03"])
    await api(request, "POST", path, { unit, result: "independent" });
  await api(request, "POST", path, { unit: "U16.L03", take: 0, result: "guided" });
  const history = await api(request, "GET", path);
  await page.goto("/practice");
  const more = page.getByTestId("more-listening");
  await more.locator("summary").click();
  await more.getByRole("button", { name: "Practise early · A turn before home" }).click();
  const room = page.getByRole("dialog", { name: "Listening room" });
  await expect(room).toContainText("Remember the guitar in bar three");
  await expect(room.getByRole("button", { name: "Play backing only" })).toBeVisible();
  await page.keyboard.press("Escape");
  await more.getByRole("button", { name: "Practise early · Two strings at the turn" }).click();
  await expect(room).toContainText("Two strings at the turn");
  await expect(room.getByRole("button", { name: "Hear the part", exact: true })).toBeVisible();
  expect(await api(request, "GET", path)).toEqual(history);
});
