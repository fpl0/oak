/** A mini-notation string may contain several alternatives. Count the longest,
 * including repeated entries, without splitting the steps inside a group. */
export function miniAlternationBars(text: string): number {
  let most = 1;
  let depth = 0;
  let angle = -1;
  let count = 0;
  let token = "";
  const flush = () => {
    const t = token.trim();
    if (t) {
      const rep = /!(\d+)$/.exec(t);
      count += rep ? Number(rep[1]) : 1;
    }
    token = "";
  };
  for (const ch of text) {
    if ("<[{(".includes(ch)) {
      if (ch === "<" && angle < 0) {
        angle = depth;
        count = 0;
      }
      depth++;
      if (angle >= 0 && depth - 1 > angle) token += ch;
      continue;
    }
    if (">]})".includes(ch)) {
      depth--;
      if (ch === ">" && depth === angle) {
        flush();
        most = Math.max(most, count);
        angle = -1;
        continue;
      }
      if (angle >= 0) token += ch;
      continue;
    }
    if (angle >= 0 && depth === angle + 1 && /\s/.test(ch)) flush();
    else if (angle >= 0) token += ch;
  }
  return most;
}

/**
 * The bars a code's longest `<…>` alternation takes (one entry a bar, `x!n` counting n; `.slow()` ignored), at most
 * 64: how long the chord changes run before they repeat, read from the text (the analysis only queries the loop).
 */
export function alternationBars(code: string): number {
  let most = 1;
  for (const m of code.matchAll(/"([^"]*)"/g)) {
    const text = m[1] as string;
    most = Math.max(most, miniAlternationBars(text));
  }
  return Math.min(64, most);
}
