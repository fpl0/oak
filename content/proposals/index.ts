// Every proposed sound change waiting for the owner's ear (schema.ts). One file per area; this registry lists them
// in the order the Listening pass plays them.
import type { ProposalDef } from "./schema.ts";
import { U03_PROPOSALS } from "./U03.ts";

export const proposals: readonly ProposalDef[] = Object.freeze([...U03_PROPOSALS]);

export {
  type ExampleCode,
  type ExampleLookup,
  proposalHash,
  type ResolvedProposal,
  resolveProposal,
} from "./resolve.ts";
export { defineProposal, type ProposalBase, type ProposalDef, type ProposalEdit } from "./schema.ts";
