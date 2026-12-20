// Patches Strudel 1.2.6's built-in voicing dictionaries:
// - `lefthand["6"]` (missing/silent upstream) and `lefthand["69"]` (upstream uses `"6A"` = B♭ instead of A):
//   Bill Evans rootless Type A (E G A D) and Type B (A D E G) shapes, mirroring `m6`.
// - `lefthand["7#11"]` and `legacy["7#11"]` (upstream uses `["7m 9M 11A 13A"]`, duplicating 7m and omitting the major 3rd):
//   Bill Evans rootless Type A (`3M 7m 9M 11A`, E B♭ D F♯) and Type B (`7m 9M 10M 11A`, B♭ D E F♯) shapes.
// - `guidetones["69"]` (upstream only has `["3M 6M"]`, missing its inversion):
//   both inversions `["3M 6M", "6M 10M"]`, matching `guidetones["6"]`.

export type VoicingRegistry = Record<string, { dictionary?: Record<string, unknown> } | undefined>;

/**
 * Patches `voicingRegistry.lefthand.dictionary` (`"6"`, `"69"`, `"7#11"`),
 * `voicingRegistry.legacy.dictionary` (`"7#11"`), and
 * `voicingRegistry.guidetones.dictionary` (`"69"`).
 * Idempotent: safe to call whenever a Strudel realm is initialized.
 */
export function patchOakVoicings(voicingRegistry: VoicingRegistry | undefined): void {
  const dom7Sharp11 = ["3M 7m 9M 11A", "7m 9M 10M 11A"]; // Bill Evans Type A (E B♭ D F♯) & Type B (B♭ D E F♯)
  const lh = voicingRegistry?.lefthand?.dictionary;
  if (lh) {
    const maj6 = ["3M 5P 6M 9M", "6M 9M 10M 12P"]; // Bill Evans Type A (E G A D) & Type B (A D E G), mirroring m6
    lh["6"] = maj6;
    lh["69"] = maj6;
    lh["7#11"] = dom7Sharp11;
  }
  const legacy = voicingRegistry?.legacy?.dictionary;
  if (legacy) {
    legacy["7#11"] = dom7Sharp11;
  }
  const gt = voicingRegistry?.guidetones?.dictionary;
  if (gt) {
    gt["69"] = ["3M 6M", "6M 10M"]; // Both inversions, matching guidetones["6"]
  }
}
