// The clarity pass (2026-11-22): the "How" line, the tap pad's counting by what is taught, and where "back" goes.
import { describe, expect, test } from "bun:test";
import { loadLessons } from "../../../content/lib/load.bun.ts";
import { returnLabelOf } from "../lib/nav.ts";
import { howTo, padSlotsFor, padStepsFor } from "./how-to.ts";

const lessons = (await loadLessons()).lessons.map((l) => l.def).filter((d) => !d.id.startsWith("U99"));

describe("howTo", () => {
  test("every interactive exercise but sing gets a How line; tap says the count-in, the bars and the key", () => {
    let taps = 0;
    for (const l of lessons)
      for (const s of l.steps) {
        const ex = s.exercise;
        if (!ex || ex.kind === "listen" || ex.kind === "all" || ex.kind === "compose-brief") continue;
        // Sing steps say how beside their own Sing button (sing.tsx, SingCapture.tsx), not in the task box.
        if (ex.kind === "sing") {
          expect(howTo(ex), `${l.id} ${s.id} (sing)`).toBeNull();
          continue;
        }
        const how = howTo(ex);
        expect(how, `${l.id} ${s.id} (${ex.kind})`).not.toBeNull();
        if (ex.kind === "tap") {
          taps++;
          expect(how).toContain("Start tapping");
          if (ex.mode === "along") expect(how).toContain(`${ex.bars} bar`);
          expect(how).toMatch(/Space|F\*\* for the first lane/);
          // "take" is studio jargon (and the internal name of a song contribution): the line says the bars end.
          expect(how).not.toMatch(/\btakes?\b/i);
          if (ex.mode === "read") expect(how).toContain("When the bars are up, press **Check**.");
          if (ex.mode === "echo") expect(how).toContain("Then press **Check**.");
        }
      }
    expect(taps).toBeGreaterThan(10);
  });
  test("a 1-bar count-in in 4/4 is four clicks", () => {
    const tap = lessons.find((l) => l.id === "U01.L02")?.steps.find((s) => s.id === "S2")?.exercise;
    expect(howTo(tap)).toContain("4 count-in clicks");
    expect(howTo(tap)).toContain("4 bars");
  });
  test("a Make inside a song names the song's Save", () => {
    const make = lessons.flatMap((l) => l.steps).find((s) => s.exercise?.kind === "code-make")?.exercise;
    expect(howTo(make)).toContain("**Save sketch**");
    expect(howTo(make, { inSong: true })).toContain("**Save into your song**");
  });
  test("a locked predict step replaces the Lock in my guess instruction with review copy", () => {
    const predict = lessons.flatMap((l) => l.steps).find((s) => s.exercise?.kind === "predict")?.exercise;
    expect(howTo(predict)).toBe("Press **Lock in my guess**, then **Play** to compare.");
    expect(howTo(predict, { locked: true })).toBe(
      "Locked — press **Try again** to make a new guess, or **Play** to compare.",
    );
  });
});

describe("padStepsFor", () => {
  test("beats only before eighths, eighths before sixteenths, triplets in U13.L05, the pad's default after", () => {
    expect(padStepsFor("U01.L02", "4/4")).toBe(1);
    expect(padStepsFor("U01.L04", "4/4")).toBe(2);
    expect(padStepsFor("U01.L05", "4/4")).toBe(2);
    expect(padStepsFor("U01.L06", "4/4")).toBeNull();
    expect(padStepsFor("U13.L04", "6/8")).toBeNull();
    expect(padStepsFor("U13.L05", "4/4")).toBe(3);
    expect(padStepsFor("R1.L01", "4/4")).toBeNull();
  });
});

describe("padSlotsFor", () => {
  test("6 even slots for R2.L04 and two-lane 3:2 polyrhythm in 4/4, null elsewhere", () => {
    expect(padSlotsFor("R2.L04", "4/4", true)).toBe(6);
    expect(padSlotsFor("R2.L04", "4/4", false)).toBe(6);
    expect(padSlotsFor("R.CP", "4/4", true)).toBe(6);
    expect(padSlotsFor("R.CP", "4/4", false)).toBeNull();
    expect(padSlotsFor("R2.L03", "6/8", false)).toBeNull();
  });
});

describe("returnLabelOf", () => {
  test("names the page back returns to", () => {
    expect(returnLabelOf("/")).toBe("Today");
    expect(returnLabelOf("/toolbox/stack")).toBe("Toolbox");
    expect(returnLabelOf("/oak")).toBe("The Oak");
    expect(returnLabelOf("/somewhere")).toBe("Today");
  });
});
