interface SoundExperiment {
  method: "lpf" | "gain" | "room";
  title: string;
  listen: string;
  line: string;
  values: [number, number, number, number];
}

// A neutral, repeated pitch keeps the ear on one change. These are separate
// examples from the melodies, contours and settings of the listening studies.
export function soundPattern(toolId: string): SoundExperiment | null {
  switch (toolId) {
    case "tb.lpf":
      return {
        method: "lpf",
        title: "One note, four cutoffs",
        listen: "A higher cutoff lets more high frequencies through. Which beat sounds brightest?",
        line: 'note("f3 f3 f3 f3").s("sawtooth").clip(.45).gain(.32)',
        values: [360, 1500, 2800, 660],
      };
    case "tb.gain":
      return {
        method: "gain",
        title: "One note, four volumes",
        listen: "Higher numbers make the note louder. Which beat gets the accent?",
        line: 'note("f4 f4 f4 f4").s("triangle").clip(.3)',
        values: [0.22, 0.58, 0.35, 0.14],
      };
    case "tb.room":
      return {
        method: "room",
        title: "One note, four reverb levels",
        listen: "Higher numbers add more reflected sound. How much of each note lingers in the gap?",
        line: 'note("f4 f4 f4 f4").s("triangle").clip(.22).gain(.5)',
        values: [0, 0.25, 0.5, 0.9],
      };
    default:
      return null;
  }
}

export function patternClip(experiment: SoundExperiment, moving: boolean) {
  const { method, values, line, title } = experiment;
  const suffix = `.${method}(${moving ? `"${values.join(" ")}"` : values[0]})`;
  const bpm = 84;
  return {
    id: `pattern-${method}-${moving ? "four" : "one"}`,
    name: moving ? title : "One setting on all four beats",
    code: `setcpm(${bpm}/4)\n\nmel: ${line}\n  ${suffix}`,
    suffix,
    bpm,
    meter: "4/4" as const,
    bars: 1,
  };
}

/** Hear the same setting through a whole bar, then the change at the next downbeat. */
export function barsClip(experiment: SoundExperiment) {
  const { method, values, line } = experiment;
  const endpoints = [values[0], Math.max(...values)] as const;
  const suffix = `.${method}("<${endpoints.join(" ")}>")`;
  const bpm = 84;
  return {
    id: `pattern-${method}-bars`,
    name: "One value per bar",
    code: `setcpm(${bpm}/4)\n\nmel: ${line}\n  ${suffix}`,
    suffix,
    values: endpoints,
    bpm,
    meter: "4/4" as const,
    bars: 2,
  };
}
