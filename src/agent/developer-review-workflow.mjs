import { inspectRepository } from "./repository-inspector.mjs";
import { createPatchProposals } from "./patch-proposal-engine.mjs";

/**
 * Compose inspection and proposal validation into one read-only workflow.
 * Candidate patch content must be supplied by a caller; this module never
 * generates, applies, or executes code.
 */
export function runDeveloperReview(inventory, candidates, options = {}) {
  const inspection = inspectRepository(inventory);
  if (!inspection.ok) {
    return {
      ok: false,
      status: "inspection_rejected",
      inspection,
      proposals: [],
      errors: ["Repository inventory failed validation"]
    };
  }

  const proposalResult = createPatchProposals(inspection.findings, candidates, { branch: options?.branch });
  const hasRejectedProposal = proposalResult.proposals.some(item => item.status === "rejected");
  return {
    ok: proposalResult.ok,
    status: proposalResult.ok ? (hasRejectedProposal ? "review_completed_with_rejections" : "review_ready") : "proposal_rejected",
    inspection,
    proposals: proposalResult.proposals,
    errors: proposalResult.errors
  };
}
