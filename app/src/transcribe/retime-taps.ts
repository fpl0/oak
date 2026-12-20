import type { TapVoice } from "./tapped-line.ts";

const single = /^(?:[a-g](?:s|f|b|#)?[0-8]|~)(?:@[1-9]\d?)?$/i;

/** A single, explicit bar for every bar of the draft. A shorter pattern
 * repeats and changing one token would change other bars. Decline nested
 * and time-transformed patterns, unknown syntax and multiple voices. */
export function retimeBar(code: string, voice: TapVoice, index: number, bars: number, tapped: string) {
  if (voice === "drums" || index < 0 || index >= bars || bars > 64 || /\/\*|`/.test(code)) return null;
  const lines = [...code.matchAll(new RegExp(`^[ \\t]*${voice}[ \\t]*:.*$`, "gm"))];
  if (lines.length !== 1) return null;
  const line = lines[0];
  if (!line || /^\s*\./.test(code.slice(line.index + line[0].length))) return null;
  const literal =
    /^[ \t]*(?:melody|bass)[ \t]*:\s*note\(\s*(["'])<([^<>"]+)>\1\s*\)(?:\.(?:s\(["'][\w-]+["']\)|(?:gain|pan|room|lpf)\([\d.]+\)))*\s*;?\s*(?:\/\/.*)?$/.exec(
      line[0],
    );
  const sequence = literal?.[2];
  if (!sequence) return null;
  const body = line.index + line[0].indexOf("<") + 1;
  let at = 0,
    end = 0;
  let cell: { text: string; from: number; pitches: string[] } | null = null;
  for (const match of sequence.matchAll(/\[[^[\]]+\]|[^\s[\]]+/g)) {
    if (sequence.slice(end, match.index).trim() || (end && end === match.index)) return null;
    const text = match[0];
    const grouped = text.startsWith("[");
    const tokens = (grouped ? text.slice(1, -1) : text).trim().split(/\s+/);
    if (!tokens.every((t) => single.test(t)) || (!grouped && text.includes("@"))) return null;
    if (at === index)
      cell = {
        text,
        from: body + match.index,
        pitches: tokens.filter((t) => !t.startsWith("~")).map((t) => t.split("@")[0] ?? ""),
      };
    end = match.index + text.length;
    at++;
  }
  if (!cell || at !== bars || sequence.slice(end).trim()) return null;
  const notes = cell.pitches;
  const slots = tapped.split(" ");
  if (
    !slots.every((t) => /^(?:c[34]|~)(?:@[1-9]\d?)?$/.test(t)) ||
    !notes.length ||
    slots.filter((t) => !t.startsWith("~")).length !== notes.length
  )
    return null;
  let pitch = 0;
  const replacement =
    "[" +
    slots.map((t) => (t.startsWith("~") ? t : t.replace(/^[a-g]\d/, () => notes[pitch++] ?? ""))).join(" ") +
    "]";
  if (replacement === cell.text) return null;
  return {
    code,
    before: cell.text,
    after: replacement,
    from: cell.from,
    next: code.slice(0, cell.from) + replacement + code.slice(cell.from + cell.text.length),
  };
}
