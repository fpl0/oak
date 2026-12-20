import { beforeEach, describe, expect, test } from "bun:test";
import { type GradeResult, GradeSnapshotSchema, TutorTurnRequestSchema } from "@oak/api";
import {
  askChat,
  askExplain,
  askHint,
  askListeningNote,
  askReview,
  askTranscriptionReview,
  buildTurnRequest,
  chipsOf,
  clearSubject,
  excludedFor,
  GENERAL_SUBJECT,
  gradeSnapshotOf,
  openTutor,
  patchSubject,
  replyNotice,
  setAvailability,
  setSubject,
  type TutorSubject,
  takeAsk,
  toggleChip,
  useTutorContext,
} from "./context.ts";
import { draftKey } from "./drafts.ts";

const result: GradeResult = {
  exerciseId: "U01.L02/rest-on-three",
  exerciseVersion: 1,
  attemptNo: 1,
  firstAttempt: true,
  mode: "lesson",
  status: "fail",
  score: 0.5,
  adjustedScore: 0.5,
  dims: { rhythm: { score: 0.5, weight: 1 } },
  constraints: [],
  diagnostics: [
    {
      id: "rhythm.displaced",
      severity: "error",
      params: { got: "beat 2", expected: "beat 3" },
      where: { track: "drums", bar: 1, beat: 2, code: [{ from: 20, to: 22 }] },
    },
  ],
  messages: [],
  assist: { rung: 0, revealed: false, tutorHints: 0 },
} as unknown as GradeResult;

const lesson: TutorSubject = {
  thread: { subjectKind: "lesson", subjectId: "U01.L02" },
  title: "U01.L02 · Count to four",
  tutorOpen: true,
  lessonId: "U01.L02",
  stepId: "S2",
  graded: true,
  passed: false,
  code: 'setcpm(96/4)\n\ndrums: s("bd bd bd bd")',
  lastResult: result,
  rung: 1,
};

beforeEach(() => {
  useTutorContext.setState({
    subject: null,
    availability: "ready",
    offReason: null,
    exclusions: {},
    queue: [],
    notice: null,
  });
});

describe("saved music in tutor requests", () => {
  test("a named draft review sends its version and question, never a later unsaved edit", () => {
    const request = {
      capstoneId: "C1",
      title: "My riff",
      code: 'n("1").scale("F4:major")',
      question: "Can the last bar feel less final?",
      reviewDraft: { sketchId: "s1", version: 3 },
    };
    const thread = { subjectKind: "capstone", subjectId: "C1" } as const;
    const pending = askReview(request);
    if (!pending.ok) throw Error(pending.notice.message);
    expect(pending.ask.request).toEqual({
      kind: "review-capstone",
      thread,
      userText: "Please review version 3 of my draft.",
      draftSketchId: "s1",
      draftVersion: 3,
      reviewQuestion: request.question,
    });
    expect(TutorTurnRequestSchema.safeParse(pending.ask.request).success).toBeTrue();
    toggleChip("result", thread);
    expect(takeAsk()).toBeNull();
    expect(askReview(request).ok).toBeFalse();
    expect(askReview({ ...request, albumTrackId: "track", albumVersion: 2 }).ok).toBeFalse();
  });
  test("another release has its own unsent question, even in one thread", () => {
    expect(draftKey({ ...lesson, albumVersion: 1 })).not.toBe(draftKey({ ...lesson, albumVersion: 2 }));
  });
  test("excluding code blocks a saved version even from outside the tutor drawer", () => {
    const project = { projectId: "tr_study", title: "A tune", code: "saved", version: 2 };
    const thread = { subjectKind: "transcription", subjectId: project.projectId } as const;
    toggleChip("code", thread);
    expect(askTranscriptionReview(project)).toMatchObject({ ok: false, notice: { kind: "no-subject" } });
    expect(useTutorContext.getState().queue).toEqual([]);
    toggleChip("code", thread);
    toggleChip("result", thread);
    expect(askTranscriptionReview(project).ok).toBeFalse();
    toggleChip("result", thread);
    expect(useTutorContext.getState().queue).toEqual([]);
    expect(askTranscriptionReview(project)).toMatchObject({
      ok: true,
      ask: { request: { learnerCode: "saved", transcriptionVersion: 2 } },
    });
  });
  test("album reviews respect both the track and its capstone permissions", () => {
    const album = { capstoneId: "C1", title: "Riff", code: "saved", albumTrackId: "trk", albumVersion: 1 };
    const track = { subjectKind: "track" as const, subjectId: "trk" };
    toggleChip("code", track);
    expect(askReview(album).ok).toBeFalse();
    toggleChip("code", track);
    expect(askReview(album).ok).toBeTrue();
    toggleChip("code", { subjectKind: "capstone", subjectId: "C1" });
    expect(takeAsk()).toBeNull();
    expect(askReview(album).ok).toBeFalse();
  });
  test("a queued message does not send an excluded selection", () => {
    const subject = { ...lesson, selection: "hidden fragment" };
    expect(askChat("Tell me more", subject).ok).toBeTrue();
    toggleChip("selection", subject.thread);
    expect(takeAsk()).toBeNull();
    expect(useTutorContext.getState().notice?.message).toContain("sharing choices changed");
  });
  test("a queued answer cannot send a transcription check once results become private", () => {
    const subject: TutorSubject = {
      ...lesson,
      answer: { kind: "transcription", code: "my draft", diff: [{ bar: 2, status: "differs" }] },
      lastResult: null,
    };
    const queued = askChat("How do I listen?", subject);
    if (!queued.ok) throw Error(queued.notice.message);
    expect(queued.ask.request.learnerCode).toContain("differs");
    toggleChip("result", subject.thread);
    expect(takeAsk()).toBeNull();
    expect(askChat("How do I listen?", subject).ok).toBeTrue();
    expect(takeAsk()?.request.learnerCode).toBe("my draft");
  });
  test("a queued check cannot quote a now-private response when the editor was already cleared", () => {
    const subject = { ...lesson, code: "" };
    const queued = askChat("Why?", subject);
    if (!queued.ok) throw Error(queued.notice.message);
    expect(queued.ask.request.graderResult?.issues[0]?.got).toBeTruthy();
    toggleChip("code", subject.thread);
    expect(takeAsk()).toBeNull();
    expect(askChat("Why?", subject).ok).toBeTrue();
    expect(takeAsk()?.request.graderResult?.issues[0]?.got).toBeNull();
  });
  test("the same permission applies to capstone drafts and sketch listening", () => {
    toggleChip("answer", { subjectKind: "capstone", subjectId: "C1" });
    toggleChip("code", { subjectKind: "sketch", subjectId: "sk_1" });
    expect(askReview({ capstoneId: "C1", title: "Riff", code: "saved" }).ok).toBeFalse();
    expect(askListeningNote({ sketchId: "sk_1", title: "Beat", code: "saved" }).ok).toBeFalse();
    expect(useTutorContext.getState().queue).toEqual([]);
  });
  test("an invitation to compose follows the last phrase, never an intermediate pass", async () => {
    const { suggestedPrompts } = await import("./questions.ts");
    const s: TutorSubject = {
      thread: { subjectKind: "transcription", subjectId: "towpath" },
      title: "Towpath",
      tutorOpen: true,
      ladderLevel: 5,
      lastResult: { ...result, status: "pass" },
    };
    expect(suggestedPrompts(s).join(" ")).toContain("find a note");
    const { practiceTarget } = await import("./ear-practice.ts");
    const waltz = { ...s, lastResult: null, editor: { slug: "song", meter: "3/4" as const }, ladderLevel: 8 };
    expect(suggestedPrompts(waltz)[0]).toContain("3/4");
    expect(suggestedPrompts(waltz).join(" ")).toContain("changed return");
    const rolling: TutorSubject = {
      ...s,
      editor: { slug: "song", meter: "6/8" },
      lastResult: {
        ...result,
        status: "pass",
        diagnostics: [{ id: "pitch.wrong", params: {}, severity: "warn", where: { bar: 2 } }],
      },
    };
    expect(practiceTarget(rolling)).toContain("This part passed");
    expect(suggestedPrompts(rolling)[0]).toContain("bar 2");
    expect(suggestedPrompts(rolling, ["result"])[0]).toContain("6/8");
    expect(suggestedPrompts({ ...s, passed: true }).join(" ")).toContain("answering phrase");
    for (const [level, word] of [
      [1, "kick"],
      [2, "bass"],
      [3, "chord"],
      [4, "ending"],
      [5, "ending"],
      [6, "bass"],
      [8, "return"],
    ] as const) {
      const ps = suggestedPrompts({ ...s, passed: true, ladderLevel: level });
      expect(ps.join(" ")).toContain(word);
      expect(ps.join(" ")).toContain("from memory");
    }
  });
});

describe("subject", () => {
  test("set, patch only the same thread, clear only the same thread", () => {
    setSubject(lesson);
    patchSubject({ subjectKind: "sketch", subjectId: "sk_1" }, { code: "x" });
    expect(useTutorContext.getState().subject?.code).toBe(lesson.code);
    patchSubject(lesson.thread, { rung: 2 });
    expect(useTutorContext.getState().subject?.rung).toBe(2);
    clearSubject({ subjectKind: "sketch", subjectId: "sk_1" });
    expect(useTutorContext.getState().subject).not.toBeNull();
    clearSubject(lesson.thread);
    expect(useTutorContext.getState().subject).toBeNull();
  });

  test("Studio suggests a question about this activity only while the learner includes the draft", async () => {
    const { suggestedPrompts } = await import("./questions.ts");
    const sketch: TutorSubject = {
      thread: { subjectKind: "sketch", subjectId: "a" },
      title: "Steps",
      tutorOpen: true,
      code: 'bass: note("f2")',
    };
    for (const [studioTask, word] of [
      ["first", "one edit"],
      ["ending", "last two notes"],
      ["beat", "drum hits"],
      ["reply", "second bar"],
      ["ear", "one voice"],
      ["chords", "two chords"],
      ["answer", "transcription"],
      ["revision", "ending"],
    ] as const) {
      const s = { ...sketch, studioTask };
      expect(suggestedPrompts(s)[0]).toContain(word);
      expect(suggestedPrompts(s, ["code"])).toEqual(suggestedPrompts(sketch, ["code"]));
      expect(suggestedPrompts({ ...s, tutorOpen: false })).toHaveLength(0);
    }
  });
  test("chips show exactly what the turn carries", () => {
    expect(chipsOf(lesson).map((c) => c.label)).toEqual([
      "U01.L02 · S2",
      "Your code · 3 lines",
      "Last check: 50%",
      "Hints 1/4",
    ]);
  });

  test("a lesson in a unit song shows the song after the step (contracts §5.11 rule 19)", () => {
    const labels = chipsOf({ ...lesson, song: { title: "Porch light" } }).map((c) => c.label);
    expect(labels.slice(0, 2)).toEqual(["U01.L02 · S2", "Song · Porch light"]);
    expect(chipsOf({ ...lesson, song: null }).some((c) => c.id === "song")).toBe(false);
  });
});

describe("asks", () => {
  test("a hint is queued with the subject's code and snapshot, and opens the panel", () => {
    setSubject(lesson);
    const before = useTutorContext.getState().openRequests;
    const r = askHint();
    expect(r.ok).toBe(true);
    expect(useTutorContext.getState().openRequests).toBe(before + 1);
    const a = takeAsk();
    expect(a?.kind).toBe("hint");
    expect(TutorTurnRequestSchema.safeParse(a?.request).success).toBe(true);
    expect(a?.request).toMatchObject({ lessonId: "U01.L02", stepId: "S2", learnerCode: lesson.code });
    expect(takeAsk()).toBeNull();
  });

  test("with the tutor off every ask is a visible no-op", () => {
    setAvailability({ tutor: "missing_key", tutorBackend: null });
    setSubject(lesson);
    for (const r of [askHint(), askExplain(), askChat("why?")]) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.notice.kind).toBe("off");
    }
    expect(useTutorContext.getState().queue).toEqual([]);
    expect(useTutorContext.getState().notice?.message).toContain("no API key");
    openTutor();
  });

  test("the finished checkpoint chip carries only the visible skill summary and can be removed", () => {
    const cp: TutorSubject = {
      thread: { subjectKind: "checkpoint", subjectId: "U01.CP" },
      title: "Checkpoint",
      tutorOpen: true,
      answer: {
        kind: "checkpoint",
        score: 0.81,
        status: "retry",
        skills: ["Pulse · 81%"],
        next: "Start with Pulse.",
      },
    };
    expect(chipsOf(cp)).toEqual([{ id: "answer", label: "Your checkpoint · 81% and skill marks" }]);
    const req = buildTurnRequest(cp, "chat", "What next?");
    expect(TutorTurnRequestSchema.parse(req).learnerCode).toBe(
      "My finished checkpoint · 81% overall (retry)\nPulse · 81%\nStart with Pulse.",
    );
    expect(buildTurnRequest(cp, "chat", "What next?", ["answer"])).toEqual({
      thread: cp.thread,
      kind: "chat",
      userText: "What next?",
    });
  });

  test("closed subjects (checkpoint, drill trial) refuse; hints need a graded unpassed step", () => {
    setSubject({ ...lesson, thread: { subjectKind: "checkpoint", subjectId: "U01.CP" }, tutorOpen: false });
    const r = askChat("help");
    expect(r.ok ? null : r.notice.kind).toBe("closed");
    setSubject({ ...lesson, passed: true });
    const h = askHint();
    expect(h.ok ? null : h.notice.kind).toBe("no-subject");
  });

  test("listening notes and reviews carry their own subject", () => {
    const n = askListeningNote({ sketchId: "sk_7", title: "Sketch 007", code: 'n("0 2 4")' });
    const v = askReview({ capstoneId: "C1", title: "C1 draft", code: 'n("0")' });
    expect(n.ok && n.ask.request.thread).toEqual({ subjectKind: "sketch", subjectId: "sk_7" });
    expect(v.ok && v.ask.kind).toBe("review-capstone");
    expect(v.ok && v.ask.request.thread).toEqual({ subjectKind: "capstone", subjectId: "C1" });
  });
});

describe("requests", () => {
  test("an edit drops a previous selection and check, with an earlier reply still identifiable", () => {
    const s = { ...lesson, selection: "old kick" };
    setSubject(s);
    const asked = buildTurnRequest(s, "chat", "Why is it crowded?");
    expect(replyNotice(s, asked)).toBeNull();
    patchSubject(s.thread, { code: 's("bd ~ ~ sd")' });
    const updated = useTutorContext.getState().subject;
    if (!updated) throw Error("missing subject");
    const current = buildTurnRequest(updated, "chat", "How is my edit?");
    expect(current.graderResult).toBeUndefined();
    expect(current.userText).not.toContain("old kick");
    expect(replyNotice(updated, asked)).toContain("different draft");
    expect(replyNotice({ ...updated, stepId: "S4" }, asked)).toContain("S2");
    patchSubject(s.thread, { code: 's("bd ~ sd ~")', lastResult: result });
    expect(useTutorContext.getState().subject?.lastResult).toBe(result);
  });
  test("sharing a live rubric sends only the rule id and verdict", () => {
    const check = {
      ...result,
      rubric: [{ ruleId: "short", ok: false, value: 7, target: 8, required: true }],
    };
    const s = { ...lesson, code: 'n("1").scale("F4:major")', lastResult: check };
    const ask = buildTurnRequest(s, "chat", "My ending?");
    expect(ask.graderResult?.rubric).toEqual([{ ruleId: "short", ok: false }]);
    expect(GradeSnapshotSchema.safeParse(ask.graderResult).success).toBeTrue();
    const hidden = buildTurnRequest(s, "chat", "My ending?", ["result", "code", "answer"]);
    expect(hidden.graderResult).toBeUndefined();
    expect(hidden.learnerCode).toBeUndefined();
    expect(hidden.userText).toBe("My ending?");
    const checkOnly = buildTurnRequest(s, "chat", "My ending?", ["code", "answer"]);
    expect(checkOnly.graderResult?.issues[0]?.got).toBeNull();
    expect(checkOnly.graderResult?.issues[0]?.where.code).toBeNull();
    expect(checkOnly.graderResult?.issues[0]?.where.bar).toBe(1);
    expect(checkOnly.graderResult?.rubric).toEqual(ask.graderResult?.rubric ?? []);
  });
  test("a private check is also removed from a transcription or staged answer", () => {
    const s = {
      ...lesson,
      answer: {
        kind: "transcription" as const,
        code: "my tune",
        diff: [{ bar: 2, status: "differs" as const }],
      },
    };
    expect(buildTurnRequest(s, "chat", "Timing?").learnerCode).toContain("differs");
    expect(buildTurnRequest(s, "chat", "Timing?", ["result"]).learnerCode).toBe("my tune");
    const staged: TutorSubject = {
      ...lesson,
      answer: { kind: "stages", stage: "quality", answers: [{ stage: "bass", values: ["D"], passed: true }] },
    };
    expect(buildTurnRequest(staged, "chat", "Which voice?", ["result"]).learnerCode).not.toContain("passed");
  });
  test("the grade snapshot is valid wire data", () => {
    const snap = gradeSnapshotOf(result);
    expect(GradeSnapshotSchema.safeParse(snap).success).toBe(true);
    expect(snap.issues[0]).toMatchObject({
      where: { track: "drums", bar: 1, beat: 2, code: { from: 20, to: 22 } },
      expected: "beat 3",
      got: "beat 2",
    });
    expect(buildTurnRequest({ ...lesson, code: null, lastResult: null }, "chat", "hi")).toEqual({
      thread: lesson.thread,
      kind: "chat",
      userText: "hi",
      lessonId: "U01.L02",
      stepId: "S2",
    });
  });

  test("buildTurnRequest renders human-readable diagnostic text in what instead of raw IDs", () => {
    const req = buildTurnRequest(lesson, "chat", "Why didn't it pass?");
    expect(req.graderResult?.issues[0]?.feedback).toBe("rhythm.displaced");
    expect(req.graderResult?.issues[0]?.what).toContain("Right rhythm, shifted");
    expect(req.graderResult?.issues[0]?.what).not.toBe("rhythm.displaced");

    const melodyResult: GradeResult = {
      ...result,
      diagnostics: [
        {
          id: "melody.wrong-degree",
          severity: "error",
          params: { got: "2", gotSyl: "re", exp: "3", expSyl: "mi", line: "melody" },
          where: { track: "mel", bar: 1, beat: 2, beatLabel: "beat 2" },
        },
        {
          id: "custom.unknown",
          severity: "warn",
          params: {},
          message: "Fallback diagnostic explanation.",
        } as unknown as GradeResult["diagnostics"][number],
        {
          id: "pitch.wrong",
          severity: "error",
          params: {},
        },
      ],
    } as unknown as GradeResult;
    const rendered = buildTurnRequest({ ...lesson, lastResult: melodyResult }, "chat", "Check this");
    expect(rendered.graderResult?.issues[0]?.what).toContain("you have 2 (re); the melody has 3 (mi)");
    expect(rendered.graderResult?.issues[1]?.what).toBe("Fallback diagnostic explanation.");
    expect(rendered.graderResult?.issues[2]?.what).toBe("pitch.wrong");
  });
});

describe("chips, exclusions and hosts", () => {
  test("switched-off chips leave the request; identity chips cannot be switched off", async () => {
    const { toggleChip, chipRemovable } = await import("./context.ts");
    setSubject({ ...lesson, selection: 'n("0 2")' });
    toggleChip("result");
    toggleChip("step");
    expect(excludedFor(lesson.thread)).toEqual(["result"]);
    const r = askChat("why bar 2?");
    const req = r.ok ? r.ask.request : null;
    expect(req?.graderResult).toBeUndefined();
    expect(req?.learnerCode).toBe(lesson.code as string);
    expect(req?.userText).toContain('Selected code:\n```\nn("0 2")\n```');
    expect(chipRemovable("code", "listening")).toBe(false);
    expect(chipRemovable("hints")).toBe(false);
    // A new thread starts with every chip on.
    setSubject({ ...lesson, thread: { subjectKind: "sketch", subjectId: "sk_1" } });
    expect(excludedFor({ subjectKind: "sketch", subjectId: "sk_1" })).toEqual([]);
  });

  test("thread changes, a checked answer and a separate review panel preserve sharing choices", async () => {
    const { toggleChip } = await import("./context.ts");
    const s = { ...lesson, selection: 's("bd")' };
    setSubject(s);
    toggleChip("code");
    clearSubject();
    setSubject(GENERAL_SUBJECT);
    const hidden = askChat("A general tip?", s);
    expect(hidden.ok && hidden.ask.request.learnerCode).toBeUndefined();
    expect(hidden.ok && hidden.ask.request.userText).not.toContain('s("bd")');
    toggleChip("selection", s.thread);
    setSubject({ ...s, stepId: "S3", answer: { kind: "by-ear", code: "private" } });
    const partial = askChat("Explain that bit");
    expect(partial.ok && partial.ask.request.learnerCode).toBeUndefined();
    expect(partial.ok && partial.ask.request.userText).toContain('s("bd")');
    expect(excludedFor(GENERAL_SUBJECT.thread)).toEqual([]);
  });
  test("a pinned General chat cannot ask while a checkpoint or a drill is closed", () => {
    setSubject({ ...lesson, tutorOpen: false });
    expect(askChat("?", GENERAL_SUBJECT)).toMatchObject({ ok: false, notice: { kind: "closed" } });
    expect(takeAsk()).toBeNull();
  });

  test("explain needs a lesson step; hosts register per thread", async () => {
    const { registerTutorHost, tutorHostFor, showBars, TUTOR_BARS_EVENT } = await import("./context.ts");
    setSubject({
      thread: { subjectKind: "sketch", subjectId: "sk_2" },
      title: "Sketch",
      tutorOpen: true,
      code: "x",
    });
    const e = askExplain();
    expect(e.ok ? null : e.notice.kind).toBe("no-subject");
    const seen: number[][] = [];
    const off = registerTutorHost({
      thread: { subjectKind: "sketch", subjectId: "sk_2" },
      showBars: (a, b) => seen.push([a, b]),
    });
    expect(tutorHostFor({ subjectKind: "sketch", subjectId: "sk_2" })).not.toBeNull();
    showBars({ subjectKind: "sketch", subjectId: "sk_2" }, 3, 4);
    expect(seen).toEqual([[3, 4]]);
    off();
    expect(tutorHostFor({ subjectKind: "sketch", subjectId: "sk_2" })).toBeNull();
    expect(TUTOR_BARS_EVENT).toBe("oak:tutor-bars");
  });
});

describe("questions for the current task", () => {
  test("the same opt-out covers clean code and a by-ear submission, then an explicit opt-in", async () => {
    const { toggleChip } = await import("./context.ts");
    setSubject(lesson);
    toggleChip("code");
    patchSubject(lesson.thread, { answer: { kind: "by-ear", code: 'note("c4")' } });
    const first = askChat("How can I check my rhythm?");
    expect(first.ok && first.ask.request.learnerCode === undefined).toBe(true);
    toggleChip("answer");
    patchSubject(lesson.thread, { answer: null });
    const second = askChat("What does my second line do?");
    expect(second.ok && second.ask.request.learnerCode).toBe(lesson.code);
  });
  test("a passing pickup with one warning gets an optional listening task, never an answer", async () => {
    const { suggestedPrompts } = await import("./questions.ts");
    const s: TutorSubject = {
      ...lesson,
      stepKind: "dictate",
      passed: true,
      lastResult: {
        ...result,
        status: "pass",
        score: 7 / 8,
        diagnostics: [{ id: "rhythm.displaced", params: {}, severity: "warn", where: { bar: 0 } }],
      },
    };
    expect(suggestedPrompts(s)[0]).toContain("remaining difference in the pickup");
    expect(suggestedPrompts(s).join(" ")).not.toContain("beat 3");
    expect(suggestedPrompts(s, ["result"]).join(" ")).not.toContain("pickup");
  });
  test("instructions match a drum brief, completed Make, or a quiet singer, never an active trial", async () => {
    const { suggestedPrompts } = await import("./questions.ts");
    const s = { ...lesson, lastResult: null };
    expect(
      suggestedPrompts({
        ...s,
        thread: { subjectKind: "transcription", subjectId: "p1" },
        ladderLevel: 1,
      }).join(" "),
    ).toContain("snare");
    expect(suggestedPrompts({ ...s, graded: false, stepKind: "make", passed: true }).join(" ")).toContain(
      "vary",
    );
    expect(
      suggestedPrompts({ ...s, stepKind: "sing", answer: { kind: "sung", quiet: true, notes: [] } }).join(
        " ",
      ),
    ).toContain("silently");
    expect(suggestedPrompts({ ...s, tutorOpen: false })).toEqual([]);
  });
});
