// The local files of Oak's sample walkthrough (`wt.sample`, ./def.ts), written for tests and e2e into a folder that
// stands in for ~/.oak/walkthroughs/wt.sample/. Never committed under content/walkthroughs/: the step code is kept
// here as strings, and the 9-second test video is a fixture Oak generated once (server/src/testing/fixtures/
// wt-sample.mp4, from `ffmpeg -f lavfi -i testsrc=duration=9:size=320x180:rate=10 -f lavfi -i sine=duration=9
// -c:v libx264 -crf 32 -c:a aac -b:a 32k`). def.ts declares the SHA-256 of exactly these bytes;
// content/validate/walkthroughs.test.ts checks they agree.
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Oak's step code, by the path def.ts declares it under. */
export const SAMPLE_STEP_FILES: Readonly<Record<string, string>> = {
  "steps/01.strudel": `setcpm(120/4)
drums: s("bd*4")
`,
  "steps/02.strudel": `setcpm(120/4)
drums: s("bd*4")
hats: s("hh*8")
snare: s("~ sd ~ sd")
`,
  "steps/03.strudel": `setcpm(120/4)
drums: s("bd*4")
hats: s("hh*8")
snare: s("~ sd ~ sd")
bass: note("<c2 a1 f1 g1>").s("plainbass")
`,
};

export const SAMPLE_VIDEO_FIXTURE = fileURLToPath(
  new URL("../../../server/src/testing/fixtures/wt-sample.mp4", import.meta.url),
);

/** Writes `video.mp4` and `steps/NN.strudel` into `dir`, byte-identical to what def.ts declares. */
export async function writeSampleWalkthrough(dir: string): Promise<void> {
  await mkdir(join(dir, "steps"), { recursive: true });
  await copyFile(SAMPLE_VIDEO_FIXTURE, join(dir, "video.mp4"));
  for (const [path, code] of Object.entries(SAMPLE_STEP_FILES))
    await writeFile(join(dir, path), code, "utf8");
}
