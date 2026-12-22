# Credits and licences

[Oak](../README.md) is released under the [GNU Affero General Public License, version 3 or later](../LICENSE). The libraries, fonts and sounds it uses retain their own licences.

## Software and type

| Component | Licence |
| --- | --- |
| [Strudel](https://strudel.cc), including `@strudel/*` and `superdough` · [upstream](https://codeberg.org/uzu/strudel) · [Oak’s pin](../scripts/strudel/pin.json) | AGPL-3.0-or-later |
| [tonal](https://github.com/tonaljs/tonal), [abcjs](https://abcjs.net), [pitchy](https://github.com/ianprime0509/pitchy), [signalsmith-stretch](https://www.npmjs.com/package/signalsmith-stretch), [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | MIT |
| [wavesurfer.js](https://wavesurfer.xyz) | BSD-3-Clause |
| [React](https://react.dev), [CodeMirror](https://codemirror.net), [Hono](https://hono.dev), [Bun](https://bun.sh), [Electron](https://www.electronjs.org) | MIT |
| [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript) | Apache-2.0 |
| Fraunces, Inter and JetBrains Mono | SIL Open Font License 1.1 |

## Sound pack v5

The [pack lock](../sounds/pack.lock.json) records the source files and transformations. After `bun run sounds:mirror`, see `sounds/pack/v5/CREDITS.md` and `sounds/pack/v5/LICENSES/` for individual credits and licence texts. These are also available through **Settings → About**.

- **Piano.** [Salamander Grand Piano V3](https://github.com/sfzinstruments/SalamanderGrandPiano) by Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The Strudel project selected one velocity layer and re-encoded it as MP3.
- **Rhodes.** Samples are based on [jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d) by Jeff Learman, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Oak selected notes and velocity layers, trimmed and levelled them, retuned them to equal temperament and encoded them as MP3.
- **Community instruments and samples.** [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) covers the Versilian Community Sample Library and VSCO 2 Community Edition from Versilian Studios, Big Rusty Drums, Swirly Drums and Shinyguitar from Karoryfer Samples, D. Smolken’s 1958 Otto Rubner double bass, Virtuosity Drums from Versilian Studios and Karoryfer Samples, FreePats’ electric bass, clean guitar and drawbar organ, the included Sonic Pi samples, Kenney’s Voiceover Pack and Kristoffer Ekstrand’s AKWF-FREE waveforms.
- **Drum kit.** The TidalCycles contributors released uzu-drumkit under the Unlicense.
- **Oak sounds.** Oak’s oak808 and oak909, plain instruments, breaks, tape bed and four wavetables are CC0 1.0.
- **General MIDI.** The [WebAudioFont data project](https://github.com/felixroos/webaudiofontdata) converted the presets. The conversion project and Frank Wen’s FluidR3 GM use the MIT licence. The pack lists older presets separately under `LicenseRef-legacy-webaudiofont-unverified` because the licences of their source SoundFonts could not be verified.

## Scores and art

The [repertoire records](../content/repertoire/index.ts) identify historical editions and their verification status. Oak also includes ten original transcription studies. The [four complete example scores and recordings](examples/end-of-tree/) illustrate the later course material.

The [First Listen](design/welcome-print.md) and [First Turn](design/first-turn.md) notes document the original illustrations made with ImageGen. [Album artwork](design/album-prints.md) has its own design notes.

Oak was built with [Claude Code](https://claude.com/claude-code) and Codex.
