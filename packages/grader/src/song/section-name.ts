// One reading for a learner's arrange() labels in the editor, grader and Band.
// Only a final capitalised number word is a suffix. A name such as bassDrone
// must never be split into "dr" and "one".
const NUMBER_WORDS = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** melChorusTwo and bassChorus2 play the same variant. Both belong to the chorus. */
export function sectionName(identifier: string | null): { tag: string; label: string } | null {
  if (!identifier || identifier === "silence") return null;
  const n = NUMBER_WORDS.findIndex((word) => identifier.length > word.length && identifier.endsWith(word));
  const name = n === -1 ? identifier : identifier.slice(0, -(NUMBER_WORDS[n]?.length ?? 0)) + String(n + 1);
  const match = /^[a-z][a-z0-9]*?([A-Z][A-Za-z0-9]*)$/.exec(name);
  const tag = (match?.[1] ?? name).toLowerCase();
  return { tag, label: tag.replace(/\d+$/, "") || tag };
}
