/** Keep the same frequency response in the level estimate and in the
 * real-time Web Audio filters. The estimate runs on the decoded file, before
 * tuning. Its cutoff then moves with the recording at playback. */
export const BASS_HZ = 165;
export const FOCUS_Q_DB = -3;
type Samples = Pick<AudioBuffer, "length" | "numberOfChannels" | "sampleRate" | "getChannelData">;

export const FOCUS_BANDS = {
  low: [["lowpass", BASS_HZ]],
  upper: [["highpass", BASS_HZ]],
  middle: [
    ["highpass", 137],
    ["lowpass", 340],
  ],
} as const;

type Balanced = "low" | "middle";
type Focus = "full" | keyof typeof FOCUS_BANDS;

function coefficients(type: "lowpass" | "highpass", hz: number, sampleRate: number) {
  const w = (2 * Math.PI * hz) / sampleRate;
  const q = 10 ** (FOCUS_Q_DB / 20);
  const alpha = Math.sin(w) / (2 * q);
  const scale = 1 / (1 + alpha);
  const sign = type === "highpass" ? -1 : 1;
  return {
    b: (1 - sign * Math.cos(w)) * 0.5 * scale,
    mid: 2 * sign,
    a1: -2 * Math.cos(w) * scale,
    a2: (1 - alpha) * scale,
  };
}

export function bassLevels(buffer: Samples, start = 0, end = buffer.length, part: Focus = "low") {
  const { sampleRate } = buffer;
  const filter = (part === "full" ? [] : FOCUS_BANDS[part]).flatMap(([type, hz]) => {
    const c = coefficients(type, hz, sampleRate);
    return [c, c];
  });
  const x1 = new Float64Array(4),
    x2 = new Float64Array(4),
    y1 = new Float64Array(4),
    y2 = new Float64Array(4);
  let full = 0,
    low = 0,
    peak = 0,
    count = 0;
  // Bound the work for long songs. Sample across the file so a solo intro
  // or silent lead-in doesn't determine the level of the whole performance.
  const first = Math.max(0, Math.floor(start));
  const length = Math.min(Math.ceil(end), buffer.length) - first;
  const window = Math.min(length, Math.round(sampleRate * 0.125));
  const windows = window > 0 ? Math.min(24, Math.ceil(length / window)) : 0;
  for (let channel = 0; channel < Math.min(buffer.numberOfChannels, 2); channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < windows; i++) {
      const offset = first + Math.floor(((length - window) * i) / Math.max(1, windows - 1));
      x1.fill(0);
      x2.fill(0);
      y1.fill(0);
      y2.fill(0);
      for (let j = offset; j < offset + window; j++) {
        const x = data[j] ?? 0;
        let z = x;
        for (let k = 0; k < filter.length; k++) {
          const c = filter[k];
          if (!c) continue;
          const sample = z;
          z = c.b * (z + c.mid * (x1[k] ?? 0) + (x2[k] ?? 0)) - c.a1 * (y1[k] ?? 0) - c.a2 * (y2[k] ?? 0);
          x2[k] = x1[k] ?? 0;
          x1[k] = sample;
          y2[k] = y1[k] ?? 0;
          y1[k] = z;
        }
        // Don't count a cut made in the middle of a wave as bass.
        if (j - offset < 0.012 * sampleRate) continue;
        full += x * x;
        low += z * z;
        peak = Math.max(peak, Math.abs(z));
        count++;
      }
    }
  }
  return { full: Math.sqrt(full / Math.max(1, count)), low: Math.sqrt(low / Math.max(1, count)), peak };
}

const gainByRecording = { low: new WeakMap<Samples, number>(), middle: new WeakMap<Samples, number>() };

/** One fixed trim for the song, including loops and short comparisons. No
 * automatic gain riding between beats. Leave silence and leakage alone. */
export function bassGain(buffer: Samples, part: Balanced = "low") {
  const cached = gainByRecording[part].get(buffer);
  if (cached !== undefined) return cached;
  const { full, low, peak } = bassLevels(buffer, 0, buffer.length, part);
  const gain = low > 0.0005 && low > 0.035 * full ? Math.max(1, Math.min(3.5, full / low, 0.56 / peak)) : 1;
  gainByRecording[part].set(buffer, gain);
  return gain;
}

/** Short pitch comparisons use one level for the whole phrase. Bring down
 * whichever side is louder. Never amplify a quiet file or change its mix.
 * A small reference floor lets the learner audition a note over silence. */
export function pitchBalance(buffer: Samples, spans: { startS: number; endS: number }[], part: Focus) {
  const gain = part === "low" || part === "middle" ? bassGain(buffer, part) : 1;
  const heard = spans.map(
    ({ startS, endS }) =>
      bassLevels(buffer, Math.floor(startS * buffer.sampleRate), Math.ceil(endS * buffer.sampleRate), part)
        .low * gain,
  );
  const rms = Math.max(0, ...heard);
  // A soft triangle at 0.19 peak and a pure tone at 0.16 peak both sit
  // near 0.11 RMS. In an overlay both sides receive the same further trim.
  return {
    reference: Math.max(0.18, Math.min(1, rms / 0.11)),
    recording: rms > 0.11 ? 0.11 / rms : 1,
  };
}
