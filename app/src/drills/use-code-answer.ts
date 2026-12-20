import type { Trial } from "@oak/api";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { analyzeCode } from "../lib/grader-client.ts";
import { type CodeReading, readCodeAnswer } from "./code-answer.ts";

type Submit = (performance: Extract<CodeReading, { ok: true }>["performed"]) => void;

/** One evaluated take for Play mine and Check. A check right after typing
 * starts the worker immediately. Switching answer mode or changing the text
 * cancels that check, so a slow previous take can never grade the next one. */
export function useCodeAnswer(trial: Trial, source: string | null) {
  const request = useMemo(() => (source?.trim() ? { trial, source } : null), [trial, source]);
  const [last, setLast] = useState<{ request: typeof request; reading: CodeReading } | null>(null);
  const check = useRef<((submit: Submit) => void) | null>(null);
  useLayoutEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    let result: CodeReading | undefined;
    let pending: Submit | null = null;
    let running = false;
    const start = () => {
      if (running) return;
      running = true;
      void readCodeAnswer(request.trial, request.source, analyzeCode, undefined, controller.signal).then(
        (reading) => {
          if (controller.signal.aborted) return;
          result = reading;
          running = false;
          setLast({ request, reading });
          if (reading.ok) pending?.(reading.performed);
          pending = null;
        },
      );
    };
    const timer = window.setTimeout(start, 180);
    check.current = (submit) => {
      window.clearTimeout(timer);
      if (result?.ok) submit(result.performed);
      else {
        pending = submit;
        start();
      }
    };
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      check.current = null;
    };
  }, [request]);
  const reading = last?.request === request ? last.reading : null;
  return {
    check: (submit: Submit) => check.current?.(submit),
    mine: reading?.ok && reading.notes.length ? reading.notes : null,
    error: reading && !reading.ok ? reading.detail : null,
  };
}
