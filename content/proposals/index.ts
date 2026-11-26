// Proposed sound changes in course order, waiting for a listening verdict.

import { A1_PROPOSALS } from "./A1.ts";
import { BANDS_PROPOSALS } from "./Bands.ts";
import { DRILLS_PROPOSALS } from "./Drills.ts";
import { J1_PROPOSALS } from "./J1.ts";
import { J2_PROPOSALS } from "./J2.ts";
import { J3_PROPOSALS } from "./J3.ts";
import { J4_PROPOSALS } from "./J4.ts";
import { J5_PROPOSALS } from "./J5.ts";
import { LESSONS_PROPOSALS } from "./Lessons.ts";
import { R1_PROPOSALS } from "./R1.ts";
import { R3_PROPOSALS } from "./R3.ts";
import type { ProposalDef } from "./schema.ts";
import { U01_PROPOSALS } from "./U01.ts";
import { U02_PROPOSALS } from "./U02.ts";
import { U03_PROPOSALS } from "./U03.ts";
import { U04_PROPOSALS } from "./U04.ts";
import { U05_PROPOSALS } from "./U05.ts";
import { U06_PROPOSALS } from "./U06.ts";
import { U07_PROPOSALS } from "./U07.ts";
import { U08_PROPOSALS } from "./U08.ts";
import { U09_PROPOSALS } from "./U09.ts";
import { U10_PROPOSALS } from "./U10.ts";
import { U11_PROPOSALS } from "./U11.ts";
import { U12_PROPOSALS } from "./U12.ts";
import { U13_PROPOSALS } from "./U13.ts";
import { U14_PROPOSALS } from "./U14.ts";
import { U15_PROPOSALS } from "./U15.ts";
import { U16_PROPOSALS } from "./U16.ts";
import { U17_PROPOSALS } from "./U17.ts";

export const proposals: readonly ProposalDef[] = Object.freeze([
  ...U01_PROPOSALS,
  ...U02_PROPOSALS,
  ...U03_PROPOSALS,
  ...U04_PROPOSALS,
  ...U05_PROPOSALS,
  ...U06_PROPOSALS,
  ...U07_PROPOSALS,
  ...U08_PROPOSALS,
  ...U09_PROPOSALS,
  ...U10_PROPOSALS,
  ...U11_PROPOSALS,
  ...U12_PROPOSALS,
  ...U13_PROPOSALS,
  ...U14_PROPOSALS,
  ...U15_PROPOSALS,
  ...U16_PROPOSALS,
  ...U17_PROPOSALS,
  ...A1_PROPOSALS,
  ...R1_PROPOSALS,
  ...R3_PROPOSALS,
  ...J1_PROPOSALS,
  ...J2_PROPOSALS,
  ...J3_PROPOSALS,
  ...J4_PROPOSALS,
  ...J5_PROPOSALS,
  ...BANDS_PROPOSALS,
  ...DRILLS_PROPOSALS,
  ...LESSONS_PROPOSALS,
]);

export {
  type ExampleCode,
  type ExampleLookup,
  proposalHash,
  type ResolvedProposal,
  resolveProposal,
} from "./resolve.ts";
export { defineProposal, type ProposalBase, type ProposalDef, type ProposalEdit } from "./schema.ts";
