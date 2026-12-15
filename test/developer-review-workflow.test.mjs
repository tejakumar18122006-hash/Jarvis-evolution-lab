import test from "node:test";
import assert from "node:assert/strict";
import { runDeveloperReview } from "../src/agent/developer-review-workflow.mjs";

test("connects inspection findings to guarded review proposals", () => {
  const inventory = [{ path: "src/sample.mjs", content: "// TODO replace this\nexport const value = 1;" }];
  const candidates = [{ findingId: "src/sample.mjs:1:TODO", patch: { operation: "update", path: "src/sample.mjs", content: "export const value = 1;" } }];
  const result = runDeveloperReview(inventory, candidates, { branch: "evolution-foundation" });
  assert.equal(result.ok, true);
  assert.equal(result.status, "review_ready");
  assert.equal(result.inspection.filesInspected, 1);
  assert.equal(result.proposals[0].status, "ready_for_review");
});

test("stops before proposal creation when inventory is unsafe", () => {
  const result = runDeveloperReview([{ path: "../private.mjs", content: "TODO" }], [], { branch: "evolution-foundation" });
  assert.equal(result.ok, false);
  assert.equal(result.status, "inspection_rejected");
  assert.equal(result.proposals.length, 0);
});

test("reports rejected proposals on protected branches without calling them ready", () => {
  const inventory = [{ path: "src/sample.mjs", content: "// FIXME repair" }];
  const candidates = [{ findingId: "src/sample.mjs:1:FIXME", patch: { operation: "update", path: "src/sample.mjs", content: "export const fixed = true;" } }];
  const result = runDeveloperReview(inventory, candidates, { branch: "main" });
  assert.equal(result.ok, true);
  assert.equal(result.status, "review_completed_with_rejections");
  assert.equal(result.proposals[0].status, "rejected");
});
