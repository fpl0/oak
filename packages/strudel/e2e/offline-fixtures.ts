import { capstoneById } from "../../../content/capstones.ts";
import type { BandSetup } from "../src/types.ts";

export const SHORT = `setcpm(120/4)
const drumsVerse = s("bd ~ sd ~").gain(.5)
const melVerse = note("c4 e4 g4 c5").s("piano").room(.2)
drums: arrange([1, drumsVerse])
mel: arrange([1, melVerse])`;
const response = capstoneById
  .get("C3")
  ?.brief?.tests?.find((t) => t.name.startsWith("pop: 100 BPM"))?.response;
const reference = response && "code" in response ? response.code : undefined;
if (!reference) throw new Error("C3's 96-second reference solution is missing");
export const C3: string = reference;

export const BAND: BandSetup = {
  band: "band.axis-8bar",
  flavour: "flavour.pop",
  followsLearnerKey: true,
  tracks: ["bass"],
  code: `const bassVerse = n("0 4").scale("{{key}}").s("ebass").lpf(700)
bass: arrange([8, bassVerse])`,
};
