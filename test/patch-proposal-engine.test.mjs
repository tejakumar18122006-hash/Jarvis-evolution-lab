import test from "node:test";
import assert from "node:assert/strict";
import { createPatchProposals } from "../src/agent/patch-proposal-engine.mjs";

const finding = { id: "src/a.mjs:2:TODO", path: "src/a.mjs", line: 2, rule: "todo", message: "TODO marker requires review" };

test("creates a review-only proposal after Patch Guard validation", () => {
  const result = createPatchProposals([finding], [
    { findingId: finding.id, patch: { operation: "update", path: "src/a.mjs", content: "export const value = 1;" } }
  ], { branch: "evolution-foundation" });
  assert.equal(result.ok, true);
  assert.equal(result.proposals[0].status, "ready_for_review");
  assert.equal(result.proposals[0].validation.valid, true);
});

test("rejects protected branch proposals", () => {
  const result = createPatchProposals([finding], [
    { findingId: finding.id, patch: { operation: "update", path: "src/a.mjs", content: "x" } }
  ], { branch: "main" });
  assert.equal(result.proposals[0].status, "rejected");
  assert.equal(result.proposals[0].validation.valid, false);
});

test("rejects candidate paths that differ from the finding", () => {
  const result = createPatchProposals([finding], [
    { findingId: finding.id, patch: { operation: "update", path: "test/a.mjs", content: "x" } }
  ], { branch: "evolution-foundation" });
  assert.equal(result.proposals.length, 0);
  assert.equal(result.errors.length, 1);
});

test("rejects unknown and duplicate finding references", () => {
  const result = createPatchProposals([finding], [
    { findingId: "missing", patch: { operation: "update", path: "src/a.mjs", content: "x" } },
    { findingId: finding.id, patch: { operation: "update", path: "src/a.mjs", content: "x" } },
    { findingId: finding.id, patch: { operation: "update", path: "src/a.mjs", content: "y" } }
  ], { branch: "evolution-foundation" });
  assert.equal(result.proposals.length, 1);
  assert.equal(result.errors.length, 2);
});
