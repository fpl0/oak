import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/songs")({
  beforeLoad: () => {
    throw redirect({ to: "/album", replace: true });
  },
});
