// The capstone draft, saved continuously (ux §2.3, wave4.md §5.1): every successful Run, every pause in typing and
// leaving the page save a version of the draft sketch; each saved version is bound to the capstone session it was
// written in (`capstones.saveDraft`, "the draft save is the Make", contracts §9.1). One save at a time; the same
// code is never saved twice. A server without the Wave 4 endpoint (a typed 501) keeps the Wave 3 behaviour: the
// sketch version alone.
import { OakApiError, type SketchVersionCreate } from "@oak/api";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { callApi } from "../lib/api.ts";
import { isDesktopApp } from "../lib/app-update.ts";
import { apiQuery } from "../lib/queries.ts";
import { toast } from "../ui/kit/Toast.tsx";
import { useAddDraftVersion, useCreateDraft, usePatchDraft, usePutDraft } from "./queries.ts";
import { draftAnchor, failedLink, keepEdit, rememberLink, savedEdit } from "./recovery.ts";

export type DraftBody = Omit<SketchVersionCreate, "sessionId">;

export interface DraftSaverInput {
  capstoneId: string;
  title: string;
  initialSketch: string | null;
  latest: { version: number; code: string; createdAt: string } | null;
  /** The code the editor opened with (no save until it changes). */
  initialCode: string;
  /** The Oak session the work happens in (Today's runner), if any. */
  sessionId: string | null;
  /** The capstone session the next save belongs to (`C2.S2`). */
  capstoneSessionId: () => string | null;
  /** Tags a new draft sketch gets (the flavour, the song). */
  tags: () => string[];
  /** The version body for some code (analysis, key, band, flags). */
  body: (code: string, ranOk: boolean) => DraftBody;
  /** Wave 7 (AC1, `capstone.versions`): which version of a two-version capstone this draft is. */
  versionId?: "a" | "b";
}

export interface DraftSaver {
  /** Saves `code` unless it is already the latest version; resolves with where it went. */
  save(code: string, ranOk: boolean): Promise<{ sketchId: string; version: number }>;
  saveQuietly(code: string, ranOk: boolean): void;
  /** The editor's code changed (autosave after a pause). */
  changed(code: string): void;
  readonly sketchId: string | null;
  readonly savedCode: string | null;
  readonly linkFailed: boolean;
  saved: { version: number; at: number } | null;
}

const notBuilt = (e: unknown) => e instanceof OakApiError && e.code === "not_implemented";

/**
 * Another tab (or window) saved this draft since this tab last did: the server numbered this save past the one
 * this tab expected. Every version is kept, so nothing is lost, but the learner is told (Wave 4 gate: two tabs
 * editing one capstone used to overwrite each other silently).
 */
export function savedElsewhere(prev: number | null, now: number): boolean {
  return prev !== null && now > prev + 1;
}
export const SAVED_ELSEWHERE = (version: number): readonly [string, string] =>
  isDesktopApp()
    ? [
        "This draft was also saved in another window",
        `Both are kept in the version history; this window's code is version ${version}. Work in one window to keep one line of versions.`,
      ]
    : [
        "This draft was also saved in another tab",
        `Both are kept in the version history; this tab's code is version ${version}. Work in one tab to keep one line of versions.`,
      ];

export function useDraftSaver(i: DraftSaverInput): DraftSaver {
  const create = useCreateDraft();
  const addVersion = useAddDraftVersion();
  const patch = usePatchDraft();
  const putDraft = usePutDraft();
  const qc = useQueryClient();
  const ref = useRef({
    sketchId: i.initialSketch,
    version: i.latest?.version ?? null,
    code: i.latest?.code ?? null,
    anchor: draftAnchor(i.capstoneId, i.versionId, i.initialSketch, i.latest, i.initialCode),
  });
  const latestCode = useRef<string | null>(null);
  const inputRef = useRef(i);
  inputRef.current = i;
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const bindOff = useRef(false);
  const [unlinked, setUnlinked] = useState(() => failedLink(ref.current.anchor));
  const retryLink = useRef(unlinked);
  const [saved, setSaved] = useState<{ version: number; at: number } | null>(
    i.latest ? { version: i.latest.version, at: Date.parse(i.latest.createdAt) } : null,
  );
  const [pending, setPending] = useState<string | null>(null);

  const writeVersion = async (src: string, ranOk: boolean, inp: DraftSaverInput) => {
    const s = ref.current;
    const body = inp.body(src, ranOk);
    const out = s.sketchId
      ? await addVersion.mutateAsync({
          params: { id: s.sketchId },
          body: { sessionId: inp.sessionId, ...body },
        })
      : await create.mutateAsync({
          body: {
            title: inp.title,
            originKind: "capstone",
            originId: inp.capstoneId,
            sessionId: inp.sessionId,
            ...body,
          },
        });
    if (!s.sketchId) await patch.mutateAsync({ params: { id: out.sketch.id }, body: { tags: inp.tags() } });
    putDraft(out.sketch);
    if (s.sketchId && savedElsewhere(s.version, out.sketch.currentVersion))
      toast.info(...SAVED_ELSEWHERE(out.sketch.currentVersion));
    const version = out.sketch.versions.find((v) => v.version === out.sketch.currentVersion);
    const anchor = draftAnchor(inp.capstoneId, inp.versionId, out.sketch.id, version ?? null, src);
    savedEdit(s.anchor, anchor, latestCode.current ?? src);
    rememberLink(s.anchor, null);
    ref.current = { sketchId: out.sketch.id, version: out.sketch.currentVersion, code: src, anchor };
    setSaved({ version: out.sketch.currentVersion, at: Date.now() });
    return { sketchId: out.sketch.id, version: out.sketch.currentVersion };
  };
  const save = (src: string, ranOk: boolean): Promise<{ sketchId: string; version: number }> => {
    const run = async () => {
      const inp = inputRef.current;
      const s = ref.current;
      const existing =
        s.sketchId && s.version !== null && s.code === src
          ? { sketchId: s.sketchId, version: s.version }
          : null;
      const saved = existing ?? (await writeVersion(src, ranOk, inp));
      const cs = inp.capstoneSessionId();
      if (existing && (!cs || retryLink.current !== cs)) return existing;
      if (cs && !bindOff.current)
        await callApi("capstones.saveDraft", {
          params: { id: inp.capstoneId },
          body: {
            capstoneSessionId: cs as never,
            sessionId: inp.sessionId,
            sketchId: saved.sketchId,
            sketchVersion: saved.version,
            ...(inp.versionId ? { versionId: inp.versionId } : {}),
          },
        })
          .then((sessions) => {
            // Inside Today's runner the session's state is left alone until the block ends: the runner reads it
            // when it decides whether the block opens "from the top".
            if (inp.sessionId !== null) return;
            qc.setQueryData(
              apiQuery("capstones.sessions", { params: { id: inp.capstoneId } }).queryKey,
              sessions,
            );
            void qc.invalidateQueries({ queryKey: ["api", "capstones.get"] });
          })
          .catch((e: unknown) => {
            // Wave 3 server: no session binding yet; the sketch version is the draft.
            if (notBuilt(e)) bindOff.current = true;
            else {
              retryLink.current = cs;
              rememberLink(ref.current.anchor, cs);
              setUnlinked(cs);
              throw e;
            }
          });
      retryLink.current = null;
      rememberLink(ref.current.anchor, null);
      setUnlinked(null);
      return saved;
    };
    const next = chain.current.then(run, run);
    chain.current = next.catch(() => {});
    return next;
  };
  const saveQuietly = (src: string, ranOk: boolean) => {
    save(src, ranOk).catch((e: unknown) =>
      toast.error(
        retryLink.current && ref.current.code === src
          ? "Sketch saved, but it couldn't be linked to this session"
          : "Couldn't save the draft",
        e instanceof Error ? e.message : undefined,
      ),
    );
  };

  // A pause in typing saves. The timer restarts when the code changes, not on every render: a workspace that renders
  // more often than every 4 s (analysis, the clock, playback) cleared it each time, so nothing was saved (the C7
  // session 1 race of the corrections gate's run: "Not saved yet" after 30 s beside other suites).
  useEffect(() => {
    if (pending === null) return;
    if (pending === ref.current.anchor.code) return;
    const t = setTimeout(() => saveQuietly(pending, false), 4000);
    return () => clearTimeout(t);
  }, [pending]);
  // Leaving the page (or hiding it) saves what is there.
  useEffect(() => {
    const flush = () => {
      const c = latestCode.current;
      if (c !== null && c !== ref.current.anchor.code) saveQuietly(c, false);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
    // Mount/unmount only: the refs carry the latest code.
  }, []);

  return {
    save,
    saveQuietly,
    changed(code) {
      latestCode.current = code;
      keepEdit(ref.current.anchor, code);
      setPending(code);
    },
    get sketchId() {
      return ref.current.sketchId;
    },
    get savedCode() {
      return ref.current.code;
    },
    linkFailed: unlinked !== null && unlinked === i.capstoneSessionId(),
    saved,
  };
}
