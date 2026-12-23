import type { LintContext } from "@oak/content-kit";
import type { EditorHandle } from "@oak/strudel";
import { useEffect, useRef, useState } from "react";
import { getOak, stopAllAudio } from "../../lib/oak.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { type DraftSpot, focusDraftSpot, selectionLabel } from "../../workbench/draft-spot.ts";
import type { WritingBand } from "./phrase.ts";
import { studyKey } from "./phrase.ts";

let count = 0;

/** The usual Strudel editor. A run auditions this part at the same speed and with the
 * same accompaniment as the recording, and always stops at the end of the phrase. */
export function PartEditor(props: {
  band: WritingBand;
  lint: LintContext;
  label: string;
  code: string;
  spot?: DraftSpot | null;
  onChange: (s: string) => void;
  run: () => void;
  stop: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorHandle | null>(null);
  const [status, setStatus] = useState<"opening" | "ready" | "plain">("opening");
  const latest = useRef(props);
  latest.current = props;
  const { band, lint, label, code } = props;
  useEffect(() => {
    let cancelled = false;
    const el = root.current;
    if (!el) return;
    void getOak()
      .then((oak) => {
        if (cancelled) return;
        const handle = oak.createEditor(el, {
          id: `oak_write_${++count}_`,
          initialCode: latest.current.code,
          wrap: true,
          lessonCtx: {
            key: studyKey(band),
            meter: band.meter ?? "4/4",
            defaultBpm: band.bpm,
            loopBars: band.bars,
          },
          lint: latest.current.lint,
          onChange: (s) => latest.current.onChange(s),
          onEvicted: () => {
            if (!cancelled) setStatus("plain");
          },
        });
        editor.current = handle;
        handle.view.contentDOM.setAttribute("aria-label", label);
        handle.setLintFloor("error");
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("plain");
      });
    return () => {
      cancelled = true;
      editor.current?.dispose();
      editor.current = null;
    };
  }, [band, label]);
  useEffect(() => {
    editor.current?.setUnlocked(lint.unlocked);
  }, [lint.unlocked]);
  useEffect(() => {
    const live = editor.current;
    if (live && !live.disposed && live.getCode() !== code) live.setCode(code, { undoable: true });
  }, [code]);
  const placeholder = code.indexOf('"~"');
  return (
    <div
      className="min-w-0 rounded-control border border-control-border bg-control focus-within:ring-2 focus-within:ring-accent"
      onKeyDownCapture={(e) => {
        if (e.nativeEvent.isComposing) return;
        const run = (e.ctrlKey || e.metaKey) && e.key === "Enter";
        // The editor can consume Option+period before the global handler.
        // On macOS that chord can also change the text of the key.
        const panic = (e.ctrlKey || e.metaKey || e.altKey) && (e.key === "." || e.code === "Period");
        if (!run && !panic) return;
        e.stopPropagation();
        e.preventDefault();
        if (run) props.run();
        else {
          props.stop();
          stopAllAudio();
        }
      }}
    >
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-1 border-b border-border px-3 text-xs text-text-2">
        <span>{label}</span>
        {status === "ready" && props.spot ? (
          <span>
            {props.spot.repeated && "This edit affects several sounds. "}
            <Button
              size="sm"
              variant="link"
              onClick={() => {
                if (props.spot) focusDraftSpot(editor.current, code, props.spot);
              }}
            >
              {selectionLabel(props.spot)}
            </Button>
          </span>
        ) : status === "ready" && placeholder >= 0 ? (
          <Button
            size="sm"
            variant="link"
            onClick={() => {
              editor.current?.focusRanges([{ from: placeholder + 1, to: placeholder + 2 }]);
              editor.current?.view.focus();
            }}
          >
            Select the rest
          </Button>
        ) : (
          <span>⌘ / Ctrl + Enter to play</span>
        )}
      </div>
      {status === "opening" && <p className="p-3 text-sm text-text-2">Opening Strudel…</p>}
      <div
        className="oak-editor-root min-h-16 overflow-x-auto py-2 [&_.cm-content]:min-h-12"
        ref={root}
        hidden={status === "plain"}
      />
      {status === "plain" && (
        <textarea
          aria-label={label}
          rows={3}
          className="w-full bg-control p-2 font-mono text-sm"
          value={code}
          onChange={(e) => props.onChange(e.currentTarget.value)}
        />
      )}
    </div>
  );
}
