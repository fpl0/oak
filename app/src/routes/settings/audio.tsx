// Settings › Audio route (thin wrapper so TanStack Router autoCodeSplitting splits the audio view lazily).
import { createFileRoute } from "@tanstack/react-router";
import { AudioSettings } from "./-audio-view.tsx";

export const Route = createFileRoute("/settings/audio")({ component: AudioSettings });
