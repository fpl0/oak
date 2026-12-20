import { createFileRoute } from "@tanstack/react-router";
import { GoalsPage } from "../goals/GoalsPage.tsx";
export const Route = createFileRoute("/goals")({ component: GoalsPage });
