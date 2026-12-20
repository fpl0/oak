import type { Goal } from "@oak/api";
import { useProfile, useVoiceState } from "../lib/queries.ts";
import { quietProjectPrompt } from "./project-prompts.ts";

export function ProjectPrompt({ text, goal }: { text: string; goal?: Goal }) {
  const voice = useVoiceState();
  const profile = useProfile();
  const quiet = voice.data?.quiet ?? profile.data?.quiet ?? false;
  const fromOak = !goal || goal.source || (goal.sketchId && goal.note?.startsWith("Write a variation on "));
  return <>{quiet && fromOak ? quietProjectPrompt(text) : text}</>;
}
