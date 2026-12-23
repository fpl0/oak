// One hook for the voice state every surface shares (contracts §8.2, §8.5): Quiet mode and the tolerance
// ladder, read from `GET /voice` and written through `PUT /voice/quiet` and `PUT /voice/ladder`. While the
// server answers those with the typed 501 (docs/design/wave3.md §4.1) — or on an older server — it reads and
// writes the profile instead, which has always carried `quiet` and the tolerance, so the switch never dead-ends.
// Lessons, drills and the mic chip can use it as is: `useVoice().quiet.quiet` is the one answer to "may I ask
// for the mic?".
import { OakApiError, type Profile, type VoiceLadderSet, type VoiceState } from "@oak/api";
import { api } from "../lib/api.ts";
import { useProfile, useVoiceLadder, useVoiceQuiet, useVoiceState } from "../lib/queries.ts";
import { useUpdateProfile } from "../lib/settings.ts";
import { toast } from "../ui/kit/Toast.tsx";
import { quietChosen } from "./logic.ts";
import { isNotBuilt, type LadderView, ladderViewOf, type QuietView, quietViewOf } from "./state.ts";
import { announceQuiet } from "./sync.ts";

export interface Voice {
  /** Loaded: the profile has arrived (and `GET /voice` answered or is known to be missing). */
  ready: boolean;
  /** Where the values come from. */
  source: "server" | "profile";
  profile: Profile | null;
  state: VoiceState | null;
  quiet: QuietView;
  ladder: LadderView;
  pending: boolean;
  setQuiet(quiet: boolean, scope: "today" | "always"): Promise<void>;
  setLadder(body: VoiceLadderSet): Promise<void>;
}

const NO_PROFILE: Pick<Profile, "quiet" | "inputKind" | "singToleranceCents" | "singTolMode"> = {
  quiet: false,
  inputKind: "builtin",
  singToleranceCents: 70,
  singTolMode: "auto",
};

export function useVoice(): Voice {
  const profileQ = useProfile();
  const voiceQ = useVoiceState();
  const quietM = useVoiceQuiet();
  const ladderM = useVoiceLadder();
  const profileUpdate = useUpdateProfile();
  const state = voiceQ.data ?? null;
  const server = state !== null;
  const profile = profileQ.data ?? null;
  const p = profile ?? NO_PROFILE;
  const settled = voiceQ.isSuccess || voiceQ.isError;

  // An old voice write must never get a second chance via the restored profile.
  function canFallback(error: unknown, revision: string | undefined) {
    if (revision !== api().courseRevision || (error instanceof OakApiError && error.code === "conflict"))
      return false;
    return isNotBuilt(error) || (!server && voiceQ.isError);
  }

  async function setQuiet(quiet: boolean, scope: "today" | "always") {
    const revision = api().courseRevision;
    try {
      await quietM.mutateAsync({ body: { quiet, scope } });
      if (revision === api().courseRevision) announceQuiet(quiet);
    } catch (e) {
      if (canFallback(e, revision)) {
        // The profile keeps Quiet mode until it is switched off ("today" cannot lapse on its own there).
        profileUpdate.set({ quiet });
        return;
      }
      toast.error("Quiet mode wasn't changed", e instanceof Error ? e.message : undefined);
    }
  }

  async function setLadder(body: VoiceLadderSet) {
    const revision = api().courseRevision;
    try {
      await ladderM.mutateAsync({ body });
    } catch (e) {
      if (canFallback(e, revision)) {
        if (body.mode === "auto") profileUpdate.set({ singTolMode: "auto" });
        else if (body.mode === "fixed" && body.cents !== undefined)
          profileUpdate.set({ singTolMode: "fixed", singToleranceCents: body.cents });
        return;
      }
      toast.error("The tolerance wasn't changed", e instanceof Error ? e.message : undefined);
    }
  }

  return {
    ready: profileQ.isSuccess && settled,
    source: server ? "server" : "profile",
    profile,
    state,
    quiet: quietViewOf(state, p),
    ladder: ladderViewOf(state?.ladder ?? null, p),
    pending: quietM.isPending || ladderM.isPending || profileUpdate.pending,
    setQuiet,
    setLadder,
  };
}

/**
 * Quiet mode as the learner chose it ("just for today" in Settings, or until switched off), read where onboarding
 * and the set-up parts decide whether to ask for the mic: a choice made in another tab reaches them through
 * `useVoiceSync` (voice/sync.ts) and the shared `GET /voice` query. "No microphone yet" is not a choice (see
 * `quietChosen`).
 */
export function useQuietChosen(profile: Pick<Profile, "quiet">): boolean {
  const voiceQ = useVoiceState();
  return quietChosen(voiceQ.data ?? null, profile);
}
