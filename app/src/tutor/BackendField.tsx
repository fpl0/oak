import { BACKEND_IDS, type TutorSettings } from "@oak/api";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { callApi } from "../lib/api.ts";
import { useBootstrap, useSettingsPut } from "../lib/queries.ts";
import { Select } from "../ui/kit/Field.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { PROVIDERS } from "./providers.ts";

export function useInvalidateTutor() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      ["health", "tutor.status", "tutor.usage", "bootstrap"].map((n) =>
        qc.invalidateQueries({ queryKey: ["api", n] }),
      ),
    );
}

/** A forced probe is a one-off action. Normal polling must keep using the cached status. */
export function useRecheckTutor() {
  const invalidate = useInvalidateTutor();
  const [checking, setChecking] = useState(false);
  const recheck = async () => {
    setChecking(true);
    try {
      await callApi("tutor.status", { query: { refresh: "1" } });
      await invalidate();
    } catch (e) {
      toast.error("The tutor could not be checked", e instanceof Error ? e.message : undefined);
    } finally {
      setChecking(false);
    }
  };
  return { checking, recheck };
}

export function BackendField() {
  const id = useId();
  const describedBy = useId();
  const current = useBootstrap().data?.settings.tutor;
  const put = useSettingsPut();
  const invalidate = useInvalidateTutor();
  if (!current) return null;
  return (
    <div className="flex flex-col gap-2 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="font-medium" htmlFor={id}>
          Tutor provider
        </label>
        <Select<TutorSettings["backend"]>
          id={id}
          describedBy={describedBy}
          value={current.backend}
          disabled={put.isPending}
          options={[
            { value: "auto", label: "Auto" },
            ...BACKEND_IDS.map((value) => ({ value, label: PROVIDERS[value].label })),
            { value: "off", label: "Off" },
          ]}
          onChange={(backend) =>
            put.mutate(
              { params: { key: "tutor" }, body: { value: { ...current, backend } } },
              {
                onSuccess: invalidate,
                onError: (e) => toast.error("That setting wasn't saved", e.message),
              },
            )
          }
        />
      </div>
      <p className="max-w-[72ch] text-sm text-text-2" id={describedBy}>
        Auto tries your Anthropic API key, then Claude CLI. Codex and Google Antigravity only receive
        questions and lesson context if you choose them.
      </p>
    </div>
  );
}
