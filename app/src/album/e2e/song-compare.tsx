// Exercise the real Coda buttons with two distinct, isolated pitches. The song and sound are live.
import { createRoot } from "react-dom/client";
import { getOak } from "../../lib/oak.ts";
import { songBandOf } from "../../song/model.ts";
import { SongPlayButton } from "../../song/SongPlayButton.tsx";
import { TEST_SONG } from "../../song/test-song.ts";

function notes(pattern: string) {
  const flavour = "flavour.indie";
  return songBandOf(
    {
      ...TEST_SONG,
      bpm: 120,
      sections: [{ id: "verse", type: "verse", bars: 1 }],
      parts: TEST_SONG.parts.filter((p) => p.label === "mel"),
      code: { ...TEST_SONG.code, [flavour]: `const phrase = ${pattern}\nmel: arrange([1, phrase])` },
    },
    null,
    { flavour },
  );
}

export async function mount() {
  const oak = await getOak();
  await oak.unlock();
  const host = document.createElement("section");
  document.body.prepend(host);
  const options = { loop: { fromBar: 0, bars: 1 } };
  createRoot(host).render(
    <>
      <SongPlayButton
        id="qa-a"
        data-testid="before"
        label="Before today"
        band={notes('note("a4").s("piano").gain(.65)')}
        options={options}
      />
      <SongPlayButton
        id="qa-b"
        data-testid="after"
        label="With today's take"
        band={notes('note("d#4").s("sine").gain(.25)')}
        options={options}
      />
      <SongPlayButton
        id="qa-c"
        data-testid="once"
        label="One bar"
        band={notes('note("d#4 ~ ~ ~").s("sine").gain(.25)')}
      />
    </>,
  );
}
