// Settings and profile writes with optimistic feedback: one call per change, an error toast when it fails.
import type { ProfilePatch, SettingKey, Settings } from "@oak/api";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useState } from "react";
import { toast } from "../ui/kit/Toast.tsx";
import { type CourseChange, forgetCourseCache, syncProfileEpoch } from "./course-cache.ts";
import { useBootstrap, useProfileUpdate, useSettingsPut } from "./queries.ts";

let updates: BroadcastChannel | null = null;

const clampVolume = (v: number): number => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 1));
let masterVolume = 0.8;
let clickVolume = 0.6;

export function getMasterVolume(): number {
  return masterVolume;
}

export function setMasterVolume(v: number): void {
  masterVolume = clampVolume(v);
}

export function getClickVolume(): number {
  return clickVolume;
}

export function setClickVolume(v: number): void {
  clickVolume = clampVolume(v);
}

export type { CourseChange };

// Retire optimistic slider and switch values immediately in each open window,
// even while a request from the old course is still waiting for a reply.
const discardEdits = new Set<() => void>();

export function announceCourseChange(kind: CourseChange) {
  for (const discard of discardEdits) discard();
  updates?.postMessage(kind);
}

/** Re-read persisted choices in other open windows. No profile details travel over the channel. */
export function usePreferenceSync(leaveCourse: () => void) {
  const qc = useQueryClient();
  const boot = useBootstrap();
  const size = boot.data?.settings.editorFontSize;
  const volume = boot.data?.settings.volume;
  const clickVol = boot.data?.settings.clickVolume;
  const epoch = boot.data?.profile?.createdAt;
  useEffect(() => {
    syncProfileEpoch(epoch);
  }, [epoch]);
  useEffect(() => {
    if (volume === undefined) return;
    setMasterVolume(volume);
    void import("./oak.ts")
      .then(({ peekOak }) => peekOak()?.master.setVolume(clampVolume(volume)))
      .catch(() => {});
  }, [volume]);
  useEffect(() => {
    if (clickVol === undefined) return;
    setClickVolume(clickVol);
  }, [clickVol]);
  useLayoutEffect(() => {
    const root = document.documentElement.style;
    if (size !== undefined) root.setProperty("--oak-editor-size", `${size}px`);
    return () => {
      root.removeProperty("--oak-editor-size");
    };
  }, [size]);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("oak-preferences");
    updates = channel;
    channel.onmessage = ({ data }) => {
      if (data === "data.restart" || data === "data.reset" || data === "backup.import") {
        leaveCourse();
        for (const discard of discardEdits) discard();
        forgetCourseCache(data, globalThis, "tab");
        qc.removeQueries({ queryKey: ["settings"] });
        void qc.resetQueries({ queryKey: ["api"] });
        return;
      }
      if (data !== "profile" && data !== "settings") return;
      void qc.invalidateQueries({ queryKey: ["api", "bootstrap"] });
      if (data === "profile") {
        for (const key of ["profile.get", "streak.get", "session.today", "goals.list"])
          void qc.invalidateQueries({ queryKey: ["api", key] });
      }
    };
    return () => {
      channel.close();
      updates = null;
    };
  }, [qc, leaveCourse]);
}

// A controlled slider must advance in the key event itself. Waiting even for the mutation observer's
// pending notification loses key repeats. Keep each queued choice until its own save/refetch settles.
function usePendingEdits<T extends object>() {
  const [edits, setEdits] = useState<Partial<T>[]>([]);
  useEffect(() => {
    const discard = () => setEdits([]);
    discardEdits.add(discard);
    return () => {
      discardEdits.delete(discard);
    };
  }, []);
  return {
    values: Object.assign({}, ...edits) as Partial<T>,
    stage(patch: Partial<T>) {
      const edit = { ...patch };
      setEdits((list) => [...list, edit]);
      return () => setEdits((list) => list.filter((item) => item !== edit));
    },
  };
}

export function useUpdateSetting() {
  const m = useSettingsPut();
  const edits = usePendingEdits<Settings>();
  return {
    pending: m.isPending,
    value<K extends SettingKey>(key: K, saved: Settings[K]): Settings[K] {
      return edits.values[key] ?? saved;
    },
    set<K extends SettingKey>(key: K, value: Settings[K]) {
      const settled = edits.stage({ [key]: value });
      void m
        .mutateAsync({ params: { key }, body: { value } })
        .then(
          () => updates?.postMessage("settings"),
          (e) => toast.error("That setting wasn't saved", e.message),
        )
        .finally(settled);
    },
  };
}

export function useUpdateProfile() {
  const m = useProfileUpdate();
  const edits = usePendingEdits<ProfilePatch>();
  return {
    pending: m.isPending,
    pendingPatch: edits.values,
    set(patch: ProfilePatch) {
      const settled = edits.stage(patch);
      void m
        .mutateAsync({ body: patch })
        .then(
          () => updates?.postMessage("profile"),
          (e) => toast.error("That change wasn't saved", e.message),
        )
        .finally(settled);
    },
  };
}
