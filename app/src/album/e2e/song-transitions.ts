import type { UnitSongDef, UnitSongSnapshot } from "@oak/api";
import { renderPiece } from "@oak/strudel/offline";
import { songBandSetupOf } from "../../lesson/band.ts";
import { getOak } from "../../lib/oak.ts";
import { songBandOf } from "../../song/model.ts";
import { playSong, songPlayState, stopSong } from "../../song/player.ts";
import { songReleaseRenderRequest } from "../../song/surfaces-model.ts";
import { TEST_SONG, testTake } from "../../song/test-song.ts";

const score = (instrument: string) =>
  [
    `kick: s("bd ~ ~").gain(.23)`,
    `bass: n("0").scale("<C3:major G3:major F3:major D3:major>").s("sine").gain(.22).release(.06)`,
    `mel: note("<c5 g5 f5 d5>").s("${instrument}").gain(.23).release(.06)`,
  ].join("\n");
const def: UnitSongDef = {
  ...TEST_SONG,
  meter: "3/4",
  bpm: 112,
  sections: [
    { id: "intro", type: "intro", bars: 1 },
    { id: "verse", type: "verse", bars: 1, key: { tonic: "G", mode: "major" } },
    { id: "chorus", type: "chorus", bars: 1, key: { tonic: "F", mode: "major" } },
    { id: "outro", type: "outro", bars: 1, key: { tonic: "D", mode: "major" } },
  ],
  parts: TEST_SONG.parts.filter((p) => ["kick", "bass", "mel"].includes(p.label)),
  code: { ...TEST_SONG.code, "flavour.indie": score("triangle"), "flavour.pop": score("sine") },
};
const takes = [
  testTake(
    1,
    "U01.L01",
    'setcpm(96/3)\nmel: n("0").scale("A4:major").s("sine").gain(.23).release(.06)',
    ["lead@verse", "lead@outro"],
    { bpm: 96, labels: { mel: "lead" } },
  ),
  testTake(
    2,
    "U01.L01",
    'setcpm(144/3)\nmel: n("0").scale("B4:major").s("sine").gain(.23).release(.06)',
    ["lead@outro"],
    { bpm: 144, labels: { mel: "lead" } },
  ),
];
const hz = [523.25, 440, 698.46, 493.88];
const bass = [130.81, 196, 174.61, 146.83];
function level(samples: Float32Array, rate: number, hz: number) {
  let x = 0,
    y = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = (2 * Math.PI * hz * i) / rate;
    const frame = (samples[i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / samples.length));
    x += Math.cos(a) * frame;
    y += Math.sin(a) * frame;
  }
  return (4 * Math.hypot(x, y)) / samples.length;
}
function barLevels(samples: Float32Array, rate: number, bar: number) {
  return [
    level(samples, rate, hz[bar] ?? 0),
    level(samples, rate, bass[bar] ?? 0),
    level(samples, rate, [440, 783.99, 493.88, 440][bar] ?? 0),
  ];
}

export async function inspect() {
  const oak = await getOak();
  await oak.unlock();
  const band = songBandOf(def, { flavour: "flavour.indie", takes }, { flavour: "flavour.indie" });
  const broken = { ...band, oakCode: 'kick: missingSound("x")' };
  const started = await playSong("qa-invalid", broken);
  const failure = { started, phase: songPlayState().phase, message: songPlayState().error?.message };
  stopSong();
  const eventsOf = () =>
    oak.transport
      .haps(0, 4)
      .map((h) => ({ track: h.track, bar: h.begin, sound: String(h.value.s), note: h.value.note ?? null }));
  const live = async (flavour: "flavour.indie" | "flavour.pop") => {
    const band = songBandOf(def, { flavour, takes }, { flavour });
    if (!(await playSong("qa", band))) throw Error(songPlayState().error?.message);
    const events = eventsOf();
    const tempo = oak.transport.get().bpm;
    const cps = oak.transport.cps();
    const after = oak.transport.haps(4, 5).length;
    const levels: number[][] = [];
    if (flavour === "flavour.indie") {
      const meter = oak.ctx.createAnalyser();
      meter.fftSize = 4096;
      oak.master.analyser.connect(meter);
      const samples = new Float32Array(meter.fftSize);
      for (let bar = 0; bar < 4; bar++) {
        while (oak.transport.audibleCycle() < bar + 0.52 && songPlayState().phase === "playing")
          await new Promise((r) => setTimeout(r, 25));
        meter.getFloatTimeDomainData(samples);
        levels.push(barLevels(samples, oak.ctx.sampleRate, bar));
      }
      oak.master.analyser.disconnect(meter);
      const until = performance.now() + 2000;
      while (songPlayState().phase === "playing" && performance.now() < until)
        await new Promise((r) => setTimeout(r, 25));
    }
    const phase = songPlayState().phase;
    stopSong();
    return { events, tempo, cps, after, levels, phase };
  };
  const full = await live("flavour.indie");
  const alternate = await live("flavour.pop");
  const snapshot: UnitSongSnapshot = {
    id: 1,
    unitId: def.unit,
    songId: def.id,
    songVersion: 1,
    albumTrackId: null,
    albumVersion: 1,
    title: def.title,
    createdAt: "2026-03-01T10:00:00.000Z",
    reviewBeforeRun: false,
    def: { ...def, code: { ...def.code, "flavour.indie": def.code["flavour.pop"] } },
    bpm: 144,
    oakCode: def.code["flavour.indie"],
    flavour: "flavour.indie",
    takes: takes.map((t) => ({ ...t, takeId: t.id })),
  };
  const rendered = await renderPiece(songReleaseRenderRequest(snapshot));
  const wav = await oak.ctx.decodeAudioData(rendered.wav());
  const samples = wav.getChannelData(0);
  const levels = hz.map((_, bar) => {
    const start = Math.floor(((bar + 0.38) * wav.sampleRate) / rendered.cps);
    return barLevels(samples.subarray(start, start + 4096), wav.sampleRate, bar);
  });
  const piece = {
    levels,
    peak: rendered.peak,
    seconds: rendered.pieceDurationS,
    length: wav.duration,
    bars: rendered.bars,
    cps: rendered.cps,
  };
  const player = oak.createPatternPlayer();
  try {
    const options = { bars: 4, cps: 0, band: songBandSetupOf(null, band) };
    const load = await player.load("", options);
    if (!load.ok) throw Error("Could not load the transposition fixture");
    player.setTranspose(2);
    const transposed = eventsOf();
    const fallback = await player.load('setcpm(120/4)\nnote("a4")', {
      ...options,
      band: songBandSetupOf(null, broken),
    });
    return {
      failure,
      full,
      alternate,
      piece,
      transposed,
      fallback:
        fallback.ok && fallback.diagnostics.some((d) => d.id === "eval.band-failed" && d.severity === "warn"),
    };
  } finally {
    player.dispose();
  }
}
