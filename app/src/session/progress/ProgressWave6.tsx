// Progress in Wave 6: the advanced tracks as open branches with their honest note (tracks-model.ts), and, from the
// day the core is complete, the line that stays (finale-model.ts `progressEnding`): one entry, not a banner, with
// the way back to the ending, the record and the Oak.
import { Link } from "@tanstack/react-router";
import { Card } from "../../ui/kit/basics.tsx";
import { FINALE_COPY, type ProgressEnding } from "../finale-model.ts";

/** The permanent record of the ending: its title, its date, the road, and three links. */
export function EndingEntry({ ending }: { ending: ProgressEnding }) {
  const [open, play, oak] = FINALE_COPY.progressLinks;
  return (
    <Card className="border-accent/50 bg-lane-in p-4" data-testid="progress-ending">
      <p className="text-sm text-text-2" data-testid="progress-ending-date">
        {ending.dateLine}
      </p>
      <h2 className="font-display text-h2">{ending.title}</h2>
      {ending.road && <p className="mt-1 text-text-2">{ending.road}</p>}
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <Link
          to="/session/coda"
          search={{ ending: 1 }}
          className="text-link underline-offset-2 hover:underline"
          data-testid="open-ending"
        >
          {open}
        </Link>
        <Link to="/album" className="text-link underline-offset-2 hover:underline">
          {play}
        </Link>
        <Link to="/oak" search={{ view: "tree" }} className="text-link underline-offset-2 hover:underline">
          {oak}
        </Link>
      </p>
    </Card>
  );
}
