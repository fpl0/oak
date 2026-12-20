import { expect, test } from "bun:test";
import {
  askChat,
  buildTurnRequest,
  chipsOf,
  replyNotice,
  resendBlock,
  subjectKey,
  type TutorSubject,
  takeAsk,
  toggleChip,
  useTutorContext,
} from "./context.ts";

const key = { tonic: "Eb", mode: "minor pentatonic" } as const;
const music = { key, meter: "9/8i", bpm: 162 } as const;
const question = "Which pulse feels settled?";
const sketch: TutorSubject = {
  title: "Wind on the water",
  thread: { subjectKind: "sketch", subjectId: "sk1" },
  sketchId: "sk1",
  tutorOpen: true,
  editor: { slug: "local-slot", meter: music.meter },
  key,
  studioMusic: music,
  code: 'mel: note("eb4 gb4")',
};

test("a single removable chip covers the current settings, including an uneven nine", () => {
  const chips = chipsOf(sketch);
  expect(chips.find((c) => c.id === "code")?.label).toBe(
    "Your code · 9/8 uneven · 162 BPM · E♭ minor pentatonic",
  );
  expect(chips.some((c) => c.id === "key")).toBeFalse();
  expect(buildTurnRequest(sketch, "chat", question)).toEqual({
    kind: "chat",
    thread: sketch.thread,
    userText: question,
    learnerCode: sketch.code,
    studioMusic: music,
  });
  expect(buildTurnRequest(sketch, "chat", question, ["code"])).toEqual({
    kind: "chat",
    thread: sketch.thread,
    userText: question,
  });
  for (const patch of [{ editor: null }, { lessonId: "U01.L01" }, { code: "" }, { tutorOpen: false }])
    expect(buildTurnRequest({ ...sketch, ...patch }, "chat", question).studioMusic).toBeUndefined();
  expect(buildTurnRequest(sketch, "listening", question).studioMusic).toBeUndefined();
});

test("Studio's unknown key does not turn the first of several scales into the home key", () => {
  const mixed = {
    ...sketch,
    key: null,
    studioMusic: { ...music, key: null },
    code: 'mel: n("0").scale("F4:major")\nbass: n("0").scale("D2:minor")',
  };
  expect(subjectKey(mixed)).toBeNull();
  expect(chipsOf(mixed).some((c) => c.label.includes("F major"))).toBeFalse();
  expect(buildTurnRequest(mixed, "chat", question).studioMusic?.key).toBeNull();
});

test("turning off the draft pauses a queued send and a retry, even after sharing a selection", () => {
  const original = useTutorContext.getState();
  const subject = { ...sketch, selection: 'note("eb4 gb4")' };
  try {
    useTutorContext.setState({ subject, availability: "ready", exclusions: {}, queue: [] });
    const queued = askChat(question);
    if (!queued.ok) throw Error(queued.notice.message);
    toggleChip("code");
    toggleChip("selection");
    expect(takeAsk()).toBeNull();
    expect(resendBlock(queued.ask.request)).toContain("sharing choices changed");
    expect(askChat(question).ok).toBeTrue();
    const next = takeAsk()?.request;
    expect(next?.userText).toContain(subject.selection);
    expect(next?.learnerCode).toBeUndefined();
    expect(next?.studioMusic).toBeUndefined();
  } finally {
    useTutorContext.setState(original, true);
  }
});

test("an unchanged score can still have a different key, meter or tempo when a reply arrives", () => {
  const sent = buildTurnRequest(sketch, "chat", question);
  expect(replyNotice(sketch, sent)).toBeNull();
  for (const change of [{ bpm: 161 }, { key: null }, { meter: "9/8" }] as const) {
    const current = { ...sketch, studioMusic: { ...music, ...change } };
    expect(replyNotice(current, sent)).toContain("earlier Studio settings");
  }
});
