import {
  type Goal,
  type GoalCreate,
  GoalCreateRequestSchema,
  type GoalKind,
  type GoalStep,
  type MeterId,
  OAK_DEFAULTS,
  OakApiError,
} from "@oak/api";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { errorWords } from "../lib/error-words.ts";
import { idempotencyKey } from "../lib/idempotency.ts";
import {
  apiKey,
  apiQuery,
  useApiMutation,
  useDestructiveMutation,
  useSketches,
  useTranscriptions,
} from "../lib/queries.ts";
import { useUnlockedSet } from "../lib/unlocked.ts";
import { meterLabel, studioMeters, studioTempo } from "../studio/model.ts";
import { templateTitle } from "../studio/templates.ts";
import { Button, IconButton } from "../ui/kit/Button.tsx";
import { Drawer } from "../ui/kit/Dialog.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { emptyStep, habitTitle, kinds, linkRecording, places, recordingOf } from "./model.ts";

export type EditorState =
  | { mode: "create"; draft: GoalCreate; blank?: boolean }
  | { mode: "edit"; draft: Goal };
const input =
  "block mt-1.5 w-full min-w-0 rounded-control border border-control-border bg-control px-3 py-2 font-normal";
const label = "block text-sm font-medium";
const NEW_SKETCH = "new-blank";

function RecordingPicker({ current, choose }: { current: string | undefined; choose(id: string): void }) {
  const list = useTranscriptions();
  const projects = list.data?.items.filter((t) => t.sourceKind === "own-audio") ?? [];
  const found = projects.some((t) => t.id === current);
  return (
    <label className={label}>
      Recording for Transcribe steps
      <select className={input} value={current ?? ""} onChange={(e) => choose(e.target.value)}>
        <option value="">Choose or import in Transcribe</option>
        {current && !found && (
          <option value={current}>{list.data ? "Recording unavailable" : "Keep current recording"}</option>
        )}
        {projects.map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
            {t.currentVersion ? ` · v${t.currentVersion}` : ""}
            {t.audioId ? "" : " · audio removed"}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Whether a goal mutation failed because another tab or surface saved a newer revision. */
export function isRevisionConflict(error: unknown): boolean {
  return error instanceof OakApiError && (error.status === 409 || error.code === "conflict");
}

export function GoalEditor({ state, close }: { state: EditorState; close: (savedId?: string) => void }) {
  const qc = useQueryClient();
  const create = useApiMutation("goals.create", ["goals.list", "sketches.list"]);
  const edit = useApiMutation("goals.update", ["goals.list", "sketches.list"]);
  const remove = useDestructiveMutation("goals.delete", ["goals.list"]);
  const sketches = useSketches();
  const [values, set] = useState<GoalCreate>(state.draft);
  const [message, setMessage] = useState("");
  const [current, setCurrent] = useState<Goal | null>(state.mode === "edit" ? state.draft : null);
  const [conflictGoal, setConflictGoal] = useState<Goal | null>(null);
  // An unsuccessful edit can be undone before retrying an earlier submission.
  // Closing this form ends the retry history, so a new goal can reuse the same details.
  const createKeys = useRef(new Map<string, string>());
  const [suggestions, setSuggestions] = useState(() => new Map<string, string>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const project = values.kind === "project";
  const { unlocked } = useUnlockedSet();
  const [blank, setBlank] = useState(state.mode === "create" && !!state.blank);
  const [name, setName] = useState<string | null>(null);
  const [meter, setMeter] = useState<MeterId>(OAK_DEFAULTS.meter);
  const [tempo, setTempo] = useState(String(OAK_DEFAULTS.bpm));
  const creatingSketch = project && !values.source && blank;
  // A refresh after a lost reply may already include our new sketch. Keep
  // the suggested title steady so an unchanged retry sends the same data.
  const sketchTitle =
    name ??
    suggestions.get(values.title.trim()) ??
    templateTitle(values.title.trim(), sketches.data?.items ?? []);
  const busy = create.isPending || edit.isPending || remove.isPending;
  const update = (patch: Partial<GoalCreate>) => {
    set((v) => {
      const next = { ...v, ...patch };
      if (("target" in patch || "kind" in patch) && v.title === habitTitle(v.kind, v.target)) {
        next.title = habitTitle(next.kind, next.target);
      }
      return next;
    });
    setMessage("");
    setConflictGoal(null);
  };
  const step = (index: number, patch: Partial<GoalStep>) =>
    update({ steps: values.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  const fail = async (e: unknown) => {
    if (current && isRevisionConflict(e)) {
      try {
        const fresh = await qc.fetchQuery({ ...apiQuery("goals.list"), staleTime: 0 });
        if (!mounted.current) return;
        const latest = fresh.items.find((g) => g.id === current.id) ?? null;
        if (latest) {
          setCurrent(latest);
          setConflictGoal(latest);
          setMessage(
            "This goal changed elsewhere. Load the latest version, or save again to keep your edits.",
          );
          return;
        }
        setConflictGoal(null);
        setMessage("This goal was deleted elsewhere.");
        return;
      } catch {
        // Fall through to the plain error message if refetching fails.
      }
    }
    if (!mounted.current) return;
    setMessage(errorWords(e));
    void qc.invalidateQueries({ queryKey: apiKey("goals.list") });
  };
  const save = async () => {
    if (busy) return;
    if (!values.title.trim()) {
      setMessage("Give your goal a name.");
      return;
    }
    if (project && values.steps.some((s) => !s.text.trim())) {
      setMessage("Fill in each step or remove any empty ones.");
      return;
    }
    const { kind, title, note, pinned, steps, target, targetDate, source, sketchId } = values;
    if (creatingSketch && !sketchTitle.trim()) {
      setMessage("Give your sketch a title.");
      return;
    }
    const parsed = GoalCreateRequestSchema.safeParse({
      ...(creatingSketch ? { newSketch: { title: sketchTitle, meter, bpm: Number(tempo) } } : {}),
      kind,
      title,
      note,
      pinned,
      targetDate,
      source: project ? source : undefined,
      sketchId: project ? sketchId : undefined,
      steps: project ? linkRecording(steps, recordingOf(values)) : [],
      target: project ? null : target,
    });
    if (!parsed.success) {
      setMessage(
        parsed.error.issues.some((issue) => issue.path[0] === "newSketch")
          ? "Choose a whole number from 40 to 240 for the tempo."
          : "Check the target and date.",
      );
      return;
    }
    try {
      let saved: Goal;
      if (current) {
        const { kind: _, ...changes } = parsed.data;
        saved = await edit.mutateAsync({
          params: { id: current.id },
          body: { ...changes, revision: current.revision },
        });
      } else {
        const request = JSON.stringify(parsed.data);
        const key = createKeys.current.get(request) ?? idempotencyKey();
        createKeys.current.set(request, key);
        if (name === null && parsed.data.newSketch && !suggestions.has(parsed.data.title))
          setSuggestions(new Map(suggestions).set(parsed.data.title, parsed.data.newSketch.title));
        saved = await create.mutateAsync({ body: { ...parsed.data, idempotencyKey: key } });
      }
      toast.success(current ? "Goal updated" : "Goal created", title);
      close(saved.id);
    } catch (e) {
      await fail(e);
    }
  };
  const discard = async (goal: Goal) => {
    try {
      const ok = await remove.mutateAsync({
        target: goal.id,
        question: `Delete “${goal.title}” and its progress? Your sketches and course progress will stay.`,
        input: { params: { id: goal.id }, query: { revision: String(goal.revision) } },
      });
      if (ok) {
        toast.success("Goal deleted");
        close();
      }
    } catch (e) {
      await fail(e);
    }
  };
  const canChooseSketch = sketches.data?.items.some((s) => s.id === values.sketchId);
  return (
    <Drawer
      open
      title={current ? "Edit goal" : "New goal"}
      width={540}
      onClose={() => {
        if (!busy) close();
      }}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          {current && (
            <Button
              variant="link"
              className="mr-auto text-danger"
              onClick={() => void discard(current)}
              disabled={busy}
            >
              Delete goal
            </Button>
          )}
          <Button disabled={busy} onClick={() => close()}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="goal-editor"
            loading={create.isPending || edit.isPending}
            disabled={busy}
            variant="primary"
          >
            {creatingSketch
              ? current
                ? "Save and create sketch"
                : "Create goal and sketch"
              : current
                ? "Save changes"
                : "Create goal"}
          </Button>
        </div>
      }
    >
      <form
        id="goal-editor"
        className="flex flex-col gap-5 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className={label}>
          Goal name
          <input
            data-autofocus
            value={values.title}
            onChange={(e) => update({ title: e.target.value })}
            required
            maxLength={100}
            placeholder={kinds[values.kind].placeholder}
            className={input}
          />
        </label>
        <div>
          {!current && !values.source && (
            <label className={label}>
              Track by
              <select
                className={input}
                value={values.kind}
                onChange={(e) => {
                  const kind = e.target.value as GoalKind;
                  update({ kind, target: kinds[kind].target });
                }}
              >
                {Object.entries(kinds).map(([id, k]) => (
                  <option key={id} value={id}>
                    {k.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p className="mt-1 text-sm text-text-2">{kinds[values.kind].how}</p>
        </div>
        {project && (!values.source || sketches.data?.items.length || values.sketchId) ? (
          <div className="flex flex-col gap-3">
            <label className={label}>
              Studio sketch
              <select
                className={input}
                value={creatingSketch ? NEW_SKETCH : (values.sketchId ?? "")}
                onChange={(e) => {
                  const value = e.target.value;
                  setBlank(value === NEW_SKETCH);
                  update({ sketchId: value === NEW_SKETCH ? null : value || null });
                }}
              >
                <option value="">
                  {values.source ? "Start with the original track" : "No linked sketch"}
                </option>
                {!values.source && <option value={NEW_SKETCH}>Create a new blank sketch</option>}
                {values.sketchId && !canChooseSketch && (
                  <option value={values.sketchId}>Keep current sketch</option>
                )}
                {sketches.data?.items.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                    {s.archived ? " · archived" : ""}
                  </option>
                ))}
              </select>
            </label>
            {creatingSketch && (
              <div className="space-y-3 rounded-control border border-border p-3">
                <label className={label}>
                  Sketch title
                  <input
                    value={sketchTitle}
                    maxLength={120}
                    placeholder="Name your sketch"
                    className={input}
                    onChange={(e) => {
                      setName(e.target.value);
                      setMessage("");
                    }}
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className={label}>
                    Meter
                    <select
                      className={input}
                      value={meter}
                      onChange={(e) => setMeter(e.target.value as MeterId)}
                    >
                      {studioMeters(unlocked).map((m) => (
                        <option key={m} value={m}>
                          {meterLabel(m)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={label}>
                    Tempo
                    <input
                      type="number"
                      inputMode="numeric"
                      min={40}
                      max={240}
                      step={1}
                      required
                      value={tempo}
                      className={input}
                      onChange={(e) => setTempo(e.target.value)}
                    />
                  </label>
                </div>
                <p className="text-sm text-text-2">
                  {Number(tempo) >= 40 && Number(tempo) <= 240
                    ? `The first line sets the tempo to ${studioTempo(Number(tempo), meter)}. `
                    : ""}
                  Studio steps open this sketch.
                  {current?.sketchId && " Your previous sketch stays in Studio."}
                </p>
              </div>
            )}
          </div>
        ) : null}
        {project && values.steps.some((s) => s.destination === "transcribe") && (
          <RecordingPicker
            current={recordingOf(values)}
            choose={(id) => update({ steps: linkRecording(values.steps, id) })}
          />
        )}
        {project ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Steps</legend>
            {values.steps.map((s, i) => (
              <div key={i} className="flex items-center gap-1.5 text-sm">
                <span className="w-4 shrink-0 text-text-3">{i + 1}</span>
                <textarea
                  rows={2}
                  aria-label={`Step ${i + 1}`}
                  required
                  maxLength={200}
                  value={s.text}
                  placeholder="What will you do?"
                  onChange={(e) => step(i, { text: e.target.value })}
                  className="min-w-0 flex-1 rounded-control border border-control-border bg-control p-2"
                />
                <select
                  aria-label={`Open step ${i + 1} in`}
                  value={s.destination}
                  onChange={(e) => step(i, { destination: e.target.value as GoalStep["destination"] })}
                  className="w-[30%] max-w-36 rounded-control border border-control-border bg-control px-2 py-2"
                >
                  {Object.entries(places).map(([id, p]) => (
                    <option key={id} value={id}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <IconButton
                  label={`Remove step ${i + 1}`}
                  icon={<X className="size-4" aria-hidden />}
                  disabled={values.steps.length === 1}
                  onClick={() => update({ steps: values.steps.filter((_, idx) => idx !== i) })}
                />
              </div>
            ))}
            {values.steps.length < 12 && (
              <Button
                className="self-start"
                size="sm"
                variant="ghost"
                icon={<Plus className="size-4" aria-hidden />}
                onClick={() => update({ steps: [...values.steps, emptyStep()] })}
              >
                Add step
              </Button>
            )}
          </fieldset>
        ) : (
          <label className={label}>
            Target number of {kinds[values.kind].unit}s
            <input
              type="number"
              min={1}
              max={365}
              value={values.target ?? ""}
              onChange={(e) => update({ target: e.target.value ? e.target.valueAsNumber : null })}
              className={input}
              required
            />
          </label>
        )}
        <label className={label}>
          Target date (optional)
          <input
            type="date"
            className={input}
            value={values.targetDate ?? ""}
            onChange={(e) => update({ targetDate: e.target.value || null })}
          />
        </label>
        <label className={label}>
          Note (optional)
          <textarea
            className={input}
            rows={3}
            maxLength={500}
            placeholder="What do you want to hear?"
            value={values.note}
            onChange={(e) => update({ note: e.target.value })}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={values.pinned}
            onChange={(e) => update({ pinned: e.target.checked })}
          />
          Pin to Today in place of any other goal
        </label>
      </form>
      {message && (
        <div
          role="alert"
          className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 bg-surface px-5 py-3 text-sm text-issue"
        >
          <span>{message}</span>
          {conflictGoal && (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                set(conflictGoal);
                setCurrent(conflictGoal);
                setConflictGoal(null);
                setBlank(false);
                setName(null);
                setMessage("");
              }}
            >
              Load latest version
            </Button>
          )}
        </div>
      )}
    </Drawer>
  );
}
