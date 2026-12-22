import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { OnboardingPatch, OnboardingState, Profile } from "@oak/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const savedPatches: OnboardingPatch[] = [];
let saveImpl: (p: OnboardingPatch) => Promise<void> = async (p) => {
  savedPatches.push(p);
};
let profileUpdated = 0;
const navigated: unknown[] = [];

const CODA_STATE: OnboardingState = {
  step: "coda",
  completed: [
    "welcome",
    "loop",
    "edit",
    "react",
    "prefs",
    "tutor",
    "headphones",
    "mic",
    "range",
    "latency",
    "first-sing",
    "sketch",
  ],
  skipped: [],
  firstEdit: 2,
  sketchId: "sk_1",
  startedAt: "2026-11-10T10:00:00.000Z",
  finishedAt: null,
};

const PROFILE: Profile = {
  id: 1,
  targetMinutes: 15,
  quiet: false,
  onboardedAt: null,
  inputKind: "mic",
  outputKind: "headphones",
  tapLatencyMs: 25,
  tapJitterMs: 5,
  singLatencyMs: 60,
  voiceLowMidi: 48,
  voiceHighMidi: 72,
  preferredTonic: "C",
  learningStyle: "balanced",
  solfege: "syllables",
  lenses: { degrees: true, solfege: true, noteNames: false },
  updatedAt: "2026-11-10T10:00:00.000Z",
} as unknown as Profile;

mock.module("@tanstack/react-router", () => ({
  Link: ({ children }: { children: unknown }) => children,
  useNavigate: () => async (to: unknown) => {
    navigated.push(to);
  },
}));
mock.module(new URL("../lib/nav.ts", import.meta.url).pathname, () => ({
  usePageTitle: () => {},
}));
const realQueries = await import("../lib/queries.ts");
mock.module(new URL("../lib/queries.ts", import.meta.url).pathname, () => ({
  ...realQueries,
  useProfile: () => ({ data: PROFILE, isError: false }),
  useProfileUpdate: () => ({
    isPending: false,
    mutateAsync: async () => {
      profileUpdated++;
      return PROFILE;
    },
  }),
  useTutorStatus: () => ({ data: { tutor: "off", active: null } }),
  useBootstrap: () => ({ data: { day: "2026-11-10" } }),
}));
mock.module(new URL("./persist.ts", import.meta.url).pathname, () => ({
  onboardingStore: {
    load: async () => ({ state: CODA_STATE, source: "server" as const }),
    save: async (p: OnboardingPatch) => {
      await saveImpl(p);
      return { ...CODA_STATE, ...p };
    },
  },
}));
mock.module(new URL("../voice/sync.ts", import.meta.url).pathname, () => ({ useVoiceSync: () => {} }));
mock.module(new URL("../voice/use-voice.ts", import.meta.url).pathname, () => ({
  useVoice: () => ({ quiet: { quiet: false, reason: null }, setQuiet: async () => {} }),
  useQuietChosen: () => false,
}));
mock.module(new URL("../voice/parts/FirstSingPart.tsx", import.meta.url).pathname, () => ({
  FirstSingPart: () => null,
}));
mock.module(new URL("../voice/parts/HeadphonesPart.tsx", import.meta.url).pathname, () => ({
  HeadphonesPart: () => null,
}));
mock.module(new URL("../voice/parts/LatencyPart.tsx", import.meta.url).pathname, () => ({
  LatencyPart: () => null,
}));
mock.module(new URL("../voice/parts/MicPart.tsx", import.meta.url).pathname, () => ({
  MicPart: () => null,
}));
mock.module(new URL("../voice/parts/RangePart.tsx", import.meta.url).pathname, () => ({
  RangePart: () => null,
}));
mock.module(new URL("./LoopStage.tsx", import.meta.url).pathname, () => ({ LoopStage: () => null }));
mock.module(new URL("./SoundGate.tsx", import.meta.url).pathname, () => ({
  SoundGate: ({ children }: { children: unknown }) => children,
}));
mock.module(new URL("./screens/SketchScreen.tsx", import.meta.url).pathname, () => ({
  SketchScreen: () => null,
}));
mock.module(new URL("./screens/TutorScreen.tsx", import.meta.url).pathname, () => ({
  TutorScreen: () => null,
}));
mock.module(new URL("./screens/PrefsScreen.tsx", import.meta.url).pathname, () => ({
  PrefsScreen: () => null,
}));
mock.module(new URL("./screens/WelcomeScreen.tsx", import.meta.url).pathname, () => ({
  WelcomeScreen: () => null,
}));
mock.module(new URL("./loop.ts", import.meta.url).pathname, () => ({
  ONBOARDING_LOOP: 's("bd")',
  withEdit: (c: string) => c,
}));
mock.module(new URL("../ui/shell/focus-header.ts", import.meta.url).pathname, () => ({
  useFocusHeaderContent: () => {},
}));
mock.module(new URL("../workbench/index.ts", import.meta.url).pathname, () => ({}));
mock.module(new URL("./screens/CodaScreen.tsx", import.meta.url).pathname, () => ({
  CodaScreen: ({ onFinish, finishing }: { onFinish: (id?: string) => void; finishing: boolean }) => (
    <div data-testid="coda-screen">
      <button type="button" data-testid="finish-btn" disabled={finishing} onClick={() => onFinish()}>
        Finish
      </button>
    </div>
  ),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { OnboardingFlow } = await import("./OnboardingFlow.tsx");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
beforeEach(() => {
  savedPatches.length = 0;
  profileUpdated = 0;
  navigated.length = 0;
  saveImpl = async (p) => {
    savedPatches.push(p);
  };
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
  });

test("returning to Today can read the saved step before its next fetch", async () => {
  const client = new QueryClient();
  const key = realQueries.apiKey("onboarding.get");
  client.setQueryData(key, CODA_STATE);
  const root = createRoot(container);
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <OnboardingFlow param="react" />
      </QueryClientProvider>,
    ),
  );
  await settle();
  expect(client.getQueryData<OnboardingState>(key)?.step).toBe("react");
  expect(client.getQueryData<OnboardingState>(key)?.firstEdit).toBe(2);
  act(() => root.unmount());
  client.clear();
});

describe("OnboardingFlow finish()", () => {
  test("saves once without a duplicate PUT and keeps learner on Coda when save fails", async () => {
    let fail = true;
    saveImpl = async (p) => {
      savedPatches.push(p);
      if (fail) throw new Error("server down");
    };

    const root = createRoot(container);
    act(() =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <OnboardingFlow param="coda" />
        </QueryClientProvider>,
      ),
    );
    await settle();

    // First attempt fails -> stays on CodaScreen (NOT onboarding-finished)
    const btn = container.querySelector('[data-testid="finish-btn"]') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    act(() => btn.click());
    await settle();
    expect(savedPatches).toHaveLength(1);
    expect(container.querySelector('[data-testid="coda-screen"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="onboarding-finished"]')).toBeNull();
    expect(profileUpdated).toBe(0);

    // Retry succeeds -> exactly one additional save (no duplicate concurrent PUT from auto-save effect!)
    fail = false;
    act(() => (container.querySelector('[data-testid="finish-btn"]') as HTMLButtonElement).click());
    await settle();
    expect(savedPatches).toHaveLength(2);
    expect(savedPatches[1]?.finished).toBe(true);
    expect(profileUpdated).toBe(1);
    expect(navigated).toEqual([{ to: "/" }]);

    act(() => root.unmount());
  });
});
