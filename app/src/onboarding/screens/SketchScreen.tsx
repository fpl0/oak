// `onb.sketch` (ux §8, contracts §2.3 U00.L01): "Make it yours: change anything in the melody, then save." Saves
// Sketch 001 to the sketchbook (origin: U00.L01's Make). Saving is never blocked; a loop that stopped making
// sound is pointed out, not refused.
import type { SketchCreate } from "@oak/api";
import type { LintResult } from "@oak/content-kit";
import { type EvalOutcome, editorId } from "@oak/strudel";
import { Save } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { lintInBrowser } from "../../lib/grader-client.ts";
import { useSketch, useSketchAddVersion, useSketchCreate } from "../../lib/queries.ts";
import { BackToBack } from "../../studio/variation/BackToBack.tsx";
import { Button } from "../../ui/kit/Button.tsx";
import { Kbd } from "../../ui/kit/basics.tsx";
import { Callout } from "../../ui/kit/Controls.tsx";
import { toast } from "../../ui/kit/Toast.tsx";
import { PartActions, type PartBack, PartFrame, StatusSlot } from "../../voice/parts/common.tsx";
import { useWorkbenchServices, Workbench } from "../../workbench/index.ts";
import { LOOP_BPM, melodyRange, playerName, secondGroup, sketchComparison } from "../loop.ts";
import { LOOP_LESSON_CTX, ONBOARDING_LINT, U00_LINT } from "../services.ts";

export const SKETCH_TITLE = "Sketch 001";

interface SketchProps {
  back?: PartBack | null;
  code: string;
  sketchId: string | null;
  /**
   * The learner's version already ran and was heard (the edit and reaction screens play exactly this code). It
   * counts as the successful Run a saved sketch needs to make the day a qualifying one (contracts §7.8, qualifying day (b)):
   * without it, saving straight away left the onboarding day off the week strip.
   */
  heard?: boolean;
  onCode(code: string): void;
  onSaved(sketchId: string): void;
}

export function SketchScreen(props: SketchProps) {
  return props.sketchId ? <SavedSketch {...props} sketchId={props.sketchId} /> : <SketchEditor {...props} />;
}

// Back from the coda should reopen the learner's whole tune, including any edits after the first number.
function SavedSketch(props: SketchProps & { sketchId: string }) {
  const { data, isPending } = useSketch(props.sketchId);
  if (isPending) return <p role="status">Opening your sketch…</p>;
  const saved = data?.versions.find((v) => v.version === data.currentVersion)?.code;
  const code = saved && melodyRange(saved) ? saved : props.code;
  return <SketchEditor {...props} code={code} heard={props.heard === true && props.code === code} />;
}

function SketchEditor({ code: initial, sketchId, heard, onSaved, onCode, back }: SketchProps) {
  const { oak } = useWorkbenchServices();
  const [code, setCode] = useState(initial);
  const [played, setPlayed] = useState(heard ? initial : null);
  const ranOk = code === played;
  const span = ranOk ? sketchComparison(initial, code) : null;
  const second = secondGroup(code);
  const secondIsStarter = second && code.slice(second.from, second.to).trim() === "0 ~ ~ 2";
  useEffect(() => onCode(code), [code, onCode]);
  const [silent, setSilent] = useState(false);
  const [saveError, setSaveError] = useState<{ text: string; n: number } | null>(null);
  const ro = useRef<true | { editable: { from: number; to: number }[] } | null>(null);
  if (ro.current === null) {
    const r = melodyRange(initial);
    ro.current = r ? { editable: [r] } : true;
  }
  const create = useSketchCreate();
  const addVersion = useSketchAddVersion();
  const mod = typeof navigator !== "undefined" && /Mac/.test(navigator.platform) ? "⌘" : "Ctrl";
  const selectMelody = () => {
    const h = oak.editors.get(editorId("onb-sketch", 0));
    if (!h) return;
    const second = secondGroup(h.getCode());
    if (!second) return;
    h.focusRanges([second]);
    h.view.focus();
  };

  const onEvaluated = (o: EvalOutcome) => {
    if (!o.ok) return;
    setPlayed(o.code);
    setSilent(o.diagnostics.some((d) => d.id === "eval.silent"));
  };

  const save = async () => {
    setSaveError(null);
    let lint: LintResult | null = null;
    try {
      lint = await lintInBrowser(code, U00_LINT);
    } catch {
      lint = null;
    }
    const version = {
      code,
      bpm: LOOP_BPM,
      meter: "4/4" as const,
      key: { tonic: "C" as const, mode: "major" as const },
      analysis: null,
      note: null,
      tutorAssisted: false,
      band: null,
      flags: { lockedTools: [], previewTools: lint ? [...lint.locked] : [] },
      ranOk,
    } satisfies Omit<SketchCreate, "title" | "originKind" | "originId" | "sessionId">;
    try {
      const saved = sketchId
        ? await addVersion.mutateAsync({ params: { id: sketchId }, body: { sessionId: null, ...version } })
        : await create.mutateAsync({
            body: {
              title: SKETCH_TITLE,
              originKind: "lesson-make",
              originId: "U00.L01",
              sessionId: null,
              ...version,
            },
          });
      // No toast: the coda says where it is, and a toast would sit over the footer's primary.
      onSaved(saved.sketch.id);
    } catch (e) {
      const text = e instanceof Error ? e.message : "Oak couldn't reach its server.";
      toast.error("The sketch wasn't saved", text);
      setSaveError((p) => ({ text, n: (p?.n ?? 0) + 1 }));
    }
  };

  const pending = create.isPending || addVersion.isPending;
  return (
    <PartFrame
      testId="screen-sketch"
      context="onboarding"
      title={SKETCH_TITLE}
      instruction={`Keep your ending or change more of the tune. Save your version as ${SKETCH_TITLE}.`}
      lead={
        <>
          {second ? (
            <>
              In <code>mel</code>, <code>{"<…>"}</code> plays one group per bar. Inside each <code>[…]</code>,
              the notes and rests share that time. A <code>~</code> leaves a gap.{" "}
              <Button size="sm" variant="link" data-testid="select-melody" onClick={selectMelody}>
                Select the second group
              </Button>{" "}
              {secondIsStarter ? (
                <>
                  and type <code>0 ~ 2 ~</code> to move the second note from beat 4 to beat 3.
                </>
              ) : (
                <>to try another rhythm.</>
              )}{" "}
            </>
          ) : (
            <>
              Try moving a note into a rest marked <code>~</code>.{" "}
            </>
          )}
          Use Play and Stop. To hear an edit while the band plays, press <Kbd>{mod}</Kbd> <Kbd>Enter</Kbd>.
        </>
      }
    >
      <Workbench
        id="onb-sketch"
        code={code}
        lessonCtx={LOOP_LESSON_CTX}
        lint={ONBOARDING_LINT}
        unit="U00"
        views={["roll"]}
        variant="compact"
        transport="first"
        playText
        trackLabel={playerName}
        roll={{ color: "part", labels: "none" }}
        lenses={null}
        readOnly={ro.current}
        onChange={setCode}
        onEvaluated={onEvaluated}
      />
      {span && (
        <div className="flex flex-wrap items-center gap-2">
          <BackToBack
            items={[initial, code].map((version, i) => ({
              ...span,
              id: String(i),
              label: i === 0 ? "before" : "after",
              code: version,
              meter: "4/4",
              context: { lessonCtx: LOOP_LESSON_CTX, lint: ONBOARDING_LINT, band: null },
            }))}
            playLabel={
              span.bars === 1
                ? `Hear bar ${span.fromBar + 1} before and after`
                : `Hear bars ${span.fromBar + 1}–${span.fromBar + span.bars} before and after`
            }
          />
          <span className="text-sm text-text-2">
            {span.fromBar === 1 &&
            span.bars === 1 &&
            second &&
            code.slice(second.from, second.to).trim() === "0 ~ 2 ~" &&
            initial.includes("[0 ~ ~ 2]")
              ? "Which version leaves a gap at the end?"
              : "Which version would you keep?"}
          </span>
        </div>
      )}
      <StatusSlot>
        {ranOk && silent && (
          <Callout tone="attention" title="The loop runs, but it plays no notes">
            Save the silence if you want to keep it. Press {mod}+Z to undo the last change.
          </Callout>
        )}
        {saveError && (
          <Callout tone="issue" title="The sketch wasn't saved">
            {saveError.text}
          </Callout>
        )}
        {!ranOk && !saveError && (
          <p className="text-sm text-text-3">Press Play to hear your version before saving.</p>
        )}
      </StatusSlot>
      <PartActions
        context="onboarding"
        back={back}
        resultKey={saveError ? `save-error-${saveError.n}` : null}
        onRetry={saveError ? () => void save() : null}
        retryDisabled={pending}
        onContinue={null}
        testId="sketch-actions"
        action={
          saveError ? null : (
            <Button
              variant="primary"
              onClick={() => void save()}
              loading={pending}
              icon={<Save aria-hidden className="size-4" />}
              data-testid="sketch-save"
            >
              {sketchId ? `Save ${SKETCH_TITLE} again` : `Save as ${SKETCH_TITLE}`}
            </Button>
          )
        }
      />
    </PartFrame>
  );
}
