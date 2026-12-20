// An experienced musician can try any Studio lens without adding a dozen
// overlays at once. Earned lenses keep the normal shared preference. A
// pre-course experiment affects only All tools on this device.
import type { LensId } from "@oak/api";
import { useEffect, useState } from "react";
import { type LensSource, useAppLensSource } from "../workbench/lens-source.tsx";

const KEY = "oak.studio.lenses";

function readChoices(): Set<string> {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(list)) return new Set(list.filter((id) => typeof id === "string"));
  } catch {
    // All tools still works without device storage.
  }
  return new Set();
}

export function previewGroup<T extends string>(
  group: { available: Record<T, boolean>; toggle(id: T): void },
  prefs: Record<T, boolean>,
  selected: ReadonlySet<string>,
  change: (id: string) => void,
) {
  const shown = { ...prefs };
  const available = { ...group.available };
  for (const id of Object.keys(available) as T[]) {
    if (!available[id]) shown[id] = selected.has(id);
    available[id] = true;
  }
  const toggle = (id: T) => (group.available[id] ? group.toggle(id) : change(id));
  return { shown, available, toggle };
}

export function useStudioLenses(all: boolean, lessons: ReadonlySet<string>): LensSource {
  const earned = useAppLensSource();
  const [selected, setSelected] = useState(readChoices);
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (!e.key || e.key === KEY) setSelected(readChoices());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    try {
      if (selected.size) localStorage.setItem(KEY, JSON.stringify([...selected]));
      else localStorage.removeItem(KEY);
    } catch {
      /* Private windows keep the choice until the editor closes. */
    }
  }, [selected]);
  if (!all || !earned.chords || !earned.lines || !earned.music || !earned.track) return earned;
  function change(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const music = previewGroup(earned.music, earned.music.prefs, selected, change);
  const track = previewGroup(earned.track, earned.track.prefs, selected, change);
  return {
    ...previewGroup<LensId>(earned, earned.shown, selected, change),
    rollSetting: earned.rollSetting,
    chords: previewGroup(earned.chords, earned.chords.shown, selected, change),
    lines: previewGroup(earned.lines, earned.lines.shown, selected, change),
    music: { ...music, prefs: music.shown },
    track: { ...track, prefs: track.shown },
    completedLessons: lessons,
  };
}
