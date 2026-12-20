// Skill display names for a lesson's Recap ("Brought back from earlier lessons: …").
// Some skill nodes in content/skills.ts are multi-lesson umbrellas whose contract name lists topics taught across
// several lessons in sequence (e.g. J09 "Rootless & drop-2", introduced in J3.L01 before J3.L05 Fourths and
// J3.L02 Drop-2; R17 "Hemiola, polyrhythm, polymeter", introduced in R2.L03 before R2.L04 Polyrhythm and R2.L05
// Polymeter). Showing the full umbrella name mid-cluster claims an untaught future topic (or today's topic) was
// "brought back from earlier lessons". This map narrows those labels to only what was already taught before the
// given lesson.

const EARLIER_LABEL: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  // J3: J3.L01 Rootless -> J3.L05 Fourths -> J3.L02 Drop-2 & Spread
  J09: {
    "J3.L05": "Rootless voicings",
    "J3.L02": "Rootless & quartal voicings",
  },
  // R2: R2.L03 Hemiola -> R2.L04 Polyrhythm -> R2.L05 Polymeter
  R17: {
    "R2.L04": "Hemiola",
    "R2.L05": "Hemiola & polyrhythm",
  },
  // R3: R3.L01 Tresillo & Cinquillo -> R3.L02 Clave Direction -> R3.L03 Euclidean
  R18: {
    "R3.L02": "Tresillo & cinquillo",
    "R3.L03": "Clave & tresillo",
  },
  // U14: U14.L01 Mixolydian -> U14.L02 Mixolydian Harmony -> U14.L03 Dorian
  S12: {
    "U14.L02": "Mixolydian",
    "U14.L03": "Mixolydian",
  },
  // U14: U14.L04 Lydian -> U14.L05 Phrygian
  S13: {
    "U14.L05": "Lydian",
  },
  // U15: U15.L02 Five of Five -> U15.L03 Visiting Other Chords -> U15.L04 Tonicization
  H12: {
    "U15.L03": "Secondary dominants",
    "U15.L04": "Secondary dominants",
  },
  // U06: U06.L01 The Seven Chords -> U06.L02 Roman Numerals
  H01: {
    "U06.L02": "Diatonic triads",
  },
  // U06: U06.L08 Harmonic Rhythm -> U06.L12 Comping Patterns
  H06: {
    "U06.L12": "Harmonic rhythm",
  },
  // U10: U10.L06 Harmonic Minor -> U10.L07 Andalusian Cadence
  H09: {
    "U10.L07": "Harmonic-minor V",
  },
  // U11: U11.L05 12-Bar Blues -> U11.L06 Quick Change & Turnaround
  H10: {
    "U11.L06": "12-bar blues",
  },
  // U12: U12.L01 Major & Minor Sevenths -> U12.L03 Half-Diminished & Diminished 7
  C07: {
    "U12.L03": "Major & minor sevenths",
  },
  // J5: J5.L01 Tritone Sub -> J5.L02 Backdoor
  J13: {
    "J5.L02": "Tritone substitution",
  },
  // A1: A1.L06 Modulation -> A1.L07 FM & Supersaw
  D07: {
    "A1.L07": "Vibrato & phaser",
  },
  // A2: A2.L02 Texture & Density -> A2.L08 -> A2.L09 -> A2.L03 Counter-Melody -> A2.L07 Hocket -> A2.L06 Genre
  D09: {
    "A2.L08": "Texture & density",
    "A2.L09": "Texture & density",
    "A2.L03": "Texture & density",
    "A2.L07": "Texture, density & counter-melody",
    "A2.L06": "Texture, density & counter-melody",
  },
};

/** Display label for a practised skill in a lesson's Recap, never naming topics not yet taught. */
export function broughtBackSkillLabel(skillId: string, lessonId: string, skillName: string): string {
  return EARLIER_LABEL[skillId]?.[lessonId] ?? skillName;
}
