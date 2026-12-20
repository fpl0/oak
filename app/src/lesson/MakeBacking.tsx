import type { FlavourId } from "@oak/api";
import { STUDIO_FLAVOURS } from "../studio/model.ts";
import { SegmentedControl } from "../ui/kit/Controls.tsx";
import type { WorkbenchPlayback } from "../workbench/Workbench.tsx";

/** A standalone Make can audition the same written music with a different
 * backing. This never changes the profile or a unit song's rhythm section. */
export function MakeBacking({
  controls,
  value,
  tracks,
  choose,
}: {
  controls: WorkbenchPlayback;
  value: FlavourId | "off";
  tracks: readonly string[];
  choose: (value: FlavourId | "off") => void;
}) {
  const quiet = tracks.filter((track) => controls.muted.has(`band.${track}`));
  const part = tracks.length === 1 ? tracks[0] : null;
  const label = part ? `${part.charAt(0).toUpperCase()}${part.slice(1)} by Oak` : "Oak’s backing";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" data-testid="make-backing">
      <span className="font-medium">{label}</span>
      <SegmentedControl<FlavourId | "off">
        label={label}
        value={value}
        size="sm"
        options={[
          ...STUDIO_FLAVOURS.map((x) => ({ value: x.id, label: x.label, disabled: controls.busy })),
          { value: "off", label: "Off", disabled: controls.busy },
        ]}
        onChange={(v) => {
          if (v === value) return;
          if (controls.playing) controls.toggle();
          choose(v);
        }}
      />
      <span className="text-xs text-text-2">
        {value !== "off" && quiet.length > 0
          ? `Muted in the mix and in Studio · ${quiet.join(", ")}. Press M to bring back each part.`
          : controls.playing
            ? "Changing the backing stops playback."
            : value === "off"
              ? "Play your code alone."
              : "Press Play to hear it with your part."}
      </span>
    </div>
  );
}
