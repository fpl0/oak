// @oak/drills: generators, set planning, trial grading and AudioPlans. Pure and isomorphic: the same
// code plans a set in the browser and re-checks it on the server. Trials are generated as events, never
// by evaluating Strudel code; the shown `code` evaluates to the same events (property-tested).

export { clickPlan, codeChoicePlan, eventsToAudioPlan, soundContrast, trialAudio } from "./audio.ts";
export { DECKS, FAMILIES } from "./catalog/families.ts";
export {
  type ConfusionExample,
  type ConfusionPair,
  type ConfusionTrialInput,
  type ExtractConfusionOptions,
  extractConfusionPairs,
} from "./confusion.ts";
export {
  bindDeck,
  bindFamily,
  categoryWeight,
  createRegistry,
  DEFAULT_PROFILE,
  type DrillRegistry,
  factOutcome,
  GENERATORS,
  generateSet,
  generateSetTrial,
  generateTrial,
  gradeFactCard,
  gradeTrial,
  introStage,
  isCompositeGenerator,
  isPendingGenerator,
  levelAfterSet,
  levelAtDifficulty,
  levelUsesMic,
  listenBlock,
  type MelodyHistory,
  maxOpenLevel,
  openCategoriesOf,
  padMode,
  passiveSequence,
  planCompositeSet,
  planSet,
  reviewSetId,
  type SetReviewOutcome,
  setOutcome,
  setPreload,
  staircaseStep,
  stepTrialSource,
  stepTrialSpec,
  summarizeSet,
  sungResolutionTrials,
} from "./engine.ts";
export { codeChoices } from "./gen/code.ts";
export { CTX, isContextCategory } from "./gen/common.ts";
export { gradeSungResolution } from "./gen/degree.ts";
export { GENERIC_INTERVALS, INTERVAL_WORDS } from "./gen/interval.ts";
export { substitutionVoicing } from "./gen/jazz.ts";
export { CONTOUR_OPTIONS } from "./gen/melody.ts";
export {
  type DrillTrialResult,
  degreeLineReading,
  gradeAnswer,
  normalizeAnswerText,
  sameRnAnswer,
  tapLanesOfTrial,
} from "./grade.ts";
export { MODE_STEPS, stepForDegree, stepToMidi, tonicMidi } from "./kernel.ts";
export {
  generateLadderPiece,
  LADDER_FEATURE_GATES,
  LADDER_LOOPS,
  type LadderChord,
  type LadderFeature,
  type LadderFlavour,
  type LadderGiven,
  type LadderItemFields,
  type LadderLevelNo,
  type LadderOptions,
  type LadderPiece,
  type LadderRealism,
  type LadderStageId,
  ladderItemOf,
  ladderKeys,
} from "./ladder.ts";
export { parseMini, parseMiniCode } from "./mini.ts";
export { resolutionSteps } from "./music.ts";
export { BASS, CLICKS, KEYS1, KEYS2, KEYS3, KITS, LEAD, soundName } from "./pools.ts";
export {
  buildRehabCompare,
  generateRehabContrastTrials,
  planRehabContrastSet,
  type RehabCompareModel,
  type RehabCompareSide,
  type RehabContrastPlan,
  type RehabContrastSpec,
} from "./rehab.ts";
export { createRng, hashString, trialSeed } from "./rng.ts";
export {
  focusForSkill,
  focusOrder,
  focusSeed,
  lessonFocus,
  repairFocus,
  repairSkill,
  type SkillFocus,
  trialMarks,
  trialSkills,
} from "./skill-focus.ts";
export {
  barsOfTrial,
  bpmOfTrial,
  createSpeedBuilderState,
  type MicrotimingPass,
  type MicrotimingSummary,
  microtimingSummary,
  type SpeedBuilderConfig,
  type SpeedBuilderState,
  type SpeedBuilderStepResult,
  type SubdivisionOffset,
  type SubdivisionPocketBucket,
  scaleTrialForSpeedBuilder,
  stepSpeedBuilder,
} from "./speed-builder.ts";
export { stimulusId } from "./stimulus.ts";
export * from "./types.ts";
