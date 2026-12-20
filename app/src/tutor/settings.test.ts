import { describe, expect, test } from "bun:test";
import { apiBackendWired, keySaveToast, mayHaveKey } from "./TutorSettings.tsx";

describe("Settings › Tutor: Remove saved key", () => {
  const api = (reason: string | null) => ({
    backends: [
      {
        id: "anthropic-api" as const,
        wired: true,
        ok: reason === null,
        active: false,
        reason,
        guidance: null,
        billing: "api" as const,
      },
    ],
  });

  test("offered only when the API backend may have a key", () => {
    expect(mayHaveKey(api(null))).toBe(true);
    expect(mayHaveKey(api("invalid_key"))).toBe(true);
    expect(mayHaveKey(api("unreachable"))).toBe(true);
    expect(mayHaveKey(api("missing_key"))).toBe(false);
    expect(mayHaveKey(api("not_installed"))).toBe(false);
    expect(mayHaveKey(undefined)).toBe(false);
    expect(mayHaveKey({ backends: [] })).toBe(false);
  });

  test("apiBackendWired hides API key controls when anthropic-api is not wired (e.g. fake-tutor build)", () => {
    expect(apiBackendWired(undefined)).toBe(true);
    expect(apiBackendWired(api("missing_key"))).toBe(true);
    expect(
      apiBackendWired({
        backends: [
          {
            id: "anthropic-api",
            wired: false,
            ok: false,
            active: false,
            reason: "not_installed",
            guidance: "The API backend is not part of this build.",
            billing: "api",
          },
        ],
      }),
    ).toBe(false);
  });

  test("keySaveToast reports invalid_key as not saved rather than saved", () => {
    expect(keySaveToast("ready")).toEqual({
      tone: "success",
      title: "Key saved",
      body: "The tutor is ready.",
    });
    const invalid = keySaveToast("invalid_key");
    expect(invalid.tone).toBe("error");
    expect(invalid.title).toContain("Key not saved");
    expect(invalid.title).not.toContain("Key saved");
    expect(keySaveToast("unreachable")).toMatchObject({
      tone: "error",
      title: "Key saved, but not usable",
    });
  });
});

import { tutorName, usageCost } from "./providers.ts";

describe("Provider names and monthly spending", () => {
  test("a stored message keeps its own author and an unknown one is neutral", () => {
    expect(tutorName("anthropic-api")).toBe("Claude");
    expect(tutorName("claude-cli")).toBe("Claude");
    expect(tutorName("codex-cli")).toBe("Codex");
    expect(tutorName("agy-cli")).toBe("Antigravity");
    expect(tutorName(null)).toBe("Tutor");
  });
  test("external CLI usage never implies a zero charge or a Claude subscription", () => {
    for (const activeBackend of ["codex-cli", "agy-cli"] as const) {
      const cost = usageCost({ activeBackend, costUsd: 0, includedInPlan: false });
      expect(cost.api).toBe(false);
      expect(cost.text).toContain("account");
      expect(cost.text).not.toContain("$");
      expect(cost.text).not.toContain("Claude");
    }
  });
  test("switching providers preserves the separate Anthropic API estimate", () => {
    expect(usageCost({ activeBackend: "codex-cli", costUsd: 1.75, includedInPlan: true })).toEqual({
      api: true,
      text: "Managed by your OpenAI account · Included in your Claude plan · Anthropic API ≈ $1.75 (estimate)",
    });
  });
});
