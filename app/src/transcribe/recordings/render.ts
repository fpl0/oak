import { encodeWav, renderPiece } from "@oak/strudel/offline";
import { type Recording, scoreOf } from "./catalog.ts";

/** End the file on the bar line. Long releases otherwise add an apparent extra
 * bar to the waveform and to the draft carried into the Studio. */
export async function makeRecording(
  recording: Recording,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<File> {
  const piece = await renderPiece({
    code: scoreOf(recording),
    key: recording.key,
    loopBars: recording.bars,
    signal,
    onProgress,
  });
  const samples = Math.floor(piece.pieceDurationS * piece.sampleRate);
  const fade = Math.round(piece.sampleRate * 0.02);
  const channels = [piece.left, piece.right].map((pcm) => {
    const data = pcm.subarray(0, samples);
    for (let i = 0; i < fade; i++) data[data.length - 1 - i] = ((data[data.length - 1 - i] ?? 0) * i) / fade;
    return data;
  });
  return new File([encodeWav(channels, piece.sampleRate)], `${recording.title}.wav`, { type: "audio/wav" });
}
