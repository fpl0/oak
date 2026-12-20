import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { TutorTurnRequestSchema } from "@oak/api";
import { METER_IDS, SCALE_MODES } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import { ContentIndex } from "../content/index.ts";
import { loadContent } from "../content/loader.ts";
import { createGraderHosts } from "../grader/host.ts";
import { CONTENT_DIR } from "../testing/course.ts";
import { type Harness, harness } from "../testing/harness.ts";
import type { TutorEvent } from "../tutor/events.ts";
import { prepareTurn } from "../tutor/prepare.ts";
import { parseTurnRequest } from "../tutor/request.ts";
import { w6FactLines } from "../tutor/review-facts.ts";
import { makePorts } from "../tutor/testing/fakes.ts";
import { createToolSession } from "../tutor/tools/execute.ts";
import type { EvalView } from "../tutor/tools/views.ts";
import { GraderAdapter } from "./grader.ts";
import { LessonContextAdapter } from "./lessons.ts";
import { reviewFactsPort } from "./review-facts.ts";

setDefaultTimeout(90000);
let h: Harness;
let hosts: ReturnType<typeof createGraderHosts>;
let index: ContentIndex;
beforeAll(async () => {
  const content = await loadContent({ contentDir: CONTENT_DIR });
  index = new ContentIndex(content);
  hosts = createGraderHosts({ toolbox: content.toolbox, spare: false });
  h = await harness({ dev: true, content });
});
afterAll(async () => {
  await hosts.dispose();
  await h.close();
});

const code = 'mel: note("d4 a4").s("sine")';
const key = { tonic: "D", mode: "dorian" } as const;
const chat = {
  thread: { subjectKind: "sketch", subjectId: "sk1" },
  kind: "chat",
  userText: "Where does the melody land?",
  learnerCode: code,
} as const;

test("the API and standalone tutor agree on every Studio meter and mode", async () => {
  const lessons = new LessonContextAdapter(index, h.server.deps.repos);
  for (const meter of METER_IDS) {
    expect(lessons.pulse(meter)).toEqual({
      unit: METERS[meter].tempoUnit,
      unitsPerBar: METERS[meter].unitsPerBar,
    });
    for (const mode of SCALE_MODES) {
      const turn = { ...chat, studioMusic: { meter, key: { tonic: "Gb", mode }, bpm: 87.5 } };
      expect(TutorTurnRequestSchema.parse(turn)).toEqual(turn);
      expect(parseTurnRequest(turn)).toEqual({ ok: true, request: turn });
    }
  }
  for (const bad of [
    { meter: "4/2" },
    { key: "C major" },
    { key: { ...key, tonic: "X" } },
    { key: { ...key, mode: "constructor" } },
    { bpm: 0 },
    { slug: "private" },
    { passed: true },
  ]) {
    const turn = { ...chat, studioMusic: { meter: "6/8", key, bpm: 84, ...bad } };
    expect(TutorTurnRequestSchema.safeParse(turn).success).toBeFalse();
    expect(parseTurnRequest(turn).ok).toBeFalse();
  }
});

test("the real analysis and a checked example inherit an unsaved Studio pulse unless code sets it", async () => {
  const repos = h.server.deps.repos;
  const ports = {
    ...makePorts(),
    lessons: new LessonContextAdapter(index, repos),
    grader: new GraderAdapter(() => hosts.tutor, repos, index),
  };
  for (const [prefix, bpm] of [
    ["", 84],
    ["setcpm(90/3)\n", 60],
  ] as const) {
    const prep = await prepareTurn(
      {
        ...chat,
        learnerCode: prefix + code,
        studioMusic: { meter: "6/8", bpm: 84, key },
      },
      ports,
    );
    expect(prep.user.oakContext).toContain(`key: D dorian · meter: 6/8 · bpm: ${bpm}`);
    const events: TutorEvent[] = [];
    const session = createToolSession({ ports, ctx: prep.ctx, emit: (e) => events.push(e) });
    const signal = new AbortController().signal;
    const run = await session.execute(
      {
        id: "heard",
        name: "evaluate_strudel",
        input: { code: prefix + code, key: null, bars: 1, from_bar: 1 },
      },
      signal,
    );
    const heard = JSON.parse(run.content) as EvalView;
    expect(heard.error).toBeNull();
    expect(heard.tempo).toEqual({ meter: "6/8", bpm, cps: bpm / 120 });
    expect(heard.tracks[0]?.events.map((e) => [e.beat, e.degree])).toEqual([
      [1, "1"],
      [2, "5"],
    ]);
    const untimed = await session.execute(
      {
        id: "example",
        name: "propose_code",
        input: { code, kind: "example", title: "Try two notes", explanation: "Tap both beats.", bars: 1 },
      },
      signal,
    );
    expect(untimed.content).toContain("tempo line");
    expect(events.some((e) => e.type === "card")).toBeFalse();
    await session.execute(
      {
        id: "timed",
        name: "propose_code",
        input: {
          code: `setcpm(${bpm}/2)\n${code}`,
          kind: "example",
          title: "Try two notes",
          explanation: "Tap both beats.",
          bars: 1,
        },
      },
      signal,
    );
    expect(events.find((e) => e.type === "card")?.data.music).toEqual({ meter: "6/8", key: "D dorian", bpm });
  }
});

test("a review hears the named save's pulse in compound time, with a written tempo taking priority", async () => {
  const facts = reviewFactsPort(
    { learner: () => hosts.learner, tutor: () => hosts.tutor },
    h.server.deps.repos,
  );
  const six = { key, meter: "6/8", defaultBpm: 80 } as const;
  const untimed = await facts(code, six);
  expect(untimed).toMatchObject({
    meter: "6/8",
    durationSec: 1.5,
    beat: { compound: true, beats: 2, bpm: 80 },
  });
  if (!untimed) throw new Error("Missing review facts");
  expect(w6FactLines(untimed).join("\n")).toContain("80 BPM to the dotted quarter");
  const explicit = await facts(`setcpm(90/3)\n${code}`, six);
  expect(explicit).toMatchObject({
    meter: "6/8",
    durationSec: 2,
    beat: { compound: true, beats: 2, bpm: 60 },
  });
  const nine = await facts(code, { ...six, meter: "9/8", defaultBpm: 90 });
  expect(nine).toMatchObject({ meter: "9/8", durationSec: 2, beat: { compound: true, beats: 3, bpm: 90 } });
  const uneven = await facts(code, { ...six, meter: "9/8i", defaultBpm: 90 });
  expect(uneven).toMatchObject({ meter: "9/8i", durationSec: 6 });
  expect(uneven?.beat?.compound).not.toBeTrue();
});
