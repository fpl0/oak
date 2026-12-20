import type { SketchDetail } from "@oak/api";
import type { EditorHandle } from "@oak/strudel";
import { useMemo, useState } from "react";
import { bands } from "../../../content/bands/index.ts";
import { versionBandOf } from "../capstone/export.ts";
import { FinalListen, type PassageProps } from "../capstone/FinalListen.tsx";
import { type ListeningDecision, NOTE_LIMIT } from "../capstone/final-listen.ts";
import { blindOrder } from "../capstone/nudge.ts";
import { MAX_CAPSTONE_BARS } from "../capstone/piece.ts";
import { useCourseProgress } from "../lib/queries.ts";
import { appWorkbenchServices } from "../lib/workbench-services.ts";
import { MatchedCompare, type MatchedSide } from "../listen/MatchedCompare.tsx";
import { playbackLint } from "../session/playback.ts";
import { Button } from "../ui/kit/Button.tsx";
import { ServicesGate } from "../workbench/ServicesGate.tsx";
import { earlierScores, listeningPassage, type StudioScore, scoreStamp } from "./compare-passage.ts";
import { bandReached, versionLabel } from "./model.ts";
import { useBlankReading } from "./use-blank-reading.ts";

type Context = { sketch: SketchDetail; score: StudioScore; recoverBlank?: boolean } & (
  | { editor: EditorHandle | null; released?: never }
  | { released: number; editor?: never }
);

function setup(score: StudioScore, reached: (id: string) => boolean) {
  return versionBandOf(score.band, score.key, { bands, reached, capstone: null });
}

/** One notebook follows the sketch into the release dialog and the album. Nothing
 * typed here is included in the sketch, liner notes, tutor context or a grade. */
export function StudioFinalListen({ sketch, score, editor, released, recoverBlank = false }: Context) {
  const progress = useCourseProgress();
  if (score.band?.song || score.bars > MAX_CAPSTONE_BARS) return null;
  const stamp = scoreStamp(score);
  const reached = bandReached(progress.data);
  const source = () => {
    if (released === undefined) return editor && !editor.disposed ? editor.recordingSource() : null;
    return {
      code: score.code,
      lint: playbackLint(score),
      lessonCtx: {
        meter: score.meter,
        key: score.key,
        defaultBpm: score.bpm,
        loopBars: score.bars,
        pickupStart: score.pickupStart,
      },
      band: setup(score, reached),
    };
  };
  return (
    <FinalListen
      key={sketch.id}
      project={released === undefined ? "Studio" : "B-side"}
      sketchId={sketch.id}
      code={score.code}
      bars={score.bars}
      performance={{
        source,
        stamp,
        pickupStart: score.pickupStart,
        compare: (props) => (
          <Passage
            key={`${stamp}/${props.bar}`}
            {...props}
            sketch={sketch}
            score={score}
            before={released ?? Infinity}
            recoverBlank={recoverBlank}
            stamp={stamp}
            reached={reached}
          />
        ),
      }}
    />
  );
}

interface PassageContext extends PassageProps {
  sketch: SketchDetail;
  score: StudioScore;
  stamp: string;
  before: number;
  recoverBlank: boolean;
  reached(id: string): boolean;
}

const field =
  "min-w-0 max-w-full rounded-control border border-control-border bg-control px-2 py-1 text-text";

function Passage({
  bar,
  sketch,
  score,
  stamp,
  before,
  recoverBlank,
  reached,
  decisions,
  choose,
}: PassageContext) {
  const previous = useMemo(
    () => earlierScores(sketch.versions, score, before),
    [sketch.versions, stamp, before],
  );
  const [picked, setPicked] = useState(decisions[0]?.earlier);
  const selected = previous.find((v) => v.version === picked) ?? previous[0];
  const reading = useBlankReading(
    recoverBlank ? sketch.versions.find((v) => v.version === selected?.version) : null,
  );
  if (!selected)
    return (
      <p className="text-text-2">
        {before === Infinity
          ? "To compare two versions, play your sketch to save it, change one part and return to this bar."
          : "This is the first distinct version in this meter. Try a change in Studio to compare it by ear."}
      </p>
    );
  const earlier = reading ? { ...selected.score, bars: reading.bars } : selected.score;
  const passage = listeningPassage(score, earlier, bar);
  const version = selected.version;
  const side = (id: string, label: string, s: StudioScore, fromBar: number): MatchedSide => ({
    id,
    label,
    fromBar,
    code: s.code,
    key: s.key,
    band: setup(s, reached),
    meter: s.meter,
    defaultBpm: s.bpm,
    loopBars: s.bars,
    pickupStart: s.pickupStart,
    passageBars: passage?.bars ?? 0,
  });
  const currentLabel = before === Infinity ? "current draft" : "this release";
  return (
    <div className="space-y-2 rounded-control border border-border p-2" data-testid="marked-passage">
      <label className="flex flex-col gap-1">
        Compare with an earlier sketch version
        <select className={field} value={version} onChange={(e) => setPicked(Number(e.target.value))}>
          {previous.map((v) => (
            <option key={v.version} value={v.version}>
              {versionLabel(v)}
            </option>
          ))}
        </select>
      </label>
      {passage ? (
        <BlindListen
          key={version}
          seed={`${sketch.id}.${version}.${stamp}.${bar}`}
          sides={[
            side("earlier", `version ${version}`, earlier, passage.earlierFrom),
            side("current", currentLabel, score, passage.currentFrom),
          ]}
          title={passage.label}
          saved={decisions.find((d) => d.earlier === version)}
          choose={(decision) => choose(version, decision)}
        />
      ) : (
        <p>
          {!bar
            ? "These versions have different pickups. Mark bar 1 or later."
            : `Version ${version} ends before bar ${bar}. Mark an earlier bar or try another version.`}
        </p>
      )}
    </div>
  );
}

function BlindListen({
  sides,
  title,
  seed,
  saved,
  choose,
}: {
  sides: [MatchedSide, MatchedSide];
  title: string;
  seed: string;
  saved: ListeningDecision | undefined;
  choose(decision: Pick<ListeningDecision, "choice" | "reason"> | undefined): void;
}) {
  const [played, setPlayed] = useState<readonly string[]>([]);
  const order = blindOrder(seed);
  const pick = (choice: ListeningDecision["choice"]) => choose({ choice, reason: "" });
  const heardBoth = played.includes("current") && played.includes("earlier");
  return (
    <>
      <ServicesGate load={appWorkbenchServices} auto>
        <MatchedCompare
          testId="passage-compare"
          title={title}
          blind={{ seed, revealed: !!saved }}
          sides={sides}
          {...(!saved &&
            !heardBoth && { onListen: (id: string) => setPlayed((p) => (p.includes(id) ? p : [...p, id])) })}
        />
      </ServicesGate>
      {saved ? (
        <>
          <p role="status">
            {saved.choice === "same"
              ? "You heard no clear winner."
              : `You preferred ${sides.find((s) => s.id === saved.choice)?.label}.`}
          </p>
          <label className="flex flex-col gap-1">
            What did you hear that helped you decide?
            <textarea
              className={field}
              rows={2}
              maxLength={NOTE_LIMIT}
              value={saved.reason}
              placeholder="The space before the last note made the return feel stronger."
              onChange={(e) => choose({ ...saved, reason: e.target.value })}
            />
          </label>
          <Button
            size="sm"
            variant="link"
            onClick={() => {
              setPlayed([]);
              choose(undefined);
            }}
          >
            Clear choice and reason
          </Button>
        </>
      ) : (
        <>
          <p>
            {heardBoth
              ? "Which performance comes closer to what you wanted?"
              : played.length
                ? `Hear ${played.includes(order[0]) ? "2" : "1"} all the way through before you choose.`
                : "Hear 1 and 2 all the way through, then choose which fits your intention. The names stay hidden until you choose."}
          </p>
          <div className="flex flex-wrap gap-2">
            {order.map((choice, i) => (
              <Button key={i} size="sm" disabled={!heardBoth} onClick={() => pick(choice)}>
                I prefer {i + 1}
              </Button>
            ))}
            <Button size="sm" disabled={!heardBoth} onClick={() => pick("same")}>
              About the same
            </Button>
          </div>
        </>
      )}
    </>
  );
}
