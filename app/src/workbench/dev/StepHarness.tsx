// The Wave 4 lesson-step harness of the workbench's e2e page (`/?w4=step`): a Workbench as a lesson step hosts it
// (the content decides the labels; `initialPanels` from the step; a code-modify region drawn from the editor's
// live ranges; a Band; a lead sheet with a pickup). Query: `panels=chords,function,chord-tones,range,key,circle`,
// `piece=axis|pickup|pickupLong|band`, `staff=lead`, `band=1`, `locked=1` (nothing unlocked),
// `checkpoint=single|lines|gaps|many|open` (edit controls only). Needs a services provider.
import type { LintContext, UnlockableId, WorkbenchPanelId } from "@oak/content-kit";
import type { BandSetup } from "@oak/strudel";
import { useMemo, useState } from "react";
import { bandCodeAt, bands } from "../../../../content/bands/index.ts";
import { toolbox } from "../../../../content/toolbox.ts";
import { checkpointEditorHeader } from "../../lesson/EditRegions.tsx";
import { initialPanelsOf } from "../../lib/panels.ts";
import { Workbench } from "../Workbench.tsx";

const ALL: ReadonlySet<UnlockableId> = new Set(toolbox.map((t) => t.id as UnlockableId));

/** Pieces, each checked in wave4.test.ts / the e2e spec with headless Strudel. */
export const STEP_PIECES = {
  // I V vi IV in C under a melody: 7 of its 8 strong-beat notes are chord tones (bar 2 over G: G, a passing F,
  // then E on beat 3, not in the chord).
  axis: {
    code: `setcpm(90/4)

chords: n("<[0,2,4] [4,6,8] [5,7,9] [3,5,7]>").scale("C3:major").s("piano")
mel: n("<[4 2 0 2] [4 3 2 ~] [2 0 2 4] [3 5 7 ~]>").scale("C4:major").s("piano")`,
    region: "<[0,2,4] [4,6,8] [5,7,9] [3,5,7]>",
    bars: 4,
    meter: "4/4" as const,
  },
  // 3/4 with a one-beat pickup (contracts §6.11): bar 0 holds only G4.
  pickup: {
    code: `setcpm(90/3)

chords: n("<~ [0,2,4] [3,5,7] [4,6,8]>").scale("C3:major").s("piano")
mel: n("<[~ ~ 4] [0 2 4] [3 5 7] [6 4 1]>").scale("C4:major").s("piano")`,
    region: "<[~ ~ 4] [0 2 4] [3 5 7] [6 4 1]>",
    bars: 4,
    meter: "3/4" as const,
  },
  // Two pages of four-bar phrases. The Dm7 at the end of the first page
  // holds into bar nine. The tune leaves room at the end for the pickup.
  pickupLong: {
    code: `setcpm(112/3)
chords: chord("<~ C!4 G!2 Dm7!3 G!3 C!4>").voicing().s("piano")
mel: n("<[~ ~ 4] [0 2 4]!4 [4 6 8]!2 [8 5 3]!3 [4 3 1]!3 [2 1 0]!3 [0@2 ~]>").scale("C4:major").s("piano")`,
    region: "[0 2 4]!4",
    bars: 17,
    meter: "3/4" as const,
  },
  // A melody alone, over the Band (its chords and bass name the harmony).
  band: {
    code: `setcpm(90/4)

mel: n("<[4 2 0 2] [5 3 5 7] [4 2 0 2] [5 3 5 7]>").scale("C4:major").s("piano")`,
    region: "<[4 2 0 2] [5 3 5 7] [4 2 0 2] [5 3 5 7]>",
    bars: 4,
    meter: "4/4" as const,
  },
};

function bandSetup(): BandSetup | null {
  const def = bands.find((b) => b.id === "band.axis-4bar") ?? bands[0];
  const code = def ? bandCodeAt(def, "flavour.pop", () => true) : "";
  if (!def || !code) return null;
  return {
    band: def.id,
    flavour: "flavour.pop",
    code: code.replaceAll("{{key}}", "C4:major"),
    followsLearnerKey: true,
    tracks: ["drums", "bass", "chords"],
  };
}

export function StepHarness() {
  const params = new URLSearchParams(location.search);
  const pieceId = (params.get("piece") ?? "axis") as keyof typeof STEP_PIECES;
  const piece = STEP_PIECES[pieceId] ?? STEP_PIECES.axis;
  const [draft, setDraft] = useState(() =>
    params.get("draft") === "mismatch" ? piece.code.replace("setcpm(90/", "setcpm(91/") : piece.code,
  );
  const panels = (params.get("panels") ?? "").split(",").filter(Boolean) as WorkbenchPanelId[];
  const locked = params.get("locked") === "1";
  const unlocked = locked ? new Set<UnlockableId>() : ALL;
  const key = { tonic: "C", mode: "major" } as const;
  const lint: LintContext = useMemo(
    () => ({ profile: "graded", unlocked, allowPreview: true, meter: piece.meter, key }),
    [unlocked, piece.meter],
  );
  const at = piece.code.indexOf(piece.region);
  const checkpoint = params.get("checkpoint");
  let editable = [{ from: at, to: at + piece.region.length }];
  if (checkpoint === "lines") editable = [{ from: piece.code.indexOf("\n\n") + 2, to: piece.code.length }];
  if (checkpoint === "gaps")
    editable = [
      { from: 7, to: 9 },
      { from: piece.code.length, to: piece.code.length },
    ];
  if (checkpoint === "many")
    editable = [...piece.region.matchAll(/\d/g)].slice(0, 5).map((m) => ({
      from: at + m.index,
      to: at + m.index + 1,
    }));
  const band = params.get("band") === "1" ? bandSetup() : null;
  const initialPanels = initialPanelsOf({ initialPanels: panels }) ?? undefined;
  return (
    <section data-testid="step-harness" style={{ maxWidth: 1100 }}>
      <p>
        Step harness: piece {pieceId}, panels {panels.join(" ") || "none"}
      </p>
      <Workbench
        id="w4step"
        code={draft}
        onChange={setDraft}
        lessonCtx={{ key, meter: piece.meter, defaultBpm: 90, loopBars: piece.bars }}
        lint={lint}
        views={["roll", "staff"]}
        roll={{ labels: "degree" }}
        staff={{ labels: "none", ...(params.get("staff") === "lead" ? { kind: "lead" as const } : {}) }}
        {...(checkpoint === "open"
          ? {}
          : { readOnly: { editable, starter: piece.code }, targetRegions: true })}
        {...(checkpoint ? { editorHeader: checkpointEditorHeader } : {})}
        band={band}
        {...(initialPanels ? { initialPanels } : {})}
        {...(pieceId === "pickup" || pieceId === "pickupLong"
          ? { pickup: { units: [1, 1] as [number, number] } }
          : {})}
      />
    </section>
  );
}
