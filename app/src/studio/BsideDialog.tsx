import type { KeySpec, MeterId, PickupSpec, SketchDetail, SketchVersion } from "@oak/api";
import { METER_GROUPINGS } from "@oak/content-kit";
import { tempoOfCode } from "@oak/theory";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { MAX_CAPSTONE_BARS } from "../capstone/piece.ts";
import { callApi } from "../lib/api.ts";
import { errorWords } from "../lib/error-words.ts";
import { pickupStart } from "../lib/pickup.ts";
import { useAlbum, useAlbumAddVersion, useAlbumCreateTrack } from "../lib/queries.ts";
import { useUnitSongs } from "../song/hooks.ts";
import { songTracksOf } from "../song/surfaces-model.ts";
import { Button, buttonClass } from "../ui/kit/Button.tsx";
import { Dialog } from "../ui/kit/Dialog.tsx";
import { BsidePreview } from "./BsidePreview.tsx";
import { bsideTrack, bsideVersion, performanceBars, performanceLabel, previousBside } from "./b-side.ts";
import { BSIDE_NOTE } from "./draft.ts";
import type { EditorSlotProps } from "./editor-slots.ts";

export function BsideDialog({
  sketch,
  finalListen,
  code,
  meter,
  grouping,
  onGroupChange,
  defaultBpm,
  length,
  pickup,
  keySpec,
  band,
  save,
  onClose,
}: {
  sketch: SketchDetail;
  finalListen: ReactNode;
  code: string;
  meter: MeterId;
  grouping: readonly number[];
  onGroupChange(grouping: number[]): void;
  defaultBpm: number;
  length: number;
  keySpec: KeySpec | null;
  band: SketchVersion["band"];
  pickup: PickupSpec | null;
  save: EditorSlotProps["savePerformance"];
  onClose(): void;
}) {
  const album = useAlbum();
  const songs = useUnitSongs();
  const create = useAlbumCreateTrack();
  const revise = useAlbumAddVersion();
  const [title, setTitle] = useState(sketch.title);
  const [separate, setSeparate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [unlinked, setUnlinked] = useState<{ music: string; version: number } | null>(null);
  const [done, setDone] = useState<{ id: string; title: string; currentVersion: number } | null>(null);
  const previous =
    album.data && songs.data
      ? previousBside(album.data.tracks, songTracksOf(songs.data.items), sketch.id)
      : null;
  const target = separate ? null : previous;
  const bars = performanceBars(code, length);
  const start = pickupStart(meter, pickup);
  const tooLong = bars > MAX_CAPSTONE_BARS;
  const bpm = tempoOfCode(code, meter) ?? defaultBpm;
  const unavailable = album.isError || songs.isError;

  async function release() {
    if (saving || tooLong || unavailable || (!target && !title.trim())) return;
    setSaving(true);
    setError("");
    const music = JSON.stringify({ code, meter, grouping, bars, bpm, pickup, keySpec, band });
    let version = unlinked?.music === music ? unlinked.version : undefined;
    try {
      // Preserve the live draft as a named sketch version before linking it. The original and all
      // earlier releases keep their code and length even when the learner edits this sketch again.
      if (version === undefined) {
        const saved = await save(code, BSIDE_NOTE);
        if ("error" in saved) {
          setError(saved.error);
          return;
        }
        version = saved.version;
        setUnlinked({ music, version });
      } else {
        // A dropped reply does not tell us whether the server added the track.
        // This sketch version is unique to this release attempt.
        const refreshed = await album.refetch({ throwOnError: true });
        for (const candidate of refreshed.data?.tracks ?? []) {
          if (candidate.side !== "Bside" || candidate.sketchId !== sketch.id || candidate.capstoneId)
            continue;
          const track = await callApi("album.track", { params: { id: candidate.id } });
          if (track.versions.some((v) => v.sketchId === sketch.id && v.sketchVersion === version)) {
            setDone(track);
            return;
          }
        }
      }
      const track = target
        ? await revise.mutateAsync({
            params: { id: target.id },
            body: bsideVersion(sketch.id, version),
          })
        : await create.mutateAsync({ body: bsideTrack(title, sketch.id, version) });
      setDone(track);
    } catch (e) {
      setError(
        version === undefined
          ? errorWords(e)
          : `Your sketch is saved as v${version}. Oak couldn’t confirm the album update. Try saving again to check the album first.`,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title={done ? "Saved to B-sides" : "Make a B-side"}
      description={
        done
          ? `${done.title} · version ${done.currentVersion}`
          : "Keep this performance on your album. You can still edit the sketch. This is separate from your song and capstone."
      }
    >
      {done ? (
        <div className="flex flex-col gap-3">
          <p>
            Find it under Album → B-sides. You can play it now. Open the track to record a take or download a
            WAV.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link to="/album/$trackId" params={{ trackId: done.id }} className={buttonClass("primary")}>
              Open the track
            </Link>
            <Button variant="secondary" onClick={onClose}>
              Keep editing
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 text-sm">
          <p className="font-medium">{performanceLabel(meter, bars, bpm, grouping, start)}</p>
          {tooLong ? (
            <p role="alert" className="text-issue">
              Choose up to {MAX_CAPSTONE_BARS} bars to fit one track.
            </p>
          ) : (
            <BsidePreview
              code={code}
              bars={bars}
              title={target?.title ?? title}
              meter={meter}
              grouping={grouping}
              onGroupChange={onGroupChange}
              saving={saving}
              defaultBpm={defaultBpm}
              pickupStart={start}
              band={band}
              keySpec={keySpec}
            />
          )}
          <p className="text-text-2">
            {sketch.originKind === "transcription"
              ? "Only your Studio version goes on the album. The source recording stays private. "
              : ""}
            Hear all your lines at the sketch’s tempo.{band ? " The Band keeps its muted parts off." : ""} The
            count-in stays out of the track.
            {METER_GROUPINGS[meter]
              ? " The grouping above stays with this version as a listening guide."
              : ""}
          </p>
          {!tooLong && finalListen}
          {previous && (
            <div className="flex flex-col gap-2">
              <Link to="/album/$trackId" params={{ trackId: previous.id }} className="text-link">
                Open “{previous.title}” on your album
              </Link>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={separate}
                  disabled={saving}
                  onChange={(e) => setSeparate(e.target.checked)}
                />
                Make a separate track
              </label>
            </div>
          )}
          {target ? (
            <p>
              Version {target.currentVersion + 1} of “{target.title}” will play first. Earlier versions stay
              on the track.
            </p>
          ) : (
            <label className="flex flex-col gap-1">
              Track title
              <input
                value={title}
                disabled={saving}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                className="h-9 rounded-control border border-control-border bg-control px-2 text-text"
              />
            </label>
          )}
          {unavailable && (
            <div className="flex flex-wrap items-center gap-2">
              <p role="alert" className="text-issue">
                Oak couldn’t check whether this sketch already has a B-side.
              </p>
              <Button
                disabled={album.isFetching || songs.isFetching}
                onClick={() => void Promise.all([album.refetch(), songs.refetch()])}
              >
                Check again
              </Button>
            </div>
          )}
          {error && !unavailable && (
            <p role="alert" className="text-issue">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              loading={saving}
              disabled={
                tooLong || (!target && !title.trim()) || album.isPending || songs.isPending || unavailable
              }
              onClick={() => void release()}
            >
              {target ? "Save next version" : "Save as B-side"}
            </Button>
            <Button variant="secondary" disabled={saving} onClick={onClose}>
              Keep editing
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
