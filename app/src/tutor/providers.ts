import type { BackendId, TutorUsageReport } from "@oak/api";

export const PROVIDERS = {
  "anthropic-api": { name: "Claude", label: "Anthropic API", billing: "Billed to your Anthropic API key" },
  "claude-cli": { name: "Claude", label: "Claude CLI", billing: "Included in your Claude plan" },
  "codex-cli": { name: "Codex", label: "Codex CLI", billing: "Managed by your OpenAI account" },
  "agy-cli": {
    name: "Antigravity",
    label: "Antigravity CLI (agy)",
    billing: "Managed by your Google account",
  },
} satisfies Record<BackendId, { name: string; label: string; billing: string }>;

/** Never attach the currently selected name to an older reply with no recorded author. */
export function tutorName(id: BackendId | null | undefined, fallback = "Tutor"): string {
  return id ? PROVIDERS[id].name : fallback;
}

export function usageCost({
  activeBackend,
  includedInPlan,
  costUsd,
}: Pick<TutorUsageReport, "activeBackend" | "includedInPlan" | "costUsd">) {
  const external = activeBackend === "codex-cli" || activeBackend === "agy-cli";
  const plan = activeBackend === "claude-cli" || (!activeBackend && includedInPlan);
  const api = costUsd > 0 || (!external && !plan);
  const lines = [];
  if (external) lines.push(PROVIDERS[activeBackend].billing);
  if (plan || includedInPlan) lines.push(PROVIDERS["claude-cli"].billing);
  if (api) lines.push(`Anthropic API ≈ $${costUsd.toFixed(2)} (estimate)`);
  return { api, text: lines.join(" · ") };
}
