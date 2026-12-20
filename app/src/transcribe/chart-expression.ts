// The chart edits just the quoted bar pattern. A different voicing, instrument,
// effect chain, pickup, or a note to oneself on the same line belongs to the writer.
const simple = /^(chord|note)\(\s*"([^"]*)"\s*\)(.*)$/;
const defaultTail = '.voicing().s("piano").gain(.6)';

export function chartCells(body: string, bars: number, paired: boolean): string[] | null {
  const match = simple.exec(body);
  if (!match) return null;
  const raw = match[2]?.trim() ?? "";
  const inner = raw.startsWith("<") && raw.endsWith(">") ? raw.slice(1, -1) : raw;
  if (inner === raw && bars > 1 && !/^~+$/.test(inner)) return null;
  if (match[1] === "note" && !/^[~\s]+$/.test(inner)) return null;
  const cells = inner.match(/\[[^\]]*\]|\S+/g) ?? [];
  if (cells.length !== bars || !cells.length) return null;
  const chart: string[] = [];
  for (const cell of cells) {
    if (cell === "~") chart.push("");
    else if (/^[A-Ga-g][a-zA-Z0-9#♯♭+°ø-]*$/.test(cell)) chart.push(cell);
    else if (paired && /^\[[A-Ga-g][a-zA-Z0-9#♯♭+°ø-]*\s+[A-Ga-g][a-zA-Z0-9#♯♭+°ø-]*\]$/.test(cell))
      chart.push(cell.slice(1, -1).trim().replace(/\s+/, " "));
    else return null;
  }
  return chart;
}

export function chartLine(body: string, pattern: string): string {
  const match = simple.exec(body);
  const rest = /^[<>~\s]+$/.test(pattern);
  const tail = match?.[3] ?? "";
  if (match?.[1] === "chord" && (!rest || !tail.startsWith(defaultTail))) return `chord("${pattern}")${tail}`;
  if (rest)
    return `note("${pattern}")${tail.startsWith(defaultTail) ? tail.slice(defaultTail.length) : tail}`;
  return `chord("${pattern}")${tail.trimStart().startsWith(".") ? ".voicing()" : defaultTail}${tail}`;
}
