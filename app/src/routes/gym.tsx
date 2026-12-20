import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/gym")({
  beforeLoad: () => {
    throw redirect({ to: "/practice", search: {}, replace: true });
  },
});
