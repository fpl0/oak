/** The same concept can be named by both a skill ("Bass–kick lock,
 * syncopated bass") and a detected device ("syncopated bass"). Keep whole
 * labels and concrete bar/count evidence, never deduplicate by substring. */
export function distinctTheoryTags(items: readonly string[]): string[] {
  const tags = new Map<string, string>();
  const covered = new Set<string>();
  for (const raw of items) {
    const tag = raw.trim();
    const key = tag.toLowerCase();
    if (!key || tags.has(key)) continue;
    tags.set(key, tag);
    // Commas inside a chord example or a location are not skill lists.
    if (key.includes(", ") && !/[()]/.test(key)) for (const part of key.split(", ")) covered.add(part.trim());
  }
  return [...tags].filter(([key]) => !covered.has(key)).map(([, label]) => label);
}
