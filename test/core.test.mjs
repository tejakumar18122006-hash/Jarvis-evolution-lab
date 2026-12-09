import test from "node:test";
import assert from "node:assert/strict";
import { createPlan } from "../src/core/planner.mjs";
import { evaluateAction } from "../src/core/policy.mjs";
import { TaskStore } from "../src/core/task-store.mjs";
import { AuditLog } from "../src/core/audit-log.mjs";
import { EvolutionOrchestrator } from "../src/core/orchestrator.mjs";

test("planner creates a bounded, ordered plan", () => {
  const plan = createPlan("Build task engine", { maxTasks: 3 });
  assert.equal(plan.tasks.length, 3);
  assert.deepEqual(plan.tasks.map(task => task.type), ["inspect", "plan", "edit"]);
  assert.throws(() => createPlan(" "));
});

test("policy allows feature-branch work but protects main", () => {
  assert.equal(evaluateAction({ type: "write_file", target: "src/a.mjs", branch: "feature/core" }).allowed, true);
  assert.equal(evaluateAction({ type: "write_file", target: "src/a.mjs", branch: "main" }).allowed, false);
  assert.equal(evaluateAction({ type: "merge", target: "main" }).requiresApproval, true);
  assert.equal(evaluateAction({ type: "unknown", target: "x" }).allowed, false);
});

test("task store validates lifecycle transitions", () => {
  const store = new TaskStore();
  store.create({ id: "t1", title: "test" });
  store.transition("t1", "running");
  store.transition("t1", "succeeded");
  assert.equal(store.get("t1").status, "succeeded");
  assert.throws(() => store.transition("t1", "running"));
});

test("audit log redacts secret fields and bearer tokens", () => {
  const log = new AuditLog();
  const event = log.record({ event: "test", api_key: "do-not-leak", message: "Authorization: Bearer abc.def" });
  assert.equal(event.api_key, "[REDACTED]");
  assert.match(event.message, /\[REDACTED\]/);
});

test("orchestrator creates tasks and records policy decisions", () => {
  const orchestrator = new EvolutionOrchestrator();
  const plan = orchestrator.plan("Implement safe core", { maxTasks: 2 });
  assert.equal(plan.tasks.length, 2);
  assert.equal(orchestrator.tasks.list().length, 2);
  assert.equal(orchestrator.authorize({ type: "run_tests", target: "test", branch: "feature/core" }).allowed, true);
  assert.equal(orchestrator.audit.list().length, 2);
});