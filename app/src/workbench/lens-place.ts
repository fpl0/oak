// Where a switch has an effect. Roll and Staff share most labels, but a lead sheet belongs to the staff,
// and a number of overlays are drawn only on the roll. A remembered preference must never force a tab change.
import type { WorkbenchModel } from "./model.ts";
import type { ViewLayout, ViewTab } from "./views.ts";

const ROLL_ONLY = new Set([
  "function",
  "chord-tones",
  "range",
  "bassRoles",
  "blueNotes",
  "keyPlan",
  "beatGrid",
  "tensions",
  "voicings",
  "chordScales",
  "clave",
  "polyLanes",
  "microtiming",
  "density",
]);
const PITCH_LABELS = new Set(["degrees", "solfege", "noteNames"]);

export function lensView(id: string, rollFixed: boolean, lead: boolean) {
  if (id === "lead" || (rollFixed && PITCH_LABELS.has(id))) return "staff";
  // A lead sheet always includes chord symbols, even with the Roll's Chords switch off.
  if (ROLL_ONLY.has(id) || (lead && id === "chordSymbols")) return "roll";
  return null;
}

export function lensTab(view: "roll" | "staff" | null, layout: ViewLayout, current: ViewTab): ViewTab {
  return view && layout === "tabs" && current !== "both" ? view : current;
}

/** Give one useful next move when a saved setting has nothing to mark in the current music. */
export function lensHelp(id: string, model: WorkbenchModel | null, rollFixed: boolean): string | null {
  if (!model) return null;
  if (PITCH_LABELS.has(id)) {
    if (!model.events.some((e) => e.midi !== null))
      return "Add pitched notes to see labels. Drum hits have no pitch names.";
    if (id !== "noteNames" && !model.key) return "Choose a key so each pitch has a place in the scale.";
    if (rollFixed)
      return "Roll labels are fixed. Choose Auto under Settings → Learning → Roll labels to follow these switches.";
  }
  switch (id) {
    case "sections":
      return model.lines?.sections.length || model.lines?.problem
        ? null
        : "No sections yet. Use arrange() to put two patterns in order. Form map shows an example.";
    case "bassRoles":
      return model.lines?.bassMarks.size
        ? null
        : "No bass roles to mark. Try a bass line under a chord progression.";
    case "blueNotes":
      if (!model.key) return "Choose a key to find blue notes in a line.";
      return model.lines?.blue.size
        ? null
        : "No blue notes in a single line yet. Try a lowered 3rd, 5th or 7th.";
    case "function":
    case "romanNumerals":
    case "chordSymbols":
      if (!model.harmony?.regions.length) return "No chords found. Try playing C, E and G together.";
      if (id === "function" && !model.harmony.regions.some((r) => r.fn))
        return "Choose a key and play chords from that key to see their functions.";
      if (id === "romanNumerals" && !model.harmony.regions.some((r) => r.rn))
        return "Choose a key and play chords from that key to see their numerals.";
      return null;
    default:
      return null;
  }
}

/** Reveal the result of an explicit click or shortcut if it opens outside the viewport. Keep keyboard focus
 * on the control. Showing the heading works even for a panel much taller than the window. */
export function revealLens(root: HTMLElement, id: string, view: "roll" | "staff" | null) {
  const panel: Record<string, string> = {
    key: ".oak-key-panel",
    circle: ".oak-circle",
    chart: ".oak-chart-panel",
    form: ".oak-form-map",
    scope: ".oak-scope",
    spectrum: ".oak-scope",
    registers: ".oak-scope",
  };
  const selector = view ? `.oak-${view}` : panel[id];
  if (!selector) return;
  const target = root.querySelector<HTMLElement>(selector);
  if (!target) return;
  const rect = target.getBoundingClientRect();
  const preview = view === "staff" ? 180 : Math.min(rect.height, 120);
  const controls = root.querySelector<HTMLElement>(".studio-playback");
  const top = controls?.getBoundingClientRect().bottom ?? 0;
  if (rect.top >= top && rect.top + preview <= window.innerHeight) return;
  if (controls && view && rect.top - root.getBoundingClientRect().top + preview < window.innerHeight - 72) {
    root.scrollIntoView({ block: "start", inline: "nearest" });
    return;
  }
  // If the player and the start of the new view fit together, leave Play in reach. Staff engraving
  // is asynchronous, so reserve room for its first system even if only the header has appeared.
  if (view) {
    for (const selector of [".oak-wb-editor", ".oak-transport"]) {
      const anchor = root.querySelector<HTMLElement>(selector);
      if (!anchor) continue;
      const gap = rect.top - anchor.getBoundingClientRect().top;
      if (gap > 0 && gap + 215 < window.innerHeight - 72) {
        anchor.scrollIntoView({ block: "start", inline: "nearest" });
        return;
      }
    }
  }
  const heading = target.querySelector<HTMLElement>(".oak-view-head, .oak-wb-panel-title") ?? target;
  heading.scrollIntoView({ block: "center", inline: "nearest" });
}
