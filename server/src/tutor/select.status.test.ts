import { describe, expect, test } from "bun:test";
import { backendStatus, reasonCode, selectBackend, setupGuidance } from "./select.ts";
import { ScriptedBackend } from "./testing/scripted-backend.ts";
import { BACKEND_IDS, type BackendId, type TutorBackend, UNAVAILABLE } from "./types.ts";

const SECRET = "sk-ant-api03-THIS-IS-THE-KEY-0123456789";

function make(api: { ok: boolean; reason?: string }, cli: { ok: boolean; reason?: string }) {
  const a = new ScriptedBackend("anthropic-api");
  const c = new ScriptedBackend("claude-cli");
  a.isAvailable = api;
  c.isAvailable = cli;
  return { "anthropic-api": a, "claude-cli": c };
}
const no = (reason: string) => ({ ok: false, reason });
const yes = { ok: true };

describe("backend status for Settings", () => {
  test("Auto recognises a temporary connection failure on the fallback provider", async () => {
    const s = await backendStatus("auto", make(no(UNAVAILABLE.missingKey), no(UNAVAILABLE.unreachable)));
    expect(s.health).toBe("unreachable");
    expect(s.guidance).toContain("connection");
    expect(s.guidance).not.toContain("Add an Anthropic API key");
  });

  test("unknown provider errors map to a connection problem in both Settings and health", async () => {
    const s = await backendStatus("claude-cli", make(yes, no("temporary upstream message")));
    expect(s.health).toBe("unreachable");
    expect(s.reason).toBe("unreachable");
    expect(s.selection.tried[0]?.reason).toBe("unreachable");
  });
  test("every backend is reported, including the one selection never had to ask", async () => {
    const backends = make(yes, no(UNAVAILABLE.notLoggedIn));
    const s = await backendStatus("auto", backends);
    expect(s.active).toBe("anthropic-api");
    expect(s.health).toBe("ready");
    expect(s.reason).toBe("auto");
    expect(s.guidance).toBeNull();
    expect(s.backends).toEqual([
      {
        id: "anthropic-api",
        wired: true,
        ok: true,
        active: true,
        reason: null,
        guidance: null,
        billing: "api",
      },
      {
        id: "claude-cli",
        wired: true,
        ok: false,
        active: false,
        reason: "not_logged_in",
        guidance: expect.stringContaining("not signed in"),
        billing: "plan",
      },
      ...(["codex-cli", "agy-cli"] as const).map((id) => ({
        id,
        wired: false,
        ok: false,
        active: false,
        reason: "not_installed",
        guidance: expect.stringContaining(id.replace("-cli", "")),
        billing: "external" as const,
      })),
    ]);
  });

  test("the active backend is always the one selectBackend picks", async () => {
    const settings = ["auto", "off", ...BACKEND_IDS] as const;
    const answers = [yes, no(UNAVAILABLE.missingKey)];
    for (const setting of settings)
      for (const api of answers)
        for (const cli of [yes, no(UNAVAILABLE.notLoggedIn)]) {
          const picked = (await selectBackend(setting, make(api, cli))).backend?.id ?? null;
          const status = await backendStatus(setting, make(api, cli));
          expect(status.active).toBe(picked);
          expect(status.backends.filter((b) => b.active).map((b) => b.id)).toEqual(picked ? [picked] : []);
          expect(status.guidance === null).toBe(picked !== null);
        }
  });

  test("off: nothing is active, but Settings still learns what is available", async () => {
    const s = await backendStatus("off", make(yes, yes));
    expect(s.active).toBeNull();
    expect(s.reason).toBe("off");
    expect(s.guidance).toContain("turned off");
    expect(s.backends.map((b) => [b.id, b.ok])).toEqual([
      ["anthropic-api", true],
      ["claude-cli", true],
      ["codex-cli", false],
      ["agy-cli", false],
    ]);
  });

  test("nothing wired, and a check that throws", async () => {
    const none = await backendStatus("auto", {});
    expect(none.backends.map((b) => [b.wired, b.reason])).toEqual(
      BACKEND_IDS.map(() => [false, "not_installed"]),
    );
    const backends = make(yes, yes);
    backends["claude-cli"].available = async () => {
      throw new Error(`spawn failed with ${SECRET}`);
    };
    const s = await backendStatus("auto", backends);
    expect(s.backends[1]).toMatchObject({ ok: false, reason: "unreachable" });
    expect(JSON.stringify(s.backends)).not.toContain(SECRET);
  });

  test("a backend's free-text reason never leaves: only codes and fixed copy do", async () => {
    const leaky = no(`401 from upstream, x-api-key: ${SECRET}`);
    for (const setting of ["auto", ...BACKEND_IDS, "off"] as const) {
      const s = await backendStatus(setting, {
        ...make(leaky, leaky),
        "codex-cli": Object.assign(new ScriptedBackend("codex-cli"), { isAvailable: leaky }),
        "agy-cli": Object.assign(new ScriptedBackend("agy-cli"), { isAvailable: leaky }),
      });
      // `selection` holds the backend objects and is not for serialising; everything else is.
      const { selection: _selection, ...publicPart } = s;
      const text = JSON.stringify(publicPart);
      expect(text).not.toContain(SECRET);
      expect(text).not.toContain("sk-ant");
      expect(text).not.toContain("upstream");
      for (const b of s.backends) expect(b.reason).toBe("unreachable");
    }
  });

  test("reason codes are a closed set", () => {
    for (const code of [...Object.values(UNAVAILABLE), "off", "setting", "auto"])
      expect(reasonCode(code)).toBe(code);
    expect(reasonCode(null)).toBe("unreachable");
    expect(reasonCode("Authorization: Bearer abc")).toBe("unreachable");
  });

  test("guidance is specific to what is missing and always says Oak works without the tutor", () => {
    const cases: [string, BackendId | null, string][] = [
      [UNAVAILABLE.missingKey, null, "API key"],
      [UNAVAILABLE.invalidKey, "anthropic-api", "rejected"],
      [UNAVAILABLE.notLoggedIn, "claude-cli", "sign in"],
      [UNAVAILABLE.notInstalled, "claude-cli", "PATH"],
      [UNAVAILABLE.notInstalled, "codex-cli", "codex"],
      [UNAVAILABLE.notLoggedIn, "codex-cli", "codex"],
      [UNAVAILABLE.notInstalled, "agy-cli", "agy"],
      [UNAVAILABLE.notLoggedIn, "agy-cli", "agy"],
      [UNAVAILABLE.notInstalled, "anthropic-api", "not part of this build"],
      [UNAVAILABLE.unreachable, null, "connection"],
      ["off", null, "turned off"],
    ];
    for (const [reason, id, needle] of cases) {
      const text = setupGuidance(reason, id);
      expect(text).toContain(needle);
      expect(text).toContain("Oak works without the tutor");
    }
  });

  test("Auto leaves external CLIs inactive even when available, explicit selections never switch providers", async () => {
    const external = {
      "codex-cli": new ScriptedBackend("codex-cli"),
      "agy-cli": new ScriptedBackend("agy-cli"),
    };
    const unavailable = make(no(UNAVAILABLE.missingKey), no(UNAVAILABLE.notInstalled));
    const auto = await backendStatus("auto", { ...unavailable, ...external });
    expect(auto.active).toBeNull();
    expect(auto.selection.tried.map((b) => b.id)).toEqual(["anthropic-api", "claude-cli"]);
    expect(auto.backends.filter((b) => b.ok).map((b) => b.id)).toEqual(["codex-cli", "agy-cli"]);
    for (const id of ["codex-cli", "agy-cli"] as const) {
      const all = { ...make(yes, yes), ...external };
      expect((await backendStatus(id, all)).active).toBe(id);
      external[id].isAvailable = no(UNAVAILABLE.notLoggedIn);
      const off = await backendStatus(id, all);
      expect(off.active).toBeNull();
      expect(off.selection.tried).toEqual([{ id, ok: false, reason: "not_logged_in" }]);
      expect(off.guidance).toContain(id.replace("-cli", ""));
      external[id].isAvailable = yes;
    }
  });

  test("an explicit setting that is unavailable explains THAT backend", async () => {
    const s = await backendStatus("claude-cli", make(yes, no(UNAVAILABLE.notInstalled)));
    expect(s.active).toBeNull();
    expect(s.reason).toBe("not_installed");
    expect(s.guidance).toContain("Claude Code was not found");
    // The other backend is usable, and Settings can say so.
    expect((s.backends[0] as { ok: boolean }).ok).toBe(true);
    const typed: TutorBackend | null = s.selection.backend;
    expect(typed).toBeNull();
  });
});
