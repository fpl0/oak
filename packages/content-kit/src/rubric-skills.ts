import type { SkillId } from "./ids.ts";
import type { AnalysisSummary, GradeResult, RubricRule } from "./schema/index.ts";

type Row = NonNullable<GradeResult["rubric"]>[number];

// Each device and effect is a choice. A passing count never establishes
// that the player used every alternative, nor is an omitted choice a miss.
const DEVICES: Record<string, SkillId> = {
  "secondary dominant": "H12",
  "borrowed chord": "H13",
  modulation: "H14",
  suspension: "M05",
  "syncopated bass": "B04",
  "modal colour/mixolydian": "S12",
  "modal colour/dorian": "S12",
  "modal colour/lydian": "S13",
  "modal colour/phrygian": "S13",
  "modal colour/flat-seven": "H11",
  "tritone sub": "J13",
  backdoor: "J13",
};
const CONTROLS: Record<string, SkillId> = {
  lpenv: "D03",
  roomsize: "D05",
  delaytime: "D05",
  distort: "D06",
  crush: "D06",
  vib: "D07",
  phaserrate: "D07",
  tremolosync: "D07",
  lprate: "D07",
  fmi: "D07",
};

/** The skill behind this particular choice, shared by the Oak and album tags.
 * The caller still decides whether the rule is met and in scope. */
export function ruleMeasuresSkill(
  rule: RubricRule,
  row: Row,
  skill: string,
  analysis?: AnalysisSummary | null,
) {
  const hits = row.diag?.params.matches;
  const names = typeof hits === "string" ? hits.split(",") : [];
  if (rule.rule === "device-count") {
    // JC4 asks for three of four reharmonization devices. Every solution
    // must use at least one of the tritone sub and the backdoor (J13).
    if (skill === "J14") return true;
    if (!row.ok) return false;
    if (skill === "J13" && !names.length)
      return rule.min > rule.devices.filter((d) => DEVICES[d] !== skill).length;
    // Older clients sent the song analysis, before rubric hits were attached.
    // Never use it to identify JC4 substitutions already in the original chart.
    const detected = names.length ? names : (analysis?.deviceList?.map((d) => d.device) ?? []);
    return detected.some(
      (d) => DEVICES[d] === skill && rule.devices.some((name) => d === name || d.startsWith(`${name}/`)),
    );
  }
  if (rule.rule === "custom" && rule.fn === "control-set" && Array.isArray(rule.params?.anyOf))
    return row.ok && names.some((name) => CONTROLS[name] === skill);
  return true;
}
