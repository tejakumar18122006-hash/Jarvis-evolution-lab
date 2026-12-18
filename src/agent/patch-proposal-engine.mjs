import { validatePatchBatch } from "./patch-guard.mjs";

/**
 * Build review-only proposals from inspector findings and caller-supplied
 * candidate patches. Does not generate code, read files, write files, or run code.
 */
export function createPatchProposals(findings, candidates, options = {}) {
  const errors = [];
  if (!Array.isArray(findings)) return { ok: false, proposals: [], errors: ["Findings must be an array"] };
  if (!Array.isArray(candidates)) return { ok: false, proposals: [], errors: ["Candidates must be an array"] };
  if (findings.length > 200 || candidates.length > 200) {
    return { ok: false, proposals: [], errors: ["Proposal input exceeds the 200-item limit"] };
  }

  const findingById = new Map();
  for (const finding of findings) {
    if (!finding || typeof finding.id !== "string" || typeof finding.path !== "string") {
      errors.push("Each finding must include a string id and path");
      continue;
    }
    if (findingById.has(finding.id)) errors.push(`Duplicate finding id: ${finding.id}`);
    findingById.set(finding.id, finding);
  }

  const proposals = [];
  const seen = new Set();
  for (const candidate of candidates) {
    if (!candidate || typeof candidate.findingId !== "string") {
      errors.push("Each candidate must reference a findingId");
      continue;
    }
    const finding = findingById.get(candidate.findingId);
    if (!finding) {
      errors.push(`Unknown finding reference: ${candidate.findingId}`);
      continue;
    }
    if (seen.has(candidate.findingId)) {
      errors.push(`Only one candidate per finding is allowed: ${candidate.findingId}`);
      continue;
    }
    seen.add(candidate.findingId);
    const patch = candidate.patch;
    if (!patch || patch.path !== finding.path) {
      errors.push(`Candidate path must match finding path: ${candidate.findingId}`);
      continue;
    }
    const validation = validatePatchBatch([patch], { branch: options?.branch });
    proposals.push({
      id: `proposal:${candidate.findingId}`,
      findingId: finding.id,
      finding: {
        rule: typeof finding.rule === "string" ? finding.rule : "unknown",
        path: finding.path,
        line: Number.isInteger(finding.line) ? finding.line : null,
        message: typeof finding.message === "string" ? finding.message : "Review finding"
      },
      patch: { operation: patch.operation, path: patch.path, content: patch.content },
      validation,
      status: validation.valid ? "ready_for_review" : "rejected"
    });
  }
  return { ok: errors.length === 0, proposals, errors };
}
