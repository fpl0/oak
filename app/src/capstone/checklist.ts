// The living Requirements checklist (ux §2.3, contracts §6.5–§6.6): one row per rubric rule of the brief, driven
// by the deterministic rubric. Required rules are met or open; suggestions are never a failure (an open
// suggestion is an unticked line, not a cross). Going past the brief earns a note, never a failure. Pure.
import { type GradeResult, R, type RubricRule } from "@oak/content-kit";
import { demoPartIssue, selectTrack } from "@oak/grader";
import type { BarAnchor } from "./anchors.ts";
import type { CheckOutcome } from "./engine.ts";

export type RowState = "met" | "open" | "unchecked";

export interface ChecklistRow {
  id: string;
  label: string;
  required: boolean;
  state: RowState;
  /** The rubric's own detail line for an open rule ("1 bars; the brief asks for 4–8"). */
  detail: string | null;
  anchor: BarAnchor | null;
  /** This session works towards the rule (`CapstoneSessionDef.focusRules`). */
  focus: boolean;
  /**
   * The session names its rules and this open one is not among them: it belongs to a later session (CF-A.S1 shows
   * "At least 4 devices" with its count, marked "a later session", never as a failure of today's draft).
   */
  later: boolean;
}

export function checklistOf(
  rules: readonly RubricRule[],
  result: GradeResult | null,
  anchors: Readonly<Record<string, BarAnchor | null>> = {},
  focusRules: readonly string[] = [],
  /** The session that releases the piece has no "later": every rule is due. */
  lastSession = false,
  earlier: readonly string[] = [],
): ChecklistRow[] {
  const byId = new Map((result?.rubric ?? []).map((r) => [r.ruleId, r] as const));
  const usable = result?.status === "pass" || result?.status === "fail";
  // A brief can set minDurationSec outside its rubric. The grader adds this requirement
  // to the check, so both the visible count and the release gate must include it unless
  // an explicit required duration-sec rule already covers it.
  const duration = byId.get("min-duration");
  const requirements: Pick<RubricRule, "id" | "label" | "required">[] = [...rules];
  const coveredDuration =
    duration !== undefined &&
    rules.some(
      (r) =>
        r.id === duration.ruleId ||
        (r.required &&
          r.rule === "duration-sec" &&
          (duration.target !== undefined
            ? r.min >= duration.target
            : duration.ok || byId.get(r.id)?.ok === false)),
    );
  if (duration?.required && !coveredDuration) {
    requirements.push({
      id: duration.ruleId,
      label: String(duration.diag?.params.label ?? "Minimum playing time"),
      required: true,
    });
  }
  return requirements.map((rule) => {
    const r = usable ? byId.get(rule.id) : undefined;
    const state: RowState = r === undefined ? "unchecked" : r.ok ? "met" : "open";
    const detail =
      state === "open" && typeof r?.diag?.params.detail === "string" ? r.diag.params.detail : null;
    return {
      id: rule.id,
      label: rule.label,
      required: rule.required,
      state,
      detail,
      anchor: state === "open" ? (anchors[rule.id] ?? null) : null,
      focus: focusRules.includes(rule.id),
      later:
        rule.required &&
        !lastSession &&
        focusRules.length > 0 &&
        !focusRules.includes(rule.id) &&
        !earlier.includes(rule.id) &&
        state !== "met",
    };
  });
}

export interface Readiness {
  /** Every required rule is met on a check of the code now in the editor. */
  ready: boolean;
  met: number;
  required: number;
  practice?: { met: boolean; message: string; lead: string; note?: string };
}

/** C3.S1 should hear the bass and changes even before there is a melody to grade. */
export function backingPractice(outcome: Pick<CheckOutcome, "n" | "code"> | null) {
  const issue = outcome?.n ? demoPartIssue(outcome.n, outcome.code, "backing") : null;
  const met = Boolean(outcome?.n && !issue);
  return {
    met,
    lead: met ? "Backing heard." : "Bass and chords.",
    message: issue
      ? `${issue.detail}.`
      : met
        ? "Play the last bar of the verse into the chorus. Which chord or bass note tells you the chorus has arrived?"
        : "Give the verse and chorus bass and chords. The tune comes next session.",
  };
}

/** A shorter section playing the same loop is still the same idea. Compare
 * attacks, pitches and holds at the same place in the loop, ignoring mix edits. */
function repeatsTune(a: string[], b: string[]) {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return long.every((bar, i) => bar === short[i % short.length]);
}

/** Session three invites a tune and an answer. Keep instrumental releases
 * open and let the player choose where to leave space in each phrase. */
export function melodyPractice(outcome: Pick<CheckOutcome, "n" | "form"> | null) {
  const sections = outcome?.form?.kind === "sections" ? outcome.form.sections : [];
  const notes = outcome?.n
    ? selectTrack(outcome.n, "@melody").filter(
        (event) =>
          event.midi !== null && !event.drum && event.gain > 0 && (event.clipDur ?? event.dur)[0] > 0,
      )
    : [];
  const phrases = sections.flatMap(({ label, startBar, bars }) => {
    if (!["verse", "chorus", "bridge"].includes(label)) return [];
    const pattern = Array.from({ length: bars }, () => "");
    const attacks = new Set<number>();
    for (const note of notes) {
      const bar = R.floor(note.onset) - startBar;
      if (bar < 0 || bar >= bars) continue;
      // 24 ticks to a beat keeps the usual swung, straight and triplet
      // positions. A chord struck once is still a single attack.
      const tick = Math.round((R.toNum(note.onset) - startBar) * 96);
      const hold = Math.round(R.toNum(note.clipDur ?? note.dur) * 96);
      attacks.add(tick);
      pattern[bar] += `${note.midi}@${tick % 96}/${hold} `;
    }
    return attacks.size >= 2 ? [{ label, startBar, pattern }] : [];
  });
  const note = "This practice step is optional for release.";
  const tryTune = (message: string) => ({ met: false, lead: "Try a tune.", note, message });
  if (outcome?.form && !sections.length)
    return tryTune(
      "Give your arranged parts the same verse, chorus and bridge plan so Oak can compare them.",
    );
  const hooks = phrases.filter((p) => p.label !== "bridge");
  if (!hooks.length)
    return tryTune(
      "Play two or more notes on a line named melody in a chorus or verse. Leave room for an answer.",
    );
  const bridges = phrases.filter((p) => p.label === "bridge");
  if (!bridges.length)
    return tryTune(
      "Answer the tune in the bridge with at least two notes. Keep the rhythm and change where it lands, or try a new rhythm.",
    );
  let repeated = "";
  for (const bridge of bridges) {
    // Prefer the section leading into this bridge. A later key lift alone
    // shouldn't turn a copied bridge into an answer.
    const hook = hooks.findLast((h) => h.startBar < bridge.startBar) ?? hooks[0];
    if (!hook) continue;
    if (repeatsTune(hook.pattern, bridge.pattern)) {
      repeated ||= `The bridge at bar ${bridge.startBar + 1} repeats the ${hook.label} tune from bar ${hook.startBar + 1}.`;
      continue;
    }
    return {
      met: true,
      lead: "Tune heard.",
      note,
      message: `Play the ${hook.label} from bar ${hook.startBar + 1} and the bridge from bar ${bridge.startBar + 1}. What makes the answer sound different?`,
    };
  }
  return {
    met: false,
    lead: "Same tune.",
    note,
    message: `${repeated} Change a pitch or move a note. Which version makes you want to hear the return?`,
  };
}

export function readiness(rows: readonly ChecklistRow[]): Readiness {
  const req = rows.filter((r) => r.required);
  const met = req.filter((r) => r.state === "met").length;
  return { ready: req.length > 0 && met === req.length, met, required: req.length };
}

/** A multi-session brief can have a smaller musical goal for the current draft.
 * This only guides practice. Release always checks the complete piece. */
export function sessionReadiness(
  rows: readonly ChecklistRow[],
  lastSession: boolean,
  practice?: Readiness["practice"],
): Readiness | null {
  if (lastSession) return null;
  const now = readiness(rows.filter((r) => r.focus));
  if (practice)
    return {
      ready: now.ready && practice.met,
      met: now.met + Number(practice.met),
      required: now.required + 1,
      practice,
    };
  return now.required > 0 && now.required < readiness(rows).required ? now : null;
}

export interface PieceFacts {
  bars: number;
  /** Learner tracks with at least one event. */
  tracks: number;
  bpm: number | null;
}

/**
 * Notes for going past the brief (contracts §6.5 rule 3): more bars, more tracks or more distinct pitches than
 * asked. Never a failure; only said when the required rules are met.
 */
export function beyondBrief(
  rules: readonly RubricRule[],
  result: GradeResult | null,
  piece: PieceFacts,
): string[] {
  if (result?.status !== "pass") return [];
  const notes: string[] = [];
  for (const rule of rules) {
    if (rule.rule === "bars" && rule.min !== undefined && rule.max === undefined && piece.bars > rule.min)
      notes.push(`${piece.bars} bars, where the brief asks for at least ${rule.min}.`);
    if (
      rule.rule === "bars" &&
      rule.min !== undefined &&
      rule.max !== undefined &&
      rule.min !== rule.max &&
      piece.bars === rule.max &&
      rule.max > rule.min
    )
      notes.push(`The full ${piece.bars} bars the brief allows.`);
    if (rule.rule === "tracks") {
      // Several drum lines can fulfil a single drums role. A role checklist
      // doesn't ask for a line count. Only celebrate extra qualifying lines
      // when the rubric actually checked how many there were.
      const roles = rule.roles?.filter((role) => role !== "all") ?? [];
      const row = result.rubric?.find((x) => x.ruleId === rule.id);
      if (roles.length > 1 || !row?.ok || row.value === undefined || row.value <= rule.min) continue;
      const role = roles[0];
      const lines = role
        ? { drums: "drum lines", bass: "bass lines", chords: "chord lines", melody: "melody lines" }[role]
        : "parts";
      notes.push(`${row.value} ${lines}, where the brief asks for at least ${rule.min}.`);
    }
    if (rule.rule === "distinct-pitches") {
      const r = result.rubric?.find((x) => x.ruleId === rule.id);
      if (r?.value !== undefined && r.value > rule.min)
        notes.push(
          `${r.value} different notes in the ${String(rule.track).replace(/^@/, "")}, where the brief asks for ${rule.min}.`,
        );
    }
  }
  return notes;
}

/** Splits a label written with backticks into text and inline-code runs, for rendering. */
export function labelRuns(label: string): { code: boolean; text: string }[] {
  return label
    .split("`")
    .map((text, i) => ({ code: i % 2 === 1, text }))
    .filter((r) => r.text.length > 0);
}
