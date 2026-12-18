import test from "node:test";
import assert from "node:assert/strict";
import { normalizeBranchName, isDevelopmentBranch } from "../src/core/branch-policy.mjs";
import { evaluateAction } from "../src/core/policy.mjs";
import { validatePatchBatch } from "../src/agent/patch-guard.mjs";
import { TaskStore } from "../src/core/task-store.mjs";
import { AuditLog } from "../src/core/audit-log.mjs";

test("normalizes refs and rejects protected branch aliases", () => {
  assert.equal(normalizeBranchName("refs/heads/feature/fix"), "feature/fix");
  assert.equal(isDevelopmentBranch("refs/heads/main"), false);
  assert.equal(isDevelopmentBranch("MASTER"), false);
  assert.equal(isDevelopmentBranch("refs/tags/release"), false);
  assert.equal(isDevelopmentBranch("../main"), false);
  assert.equal(isDevelopmentBranch("feature/fix"), true);
});

test("policy and patch guard reject protected refs, not just literal main", () => {
  assert.equal(evaluateAction({ type: "write_file", target: "src/a.mjs", branch: "refs/heads/main" }).allowed, false);
  assert.equal(evaluateAction({ type: "write_file", target: "src/a.mjs", branch: "feature/fix" }).allowed, true);
  assert.equal(validatePatchBatch([{ operation: "update", path: "src/a.mjs", content: "x" }], { branch: "refs/heads/master" }).valid, false);
});

test("task store returns deep copies and protects immutable metadata", () => {
  const store = new TaskStore();
  const created = store.create({ id: "task-1", payload: { nested: { value: 1 } } });
  created.payload.nested.value = 99;
  assert.equal(store.get("task-1").payload.nested.value, 1);

  const listed = store.list();
  listed[0].payload.nested.value = 88;
  assert.equal(store.get("task-1").payload.nested.value, 1);

  const original = store.get("task-1");
  const changed = store.transition("task-1", "running", {
    id: "attacker-id",
    status: "succeeded",
    createdAt: "forged",
    updatedAt: "forged",
    payload: { nested: { value: 2 } }
  });
  assert.equal(changed.id, "task-1");
  assert.equal(changed.status, "running");
  assert.equal(changed.createdAt, original.createdAt);
  assert.notEqual(changed.updatedAt, "forged");
  changed.payload.nested.value = 3;
  assert.equal(store.get("task-1").payload.nested.value, 2);
});

test("audit log redacts common provider tokens and owns its timestamp", () => {
  const log = new AuditLog();
  const event = log.record({
    timestamp: "forged",
    authorization: "Bearer abc.def.ghi",
    details: "provider key gsk_1234567890abcdef1234567890"
  });
  assert.notEqual(event.timestamp, "forged");
  assert.equal(event.authorization, "[REDACTED]");
  assert.match(event.details, /gsk_\[REDACTED\]/);
  assert.doesNotMatch(JSON.stringify(log.list()), /abc\.def\.ghi|1234567890abcdef1234567890/);
});
