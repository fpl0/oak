import "./styles/app.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { installErrorRing } from "./feedback/errors.ts";
import { bindMicDevice, bindSingLatency } from "./lib/mic-device.ts";
import { installAudioWake } from "./lib/oak.ts";
import { apiQuery } from "./lib/queries.ts";
import { createQueryClient } from "./lib/query-client.ts";
import { useShell } from "./lib/shell-store.ts";
import { createAppRouter } from "./router.tsx";
import { installPrefsSync } from "./ui/theme/prefs.ts";

installErrorRing();

// boot.js stopped an unsupported browser before this module loaded (contracts §11.12).
const root = document.getElementById("root");
if (root && document.documentElement.dataset.unsupported !== "1") {
  installPrefsSync();
  installAudioWake();
  const queryClient = createQueryClient();
  bindMicDevice(() => queryClient.getQueryData(apiQuery("profile.get").queryKey)?.inputDeviceId ?? null);
  bindSingLatency(
    () =>
      queryClient.getQueryData(apiQuery("profile.get").queryKey)?.singLatencyMs ??
      queryClient.getQueryData(apiQuery("bootstrap").queryKey)?.profile?.singLatencyMs ??
      0,
  );
  const router = createAppRouter(queryClient);
  // Privacy (contracts §11): the mic belongs to one step. Leaving the page closes it, whoever opened it.
  let path = router.state.location.pathname;
  router.subscribe("onBeforeNavigate", ({ toLocation }) => {
    if (toLocation.pathname === path) return;
    path = toLocation.pathname;
    useShell.getState().closeMic?.();
  });
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
}
