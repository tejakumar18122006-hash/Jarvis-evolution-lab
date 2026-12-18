import test from "node:test";
import assert from "node:assert/strict";
import { runRepairCycle } from "../src/agent/repair-cycle.mjs";

const finding = { id: "todo-1", path: "src/sample.mjs", rule: "TODO", message: "TODO marker" };
const patch = { operation: "update", path: "src/sample.mjs", content: "export const repaired = true;\n" };

function adapters(overrides = {}) {
  return {
    inspect: async () => [finding],
    propose: async () => [{ findingId: finding.id, patch }],
    apply: async () => ({ ok: true, workspace: "disposable-1" }),
    validate: async () => ({ ok: true, summary: "checks passed" }),
    diagnose: async () => ({ findings: [finding] }),
    ...overrides
  };
}

test("completes a guarded repair cycle after workspace validation passes", async () => {
  const result = await runRepairCycle({ branch: "autonomous-repair-loop", adapters: adapters() });
  assert.equal(result.ok, true);
  assert.equal(result.status, "completed");
  assert.equal(result.attempts, 1);
  assert.deepEqual(result.history.map(item => item.stage), ["inspection", "guard", "apply", "validation"]);
});

test("passes validation failure and original findings into AI diagnosis", async () => {
  let diagnosed;
  const result = await runRepairCycle({
    branch: "autonomous-repair-loop",
    maxAttempts: 2,
    adapters: adapters({
      validate: async ({ attempt }) => attempt === 1 ? { ok: false, summary: "unit test failed" } : { ok: true },
      diagnose: async input => {
        diagnosed = input;
        return { summary: "Likely missing export", findings: [finding] };
      }
    })
  });
  assert.equal(result.status, "completed");
  assert.equal(diagnosed.failure, "unit test failed");
  assert.equal(diagnosed.findings[0].id, finding.id);
  assert.equal(diagnosed.attempt, 1);
});

test("retries only within the configured limit and records diagnosis", async () => {
  let validations = 0;
  const result = await runRepairCycle({
    branch: "autonomous-repair-loop",
    maxAttempts: 2,
    adapters: adapters({
      validate: async () => (++validations === 1 ? { ok: false, summary: "test failed" } : { ok: true })
    })
  });
  assert.equal(result.status, "completed");
  assert.equal(result.attempts, 2);
  assert.equal(result.history.filter(item => item.stage === "diagnosis").length, 1);
});

test("stops after the retry limit when validation keeps failing", async () => {
  const result = await runRepairCycle({
    branch: "autonomous-repair-loop",
    maxAttempts: 2,
    adapters: adapters({ validate: async () => ({ ok: false, summary: "still failing" }) })
  });
  assert.equal(result.status, "retry_limit_reached");
  assert.equal(result.attempts, 2);
});

test("rejects protected branches before calling adapters", async () => {
  let called = false;
  const result = await runRepairCycle({
    branch: "main",
    adapters: adapters({ inspect: async () => { called = true; return []; } })
  });
  assert.equal(result.status, "rejected");
  assert.equal(called, false);
});

test("rejects invalid attempt limits and missing adapters", async () => {
  const invalidLimit = await runRepairCycle({ branch: "feature", maxAttempts: 99, adapters: adapters() });
  assert.equal(invalidLimit.status, "rejected");
  const missing = await runRepairCycle({ branch: "feature", adapters: {} });
  assert.equal(missing.status, "rejected");
});

test("does not apply a patch rejected by the guard", async () => {
  let applied = false;
  const result = await runRepairCycle({
    branch: "autonomous-repair-loop",
    adapters: adapters({
      propose: async () => [{ findingId: finding.id, patch: { operation: "update", path: "../secrets.mjs", content: "x" } }],
      apply: async () => { applied = true; return { ok: true }; }
    })
  });
  assert.equal(result.status, "rejected");
  assert.equal(applied, false);
});

test("stops if workspace adapter does not confirm application", async () => {
  const result = await runRepairCycle({
    branch: "autonomous-repair-loop",
    adapters: adapters({ apply: async () => ({ ok: false, reason: "workspace unavailable" }) })
  });
  assert.equal(result.status, "apply_rejected");
});

test("completes without applying patches when inspection finds no issues", async () => {
  let applied = false;
  const result = await runRepairCycle({
    branch: "autonomous-repair-loop",
    adapters: adapters({ inspect: async () => [], apply: async () => { applied = true; return { ok: true }; } })
  });
  assert.equal(result.status, "completed");
  assert.equal(result.attempts, 0);
  assert.equal(applied, false);
});


test("rejects proposals that do not reference an inspected finding", async () => {
  let applied = false;
  const result = await runRepairCycle({
    branch: "autonomous-repair-loop",
    adapters: adapters({
      propose: async () => [{
        findingId: "not-inspected",
        patch: { operation: "update", path: "src/other.mjs", content: "x" }
      }],
      apply: async () => { applied = true; return { ok: true }; }
    })
  });
  assert.equal(result.status, "rejected");
  assert.equal(applied, false);
});

test("rejects diagnoses that invent a finding or change its path", async () => {
  const result = await runRepairCycle({
    branch: "autonomous-repair-loop",
    maxAttempts: 2,
    adapters: adapters({
      validate: async () => ({ ok: false, summary: "test failed" }),
      diagnose: async () => ({
        findings: [{ id: "invented", path: "src/other.mjs", message: "new issue" }]
      })
    })
  });
  assert.equal(result.status, "diagnosis_failed");
});


test("rejects fully qualified refs to protected branches before inspection", async () => {
  let inspected = false;
  const result = await runRepairCycle({
    branch: "refs/heads/main",
    adapters: adapters({ inspect: async () => { inspected = true; return []; } })
  });
  assert.equal(result.status, "rejected");
  assert.equal(inspected, false);
});
