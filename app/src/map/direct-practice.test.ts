import { describe, expect, test } from "bun:test";
import type { FamilyDef, SrsCard } from "@oak/api";
import { maxOpenLevel } from "@oak/drills";
import { candos } from "../../../content/candos.ts";
import { decks, families } from "../../../content/families.ts";
import { skills } from "../../../content/skills.ts";
import { syllabus } from "../../../content/syllabus.ts";
import { cardSets, practiceCards } from "../drills/card-practice.ts";
import { skillGraphFromDefs } from "../lib/content-model.ts";
import { familyStatus } from "./family-status.ts";
import { decksOf, familiesOf, practiseTarget } from "./guide.ts";

const { nodes } = skillGraphFromDefs(skills);
const lessons = syllabus.units.flatMap((u) => u.lessons.map((l) => String(l.id)));
const at = (lesson: string) => {
  const done = lessons.indexOf(lesson);
  if (lesson !== "" && done < 0) throw new Error(lesson);
  return new Map(
    lessons.map((id, i) => [id, i <= done ? "completed" : i === done + 1 ? "available" : "locked"]),
  );
};
const open = new Map(lessons.map((id) => [id, "completed"]));
const skill = (id: string) => {
  const node = nodes.find((s) => s.id === id);
  if (!node) throw new Error(id);
  return node;
};
const ctx = (
  lessonStatus: ReadonlyMap<string, string>,
  quiet = false,
  status: SrsCard["status"] = "active",
) => ({
  families,
  decks,
  quiet: { on: quiet },
  // Even an old card that is still active must not open a future skill.
  cards: families.map((f) => ({ cardId: f.id, status })),
  lessonStatus,
  lessonTitle: (id: string) => id,
});

describe("a map leaf leads to the skill it names", () => {
  test("every skill at different stages, in Quiet and with the mic", () => {
    expect(nodes).toHaveLength(143);
    for (const n of nodes) {
      // Derive candidates independently from the declaration and answer modality.
      const weight = (f: FamilyDef) =>
        f.skills.reduce((sum, s) => sum + (s.skill.split("/")[0] === n.id ? s.w : 0), 0) ||
        (f.categories.some((c) => [c.skill, ...(c.alsoSkills ?? [])].some((s) => s?.split("/")[0] === n.id))
          ? 0.5
          : 0);
      const direct = families
        .filter(
          (f) =>
            !f.id.startsWith("fam.mix.") &&
            weight(f) > 0 &&
            (n.kind !== "production" || (n.category === "voice" ? f.mic : f.answer === "tap")),
        )
        .sort(
          (a, b) =>
            weight(b) - weight(a) ||
            Number(b.categories.some((c) => c.skill?.split("/")[0] === n.id)) -
              Number(a.categories.some((c) => c.skill?.split("/")[0] === n.id)) ||
            a.id.localeCompare(b.id),
        );
      expect(familiesOf(n, families).map((f) => f.id)).toEqual(direct.map((f) => f.id));
      for (const status of [
        at(""),
        at("U01.L01"),
        at("U01.L09"),
        at("U05.L03"),
        at("U10.L06"),
        at("U11.L01"),
        at("U12.L01"),
        at("U13.L06"),
        at("J1.L04"),
        open,
      ]) {
        const done = (id: string) => status.get(id) === "completed";
        const taught = (f: FamilyDef) => {
          const targets = f.categories.filter((c) =>
            [c.skill, ...(c.alsoSkills ?? [])].some((s) => s?.split("/")[0] === n.id),
          );
          if (!targets.length) return true;
          const open = f.categories.filter((c) => done(c.unlockAt)).map((c) => c.id);
          const max = maxOpenLevel(f, open, lessons.filter(done));
          return targets.some(
            (t) => open.includes(t.id) && f.levels.slice(0, max).some((l) => l.categories.includes(t.id)),
          );
        };
        for (const quiet of [true, false]) {
          const t = practiseTarget(n, ctx(status, quiet, quiet ? "graduated" : "active"));
          if (!n.introducedBy || !done(n.introducedBy)) {
            expect(t.kind).toBe(
              n.introducedBy && status.get(n.introducedBy) === "available" ? "lesson" : "locked",
            );
            continue;
          }
          const eligible = direct.find(
            (f) =>
              done(f.unlock.lesson) &&
              taught(f) &&
              !f.generator.startsWith("pending:") &&
              !(quiet && f.mic && (f.alsoKind !== "perceptual" || n.kind === "production")) &&
              weight(f) >= weight(direct[0] as FamilyDef) * 0.25,
          );
          const deck = decks.find(
            (d) =>
              done(d.unlock.lesson) &&
              d.cards.some((c) => (c.skill ?? d.unlock.skill) === n.id && done(c.gate ?? d.unlock.lesson)),
          );
          if (eligible) expect(t).toMatchObject({ kind: "family", familyId: eligible.id });
          else if (deck) expect(t).toMatchObject({ kind: "cards", deckId: deck.id });
          else expect(t).toMatchObject({ kind: "lesson", lessonId: n.introducedBy });
        }
      }
    }
  });
  test("the bass concept waits until the family can actually draw a line", () => {
    const f = families.find((f) => f.id === "fam.har.bass");
    if (!f) throw Error("Missing bass drill");
    const state = { card: "active" as const, skillId: "B02", state: undefined, states: new Map() };
    const before = at("U08.L02");
    const after = at("U08.L03");
    expect(familyStatus(f, { ...state, lessonStatus: before }).kind).toBe("not-yet");
    expect(practiseTarget(skill("B02"), ctx(before))).toMatchObject({ kind: "lesson" });
    expect(familyStatus(f, { ...state, lessonStatus: after }).kind).toBe("active");
    expect(practiseTarget(skill("B02"), ctx(after))).toMatchObject({
      kind: "family",
      familyId: f.id,
      focus: "B02",
    });
    // Foundation added `approach` (skill `B03/approach`, U08.L03) directly to `fam.mel.nct`.
    expect(practiseTarget(skill("B03"), ctx(after))).toMatchObject({
      kind: "family",
      familyId: "fam.mel.nct",
      focus: "B03",
    });
    expect(practiseTarget(skill("N08"), ctx(open))).toMatchObject({ familyId: "fam.rhy.read", focus: "N08" });
  });
  test("pulse leads to echo. A grid or mixed set can never replace a tap", () => {
    const echo = skill("E01");
    expect(practiseTarget(echo, ctx(at("U01.L01")))).toMatchObject({ familyId: "fam.rhy.pulse" });
    expect(practiseTarget(echo, ctx(open))).toMatchObject({ familyId: "fam.rhy.echo" });
    const other = ["fam.rhy.dictation", "fam.mix.rhythm"].map((cardId) => ({
      cardId,
      status: "active" as const,
    }));
    expect(practiseTarget(echo, { ...ctx(open), cards: other })).toMatchObject({ kind: "lesson" });
    expect(practiseTarget(skill("E14"), ctx(at("U01.L09")))).toMatchObject({ kind: "locked" });
    for (const status of ["deferred", "paused", "retired"] as const)
      expect(practiseTarget(echo, ctx(open, false, status))).toMatchObject({ kind: "lesson" });
  });
  test("guide-tone listening remains available in Quiet, singing waits for the mic", () => {
    const guide = families.find((f) => f.id === "fam.jzz.guide");
    if (!guide) throw Error("Missing guide-tone drill");
    const paused = {
      card: "paused" as const,
      state: undefined,
      states: new Map(),
      lessonStatus: open,
      quiet: true,
    };
    expect(familyStatus(guide, paused).kind).toBe("listening");
    expect(familyStatus(guide, { ...paused, production: true }).kind).toBe("waiting-mic");
    expect(practiseTarget(skill("J07"), ctx(open, true, "paused"))).toMatchObject({ familyId: guide.id });
    expect(practiseTarget(skill("V06"), ctx(open, true, "paused")).kind).toBe("lesson");
    expect(practiseTarget(skill("J07"), ctx(open, true))).toMatchObject({ familyId: "fam.jzz.guide" });
    expect(practiseTarget(skill("V06"), ctx(open, true)).kind).toBe("lesson");
    expect(practiseTarget(skill("V06"), ctx(open, false))).toMatchObject({ familyId: "fam.jzz.guide" });
  });
  test("the ledger only promises singing after singing evidence", () => {
    for (const claim of candos.filter((c) => /\bsing\b/i.test(c.statement)))
      expect(claim.skills.some((id) => skill(id).category === "voice")).toBe(true);
    expect(candos.find((c) => c.id === "cd.write.minor-scale")?.statement).toContain("natural minor");
  });
});

describe("unscheduled cards", () => {
  test("a leaf practises only its own open cards while Practice keeps the whole deck", () => {
    const bass = skill("N04");
    const treble = skill("N02");
    const waves = skill("D02");
    expect(decksOf(waves, ctx(at("A1.L01")))).toHaveLength(0);
    expect(practiseTarget(waves, ctx(at("A1.L02")))).toMatchObject({
      kind: "cards",
      deckId: "deck.snd.controls",
    });
    const deck = decksOf(bass, ctx(open)).find((d) => d.id === "deck.pit.staff-names");
    if (!deck) throw Error("No bass reading cards");
    expect(decksOf(treble, ctx(open))).toContain(deck);
    expect(practiceCards(deck, (id) => id === "U02.L04", bass.id)).toHaveLength(0);
    const low = practiceCards(deck, () => true, bass.id);
    const high = practiceCards(deck, () => true, treble.id);
    expect(low.length).toBeGreaterThan(0);
    expect(high.length).toBeGreaterThan(0);
    expect(low.every((id) => id.startsWith("fact.staff.bass."))).toBe(true);
    expect(high.every((id) => id.startsWith("fact.staff.treble."))).toBe(true);
    expect(new Set([...low, ...high])).toEqual(new Set(practiceCards(deck, () => true)));
  });
  test("a topic has its own link even when there is also a drill on the same skill", () => {
    const rhythm = skill("R18");
    const topics = (lesson: string) => decksOf(rhythm, ctx(at(lesson))).map((d) => d.id);
    expect(topics("R2.L01")).toEqual([]);
    expect(topics("R3.L01")).toEqual(["deck.rhy.euclid"]);
    expect(topics("R3.L02")).toEqual(["deck.rhy.euclid", "deck.rhy.clave"]);
    expect(practiseTarget(skill("N09"), ctx(open))).toMatchObject({
      kind: "family",
      familyId: "fam.rhy.read",
      focus: "N09",
    });
    expect(decksOf(skill("N09"), ctx(open)).map((d) => d.id)).toContain("deck.rhy.divisions");
    expect(practiseTarget(skill("C09"), ctx(open))).toMatchObject({
      kind: "family",
      familyId: "fam.chd.spell",
      focus: "C09",
    });
    expect(decksOf(skill("C09"), ctx(open)).map((d) => d.id)).toContain("deck.chd.suspensions");
  });
  test("each card waits for its own lesson, including later gates inside an open deck", () => {
    for (const d of decks) {
      const completed = new Set<string>();
      expect(practiceCards(d, () => false)).toEqual([]);
      for (const lesson of lessons) {
        completed.add(lesson);
        if (lesson !== d.unlock.lesson && !d.cards.some((c) => c.gate === lesson)) continue;
        const offered = practiceCards(d, (l) => completed.has(l));
        expect(offered).toEqual(
          d.cards.filter((c) => completed.has(c.gate ?? d.unlock.lesson)).map((c) => c.id),
        );
      }
    }
  });
  test("a visit covers a deck in short sets without repeating or mutating the content", () => {
    for (const deck of decks) {
      const ids = deck.cards.map((c) => String(c.id));
      const original = [...ids];
      const groups = cardSets(ids, () => 0.25);
      expect(ids).toEqual(original);
      expect(groups.every((g) => g.length > 0 && g.length <= 5)).toBe(true);
      expect(groups.flat().sort()).toEqual([...original].sort());
      if (ids.length > 1) expect(groups.flat()).not.toEqual(cardSets(ids, () => 0.99).flat());
    }
  });
});
