// Look up only what is in the editor. The shared lint recognises mini notation, names, aliases,
// nested calls and source ranges, including the distinction between s("…") and .s("…").
import type { CodeRange, ToolEntry, UnlockableId } from "@oak/api";
import { toolsUsed } from "@oak/grader";
import { BookOpen, ChevronDown, CodeXml, Headphones, Play, RotateCcw } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Button } from "../ui/kit/Button.tsx";
import type { WorkbenchEditor } from "../workbench/Workbench.tsx";
import { editRegions } from "./EditRegions.tsx";
import { InlineMd } from "./frame.tsx";

interface Token {
  key: string;
  entry: ToolEntry;
  name: string;
  ranges: CodeRange[];
}

const WORDS: Record<string, string> = {
  "tb.mini.seq": "spaces",
  "tb.mini.repeat": "*",
  "tb.mini.sub": "[ ]",
  "tb.mini.elongate": "@",
  "tb.mini.hold": "_",
  "tb.mini.replicate": "!",
  "tb.mini.alt": "< >",
  "tb.mini.stack": ",",
  "tb.mini.range": "..",
  "tb.mini.rest": "~",
  "tb.mini.maybe": "?",
};

// The first two lessons play a whole band before the learner has studied scales or metre.
const FIRST_LOOP: Readonly<Record<string, string>> = {
  "tb.setcpm":
    "This sets the speed. The first number tells you how many beats fit in a minute. Here four beats make one turn.",
  "tb.n":
    "Each number picks a note. Start counting at 0. Higher numbers play higher notes. Try tracing the numbers with your hand as the piano plays.",
  "tb.scale":
    "This gives the numbers their pitches. In `C4:major`, 0 plays middle C and 7 plays the next C up.",
  "tb.mini.alt":
    "The groups inside `< >` take turns. Listen for the next group when the four beats start again.",
  "tb.mini.sub":
    "Square brackets group sounds into one slot. A group can fill a whole turn inside `< >`, or share a single beat with two quick sounds.",
  "tb.mini.seq":
    "Spaces split the available time equally. Count the words in one group and tap once for each.",
  "tb.mini.rest": "The `~` takes up time without starting a sound. Keep tapping through that space.",
  "tb.s.pitched": "This chooses who plays the notes. Listen for that instrument in the band.",
};

// Experiments are for free exploration. A graded answer never gets a worked example from the guide.
const EXPERIMENT: Record<string, string> = {
  "tb.setcpm": "Lower the first number and run again. Can you tap the same rhythm at the new speed?",
  "tb.s": "Swap two sounds in the quotes. Keep tapping while you listen for the switch.",
  "tb.mini.rest": "Replace one sound with `~`. Keep tapping through the gap.",
  "tb.mini.repeat": "Double the number after `*`. Which part speeds up? Keep counting the same beat.",
  "tb.mini.sub": "Add one more sound inside the brackets. Listen for where the next beat starts.",
  "tb.gain": "Turn one part down. Can you hear another part more clearly?",
  "tb.n": "Raise a single number by one. Sing the old phrase, then play the change.",
  "tb.note": "Change one pitch. Sing the line before you play it again.",
  "tb.s.pitched": "Try another instrument you know. Listen for how each note starts and fades.",
  "tb.scale": "Change only the root. Can you still sing the shape of the melody?",
  "tb.mini.alt": "Listen for two full turns. Which sound changes when beat one comes back?",
  "tb.mini.elongate": "Change the number after `@`. Listen for the next note moving in time.",
};

export function patternTokens(
  code: string,
  toolbox: readonly ToolEntry[],
  unlocked: ReadonlySet<UnlockableId>,
  preview = false,
): Token[] {
  const available = new Map(
    toolbox
      .filter((t) => unlocked.has(t.id) || (preview && t.preview?.includes("U00.L01")))
      .map((t) => [t.id as string, t]),
  );
  const tokens = new Map<string, Token>();
  for (const { id, range } of toolsUsed(code, toolbox)) {
    const entry = available.get(id);
    if (!entry?.catalog.meaning) continue;
    const raw = code.slice(range.from, range.to);
    const source = raw.trim();
    if (!source) continue;
    const from = range.from + raw.indexOf(source);
    const to = from + source.length;
    const shown = id === "tb.label" ? `${source}:` : code[from - 1] === "." ? `.${source}` : source;
    const name = WORDS[id] ?? (shown.length > 22 ? entry.catalog.signature : shown);
    // Several spellings can share a catalog entry (part labels, note names and
    // aliases). Selecting "bass:" must not flash "drums:" as well.
    const key = `${id}:${name}`;
    let token = tokens.get(key);
    if (!token) {
      token = { key, entry, name, ranges: [] };
      tokens.set(key, token);
    }
    const last = token.ranges.at(-1);
    if (last?.from !== from || last.to !== to) token.ranges.push({ from, to });
  }
  return [...tokens.values()];
}

export function PatternGuide({
  editor,
  toolbox,
  unlocked,
  preview = false,
  starter,
  allowGuide,
}: {
  editor: WorkbenchEditor;
  toolbox: readonly ToolEntry[];
  unlocked: ReadonlySet<UnlockableId>;
  preview?: boolean;
  starter: string | null;
  allowGuide: boolean;
}) {
  const [expanded, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const open = expanded && allowGuide;
  const [selected, setSelected] = useState<string | null>(null);
  const id = useId();
  // Parsing is opt-in. The editor remains as fast while the guide is closed as a standalone Workbench.
  const tokens = useMemo(
    () => (open ? patternTokens(editor.code, toolbox, unlocked, preview) : []),
    [open, editor.code, toolbox, unlocked, preview],
  );
  const current = tokens.find((t) => t.key === selected) ?? tokens[0];
  const tryThis = current && starter && !editor.readOnly ? EXPERIMENT[current.entry.id] : null;
  const changed = starter !== null && starter !== editor.code;
  const replay = editor.playing && editor.unplayed && !editor.readOnly;
  const status = editor.readOnly
    ? "Read only"
    : editor.unplayed && !editor.playing
      ? "Play to hear your changes"
      : null;
  return (
    <div data-testid="pattern-guide" className="border-b border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <CodeXml aria-hidden className="size-4 text-accent" />
          <span className="font-medium">Strudel</span>
          {status && <span className="text-text-3">{status}</span>}
          {editRegions(editor)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {replay && (
            <Button
              size="sm"
              variant="primary"
              loading={editor.busy}
              data-testid="play-changes"
              icon={<Play aria-hidden className="size-3" />}
              onClick={editor.replay}
            >
              Play changes
            </Button>
          )}
          {starter !== null && (changed || saved !== null) && !editor.boxed && !editor.readOnly && (
            <Button
              size="sm"
              variant="ghost"
              disabled={editor.busy}
              icon={<RotateCcw aria-hidden className="size-3.5" />}
              onClick={() => {
                if (changed) {
                  setSaved(editor.code);
                  editor.setCode(starter);
                } else if (saved !== null) {
                  editor.setCode(saved);
                  setSaved(null);
                }
              }}
            >
              {changed ? "Restore starter" : "Bring back my edit"}
            </Button>
          )}
          {allowGuide && toolbox.length > 0 && (
            <button
              type="button"
              className="inline-flex min-h-7 items-center gap-1.5 rounded-control px-1.5 text-sm font-medium text-link hover:bg-control-hover"
              aria-expanded={open}
              aria-controls={id}
              onClick={() => setOpen((v) => !v)}
            >
              <BookOpen aria-hidden className="size-4" /> Read the code
              <ChevronDown aria-hidden className={open ? "size-3.5 rotate-180" : "size-3.5"} />
            </button>
          )}
        </div>
      </div>
      <div id={id} hidden={!open} className="px-4 pb-4 text-sm">
        {current ? (
          <>
            <fieldset
              className="mb-2 flex max-h-24 min-w-0 flex-wrap gap-1.5 overflow-auto"
              aria-label="In this pattern"
            >
              {tokens.map((t) => (
                <button
                  type="button"
                  key={t.key}
                  onClick={() => {
                    setSelected(t.key);
                    editor.flash(t.ranges);
                  }}
                  aria-pressed={t === current}
                  data-tool={t.entry.id}
                  className="min-h-7 max-w-full rounded-control border border-border bg-surface-2 px-2 font-mono hover:bg-control-hover aria-pressed:border-accent aria-pressed:bg-lane-in aria-pressed:text-accent [overflow-wrap:anywhere]"
                >
                  {t.name}
                </button>
              ))}
            </fieldset>
            <div aria-live="polite">
              <p className="max-w-[72ch] leading-relaxed" data-testid="pattern-meaning">
                <InlineMd text={(preview && FIRST_LOOP[current.entry.id]) || current.entry.catalog.meaning} />
              </p>
              {tryThis && (
                <p className="mt-2 flex max-w-[72ch] items-start gap-2 text-text-2">
                  <Headphones aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
                  <span>
                    <InlineMd text={tryThis} />
                  </span>
                </p>
              )}
            </div>
          </>
        ) : (
          open && (
            <p className="text-text-2">
              When you finish a pattern, you’ll see the tools you’ve learned here.
            </p>
          )
        )}
      </div>
    </div>
  );
}
