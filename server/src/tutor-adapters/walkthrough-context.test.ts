import { expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { SAMPLE_WALKTHROUGH } from "../../../content/walkthroughs/_sample/def.ts";
import { SAMPLE_STEP_FILES, writeSampleWalkthrough } from "../../../content/walkthroughs/_sample/fixture.ts";
import { fixtureContent } from "../content/fixture.ts";
import { harness } from "../testing/harness.ts";
import { walkthroughFileReader } from "../tutor-wiring.ts";
import { LessonContextAdapter } from "./lessons.ts";

test("adapter reads the saved step from the configured local service; missing step becomes null", async () => {
  const def = {
    ...SAMPLE_WALKTHROUGH,
    helper: { file: "helper.strudel", repo: "fixture", commit: "fixture", names: ["acidenv"], stubs: [] },
  };
  const h = await harness({ content: { ...fixtureContent(), walkthroughs: [def] } });
  try {
    const dir = join(h.dir, "walkthroughs", def.id);
    await writeSampleWalkthrough(dir);
    const { services, repos, content } = h.server.deps;
    services.walkthroughs.start(def.id);
    services.walkthroughs.step(def.id, 2);
    const adapter = new LessonContextAdapter(
      content,
      repos,
      undefined,
      undefined,
      undefined,
      undefined,
      walkthroughFileReader(services.walkthroughs),
    );
    const ref = { subjectKind: "walkthrough" as const, subjectId: def.id };
    const facts = await adapter.subject(ref);
    const step = def.steps[1];
    const chapter = def.chapters[0];
    const code = SAMPLE_STEP_FILES["steps/02.strudel"];
    if (!step || !chapter || code === undefined) throw new Error("missing sample fixture");
    expect(facts.walkthrough).toEqual({
      title: def.title,
      creator: def.creator,
      step: 2,
      totalSteps: 3,
      stepTitle: step.title,
      chapterTitle: chapter.title,
      note: step.note,
      code,
      helperNames: ["acidenv"],
    });
    rmSync(join(dir, "steps/02.strudel"));
    expect((await adapter.subject(ref)).walkthrough?.code).toBeNull();
    expect(
      (await adapter.subject({ subjectKind: "sketch", subjectId: "missing" })).walkthrough,
    ).toBeUndefined();
  } finally {
    await h.close();
  }
});

test("album list, shelf and detail retain walkthrough linkage and ordinary tracks use null", async () => {
  const h = await harness({ content: { ...fixtureContent(), walkthroughs: [SAMPLE_WALKTHROUGH] } });
  try {
    const svc = h.server.deps.services;
    const { sketchId } = svc.walkthroughs.start(SAMPLE_WALKTHROUGH.id);
    svc.walkthroughs.finish(SAMPLE_WALKTHROUGH.id);
    const { trackId } = svc.walkthroughs.release(SAMPLE_WALKTHROUGH.id);
    const detail = svc.library.track(trackId);
    expect(detail.walkthroughId).toBe(SAMPLE_WALKTHROUGH.id);
    const response = await h.json<{ tracks: { id: string; walkthroughId: string | null }[] }>(
      "GET",
      "/api/album",
    );
    expect(response.status).toBe(200);
    expect(response.body.tracks.find((t) => t.id === trackId)?.walkthroughId).toBe(SAMPLE_WALKTHROUGH.id);
    expect(
      [...svc.library.album().tracks, ...(svc.library.album().shelf ?? [])].find((t) => t.id === trackId)
        ?.walkthroughId,
    ).toBe(SAMPLE_WALKTHROUGH.id);
    svc.library.patchTrack(trackId, { shelved: true });
    expect(svc.library.album().shelf?.find((t) => t.id === trackId)?.walkthroughId).toBe(
      SAMPLE_WALKTHROUGH.id,
    );
    const ordinary = svc.library.createTrack({
      capstoneId: null,
      side: "Bside",
      title: "Ordinary",
      flavour: null,
      sketchId,
      sketchVersion: 1,
      linerNotesMd: "",
      theoryTags: [],
      attribution: null,
    });
    expect(ordinary.walkthroughId).toBeNull();
  } finally {
    await h.close();
  }
});
