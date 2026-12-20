import { beforeAll, describe, expect, test } from "bun:test";
import {
  gradeExercise,
  gradeFormMap,
  initRealm,
  songLadderRequest,
  standardLadderRequest,
} from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { METERS, tempoLine } from "@oak/theory";
import { songChecks, songGaps } from "./song-ladder.ts";
import { CODE_STAGES, standardGaps } from "./standard-ladder.ts";
import { isOakStudy, OAK_STUDIES, studyScore } from "./studies.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

// Transcribed separately from the opening bars. Pin rhythm as well as pitch so that a
// shifted rest, a straight shuffle, or a duple reading of a waltz fails the audio check.
const openings: Record<string, [string, string]> = {
  "study.turnstile": ["0 1/4 1/2", "b4 d5 g4"],
  "study.rowan-steps": ["0 1/2 3/4", "e4 g4 b4"],
  "study.matchbox": ["1/8 1/4 1/2 5/8", "a4 c5 a4 f4"],
  "study.harbour-lights": ["1/6 1/3 1/2 5/6", "f4 bb4 d5 c5"],
  "study.towpath": ["0 1/4 1/2 5/8 3/4", "c4 e4 g4 a4 g4"],
  "study.ferry-light": ["0 1/3 2/3", "d4 g4 b4"],
  "study.last-tram": ["1/4 5/12 1/2 3/4 11/12", "g4 bb4 c5 bb4 g4"],
  "study.after-rain": ["1/6 1/3 1/2", "c4 f4 a4"],
  "study.night-window": ["1/6 1/4 1/2 2/3 3/4", "c5 a4 g4 a4 c5"],
  "study.blue-stair": ["0 1/3 1/2 2/3", "e4 g4 c5 b4"],
};
// Learner-style charts independent of the voicing table.
const charts: Record<string, string> = {
  "study.turnstile":
    "G Am7 D7 G G Em7 A7 D7 B7 Em7 A7 D7 C Cm7 G E7 Am7 A7 D7 D7 G Em7 A7 D7 B7 Em7 A7 D7 G Am7 D7 G",
  "study.matchbox": "Dm7 Gm7 Dm7 Dm7 Gm7 Gm7 Dm7 Dm7 Bb7 A7 Dm7 A7",
  "study.harbour-lights":
    "Bb Gm7 Cm7 F7 Bb Eb F7 Bb Eb Cm7 F7 Dm7 Gm7 Gm7 Cm7 F7 Eb Cm7 F7 Dm7 Gm7 Gm7 Cm7 F7 Bb Gm7 Cm7 F7 Bb Eb F7 Bb",
  "study.last-tram": "C7 F7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7",
  "study.after-rain": "F F F7 F7 Bb7 Bb7 F7 F C7 Bb7 F F",
  "study.night-window":
    "F Dm7 Gm7 C7 Am7 Dm7 C7 F F Dm7 Gm7 C7 Am7 Dm7 C7 F A7 Dm7 A7 Dm7 G7 G7 C7 C7 F Dm7 Gm7 C7 Am7 Dm7 C7 F",
  "study.blue-stair":
    "C Am7 Dm7 G7 Em7 Am7 Dm7 G7 C D7 Em7 G7 C A7 Dm7 G7 C Am7 Dm7 G7 Em7 Am7 Dm7 G7 C D7 G7 A7 Dm7 G7 C C",
};

test("ten contrasting lead sounds and the matching score for pre-existing performances", async () => {
  const sounds = new Set<string>();
  for (const score of OAK_STUDIES) {
    const { code, bars } = score.answerKey;
    const old = code
      .split("\n")
      .map((line) => {
        const instrument = line.startsWith("mel:")
          ? "piano"
          : line.startsWith("bass:")
            ? "upright"
            : "jazzgtr";
        return line.replace(/\.s\("[a-z]+"\)/, `.s("${instrument}")`);
      })
      .join("\n");
    expect(studyScore(score, old)).toBe(old);
    expect(studyScore(score, "bad import")).toBe(code);
    const render = async (strudel: string) => (await evalHeadless(strudel, bars)).events;
    const current = await render(code);
    const notes = (events: typeof current) =>
      events.map(({ track, note, begin, end }) => [track, note, begin, end]);
    expect(notes(current)).toEqual(notes(await render(old)));
    const lead = current.find((e) => e.track === "mel");
    expect(lead?.s).toBeTruthy();
    sounds.add(String(lead?.s));
  }
  expect(sounds).toEqual(
    new Set([
      "piano",
      "cleangtr",
      "mutetpt",
      "organ",
      "vibes",
      "tenor",
      "kalimba",
      "marimba",
      "trumpet",
      "rhodes",
    ]),
  );
});

for (const song of OAK_STUDIES)
  describe(song.title, () => {
    const { answerKey: key, ladder } = song;
    const ctx = {
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0 as const,
      tutorHints: 0,
      extraReplays: 0,
      lint: {
        profile: "graded" as const,
        unlocked: new Set<never>(),
        allowPreview: false,
        meter: song.meter,
        key: song.key,
      },
    };
    if (song.id === "study.turnstile") {
      test("the form needs the ear and a diatonic chart misses the secondary dominants", async () => {
        expect(gradeFormMap({ sections: [..."ABCBA"], bars: [1, 5, 13, 21, 29] }, song).passed).toBe(true);
        expect(gradeFormMap({ sections: [..."ABCA"], bars: [1, 9, 17, 25] }, song).passed).toBe(false);
        const chart = charts[song.id]
          ?.replaceAll("A7", "Am7")
          .replaceAll("E7", "Em7")
          .replaceAll("B7", "Bm7")
          .replaceAll("Cm7", "C");
        const code = `setcpm(104/4)\nchords: chord("<${chart}>").voicing()`;
        const guess = await gradeExercise(
          standardLadderRequest({
            item: { itemId: "lad.8.study", level: 8, stage: "changes" },
            song,
            code,
            ctx,
          }),
        );
        expect(guess.status, JSON.stringify(guess.messages[0])).toBe("fail");
        expect(guess.score).toBeCloseTo(23 / 32);
      });
    }
    if (song.id === "study.after-rain") {
      test("an unanswered pickup shifts the following tune across the band even when most attacks still line up", async () => {
        const check = (mel: string) =>
          gradeExercise(
            songLadderRequest({
              item: { level: 6, itemId: "lad.6.after-rain.1", stage: "melody", phrase: 1 },
              song,
              ctx,
              code: `setcpm(58/2)\nmelody: note("<${mel}>").s("piano")`,
            }),
          );
        const shifted = await check("[~ c4 f4 a4@3] [g4@3 f4 ~ ~] [c4 f4 a4 c5 d5 c5] [a4 f4@3 ~ ~]");
        expect(shifted.status).toBe("fail");
        expect(shifted.score).toBeLessThan(0.8);
        expect(shifted.diagnostics.some((d) => d.id === "melody.alignment")).toBe(true);
        const exact = await check("[~ c4 f4 a4@3] [g4@3 f4 ~ c4] [f4 a4 c5 eb5 c5 a4] [f4@3 ~ ~ ~]");
        expect(exact.score).toBeCloseTo(1);
        const short = await check("[~ c4 f4 a4 ~ ~] [g4 ~ ~ f4 ~ c4] [f4 a4 c5 eb5 c5 a4] [f4 ~ ~ ~ ~ ~]");
        expect(short.score).toBeLessThan(1);
        expect(short.diagnostics.some((d) => d.id === "rhythm.duration")).toBe(true);
      });
    }
    test("a consistent octave fits, alternating octaves and clipped holds do not", async () => {
      const stage = ladder === 5 ? "melody" : "bass";
      const part = (key.layers[stage] ?? "").replace(/\.s\("[a-z]+"\)/, "");
      const grade = async (line: string) => {
        const code = `${tempoLine(song.bpm, song.meter)}\n${stage}: ${line}`;
        return gradeExercise(
          ladder === 8
            ? standardLadderRequest({
                item: { itemId: "lad.8.study", level: 8, stage: "bass", phrase: 1 },
                song,
                code,
                ctx,
              })
            : songLadderRequest({
                item:
                  ladder === 6
                    ? { itemId: "lad.6.study", level: 6, stage: "bass", phrase: [1, 3] }
                    : { itemId: "lad.5.study.1", level: 5, phrase: 1 },
                song,
                code,
                ctx,
              }),
        );
      };
      const pitch = /([a-g][b#]?)(\d)/g;
      const whole = await grade(part.replace(pitch, (_, note, octave) => note + (Number(octave) + 1)));
      expect(whole.status, JSON.stringify(whole.messages[0])).toBe("pass");
      expect(whole.score).toBeCloseTo(1);
      let i = 0;
      const broken = await grade(
        part.replace(pitch, (full, note, octave) => (i++ % 2 ? note + (Number(octave) - 1) : full)),
      );
      expect(broken.status, `mixed octaves @ ${broken.score}`).toBe("fail");
      expect(broken.diagnostics.some((d) => d.id === "melody.octave")).toBe(true);
      const short = await grade(part.replace(pitch, (full) => `[${full} ~]`));
      expect(short.status, `cut short @ ${short.score}`).toBe("fail");
      expect(short.diagnostics.some((d) => d.id === "rhythm.duration")).toBe(true);
    });

    test("one complete original score, with the written melody sounding at its intended pulse", async () => {
      expect(isOakStudy(song)).toBe(true);
      expect(isOakStudy({ ...song })).toBe(false);
      expect(ladder === 8 ? standardGaps(song) : songGaps(song, song, ladder)).toEqual([]);
      const perf = await evalHeadless(key.code, key.bars);
      const first = perf.events.filter((e) => e.track === "mel" && e.onset < 1);
      expect([first.map((e) => e.begin).join(" "), first.map((e) => e.note).join(" ")]).toEqual(
        openings[song.id] ?? [],
      );
      expect(perf.cps).toBeCloseTo(song.bpm / 60 / METERS[song.meter].unitsPerBar);
      for (let i = 0; i < key.bars; i++) {
        const bar = perf.events.filter((e) => Math.floor(e.onset) === i);
        expect(bar.some((e) => e.track === "mel")).toBe(true);
        if (ladder === 5) continue;
        const root = charts[song.id]?.split(" ")[i]?.replace(/m?7$/, "").toLowerCase();
        const bass = bar.filter((e) => e.track === "bass");
        expect(String(bass[0]?.note).slice(0, -1)).toBe(root ?? "");
        expect(bass.map((e) => e.onset - i)).toHaveLength(ladder === 6 ? 1 : 2);
        if (ladder === 8) expect(bass[1]?.onset).toBeCloseTo(i + (song.meter === "3/4" ? 2 / 3 : 1 / 2));
        expect(bar.some((e) => e.track === "chords")).toBe(true);
      }
    });

    test("each separate check accepts an equivalent draft and rejects the wrong part", async () => {
      const tempo = tempoLine(song.bpm, song.meter);
      const chart = charts[song.id];
      const draft = [
        tempo,
        `lead: ${key.layers.melody?.replace(".swingBy(1/3, 4)", "").replace(/\.s\("[a-z]+"\)/, "")}`,
        ...(chart
          ? [
              `bass: ${key.layers.bass?.replace(/\.s\("[a-z]+"\)/, "")}`,
              `chords: chord("<${chart}>").voicing().s("piano").gain(.6)`,
            ]
          : []),
      ].join("\n");
      const wrong = `${tempo}\nlead: note("d4")\nbass: note("b1")\nchords: chord("B7").voicing()`;
      const requests =
        ladder === 8
          ? CODE_STAGES.flatMap((stage) =>
              (key.phrases ?? []).map(
                (_, i) => (code: string) =>
                  standardLadderRequest({
                    item: { itemId: "lad.8.study", level: 8, stage, phrase: i + 1 },
                    song,
                    code,
                    ctx,
                  }),
              ),
            )
          : songChecks(song, ladder).map(
              (item) => (code: string) => songLadderRequest({ item, song, code, ctx }),
            );
      for (const request of requests) {
        const correct = await gradeExercise(request(draft));
        expect(correct.status, JSON.stringify(correct.diagnostics.slice(0, 1))).toBe("pass");
        expect(correct.score, JSON.stringify(correct.diagnostics.slice(0, 1))).toBeCloseTo(1);
        const bad = await gradeExercise(request(wrong));
        expect(bad.status).toBe("fail");
      }
    });
  });
