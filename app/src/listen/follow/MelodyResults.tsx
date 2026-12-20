import type { melodyProgress } from "./progress.ts";

export function MelodyResults({ results }: { results: NonNullable<ReturnType<typeof melodyProgress>> }) {
  const { solo, mix, bandFirst, tuned, untuned, revisions } = results;
  const row = (label: string, r: typeof solo) => (
    <tr className="border-t border-border">
      <th scope="row" className="py-2 text-left font-normal">
        {label}
      </th>
      <td>
        {r.directions}/{r.pairs}
      </td>
      <td>
        {r.intervals}/{r.pairs}
      </td>
      <td>
        {r.exact}/{r.notes}
      </td>
    </tr>
  );
  return (
    <>
      <p>
        First tries before feedback ·{" "}
        {solo.attempts === 1 ? "one complete pair" : `${solo.attempts} complete pairs`} on this device
      </p>
      <table className="w-full text-center tabular-nums text-sm">
        <caption className="sr-only">First tries before any corrections</caption>
        <thead>
          <tr>
            <th scope="col" className="pb-1 text-left">
              Heard
            </th>
            <th scope="col">Direction</th>
            <th scope="col">Jumps</th>
            <th scope="col">Pitches</th>
          </tr>
        </thead>
        <tbody>
          {row("Alone", solo)}
          {row("In the band", mix)}
        </tbody>
      </table>
      <p className="text-text-2">
        Each line has two moves and three notes. Direction counts up, down or repeat. Jumps also need the
        right distance. Pitches include the octave.
      </p>
      {solo.shape + mix.shape > solo.placed + mix.placed && (
        <p>
          You kept both jumps on {solo.shape + mix.shape} of {mix.attempts + solo.attempts} lines.{" "}
          {solo.shape + mix.shape - solo.placed - mix.placed === 1
            ? "One of those lines starts"
            : `${solo.shape + mix.shape - solo.placed - mix.placed} of those lines start`}{" "}
          on a different pitch. Use a reference note to place the whole shape.
        </p>
      )}
      <details className="space-y-2 text-text-2">
        <summary className="cursor-pointer font-medium text-link">Reference pitches and revisions</summary>
        <p>
          You kept the band take first in {bandFirst} of {mix.attempts} pairs. One note changes between the
          two lines.
        </p>
        {tuned.attempts > 0 && (
          <p>
            After a reference pitch, {tuned.exact} of {tuned.notes} notes matched on the first try.
          </p>
        )}
        {untuned.attempts > 0 && (
          <p>
            Without using this line’s reference controls, {untuned.exact} of {untuned.notes} notes matched on
            the first try.
          </p>
        )}
        {tuned.attempts > 0 && untuned.attempts > 0 && (
          <p>These were different attempts. You may have known some tunes already.</p>
        )}
        {revisions && (
          <p>
            For the {revisions.before.attempts === 1 ? "one line" : `${revisions.before.attempts} lines`} you
            revised, {revisions.before.exact} of {revisions.before.notes} notes matched at first and{" "}
            {revisions.after} matched on the latest check.{" "}
            {revisions.untimed
              ? "Older takes may include help used after checking. "
              : "Help counts up to each line’s latest check. "}
            {revisions.listening > 0 &&
              `Listening tools used on ${revisions.listening} of ${revisions.before.attempts} lines. `}
            {revisions.shown > 0
              ? `Written notes opened for ${revisions.shown} of ${revisions.before.attempts} lines.`
              : "You kept the written notes hidden on those lines through the latest check."}
          </p>
        )}
      </details>
      <p>
        <strong className="font-medium">From round {results.round}</strong> · {results.last}
      </p>
    </>
  );
}
