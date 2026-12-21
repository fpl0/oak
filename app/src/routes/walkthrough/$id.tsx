import { createFileRoute } from "@tanstack/react-router";
import { WalkthroughPage } from "../../walkthrough/WalkthroughPage.tsx";

export const Route = createFileRoute("/walkthrough/$id")({ component: WalkthroughRoute });

function WalkthroughRoute() {
  const { id } = Route.useParams();
  return <WalkthroughPage key={id} id={id} />;
}
