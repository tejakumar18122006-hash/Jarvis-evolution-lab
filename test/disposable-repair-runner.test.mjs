import test from "node:test";
import assert from "node:assert/strict";
import { createDisposableRepairRunner } from "../src/agent/disposable-repair-runner.mjs";

const workspace = {
  id: "ephemeral-job-1",
  isolated: true,
  ephemeral: true,
  networkDisabled: true,
  secretsAvailable: false
};
const finding = { id: "todo-1", path: "src/sample.mjs", rule: "TODO", message: "TODO marker" };
const patch = { operation: "update", path: "src/sample.mjs", content: "export const fixed = true;\n" };

function setup(overrides = {}) {
  const calls = [];
  const provider = {
    provision: async input => { calls.push(["provision", input]); return workspace; },
    applyPatches: async input => { calls.push(["apply", input]); return { ok: true, workspace: input.workspace }; },
    execute: async input => { calls.push(["execute", input]); return { ok: true, exitCode: 0 }; },
    destroy: async input => { calls.push(["destroy", input]); },
    ...overrides.provider
  };
  const adapters = {
    inspect: async input => { calls.push(["inspect", input]); return [finding]; },
    propose: async (findings, attempt, input) => { calls.push(["propose", input]); return [{ findingId: finding.id, patch }]; },
    diagnose: async input => { calls.push(["diagnose", input]); return { findings: [finding] }; },
    ...overrides.adapters
  };
  return { calls, provider, adapters };
}

test("runs inspection, patching and both validation commands in one disposable workspace", async () => {
  const state = setup();
  const run = createDisposableRepairRunner(state.provider);
  const result = await run({ branch: "autonomous-repair-loop", adapters: state.adapters });
  assert.equal(result.status, "completed");
  assert.equal(result.ok, true);
  assert.equal(state.calls.filter(call => call[0] === "execute").length, 2);
  const ids = state.calls
    .filter(call => ["inspect", "apply", "execute", "destroy"].includes(call[0]))
    .map(call => call[1].workspace.id);
  assert.ok(ids.every(id => id === workspace.id));
  assert.equal(state.calls.at(-1)[0], "destroy");
});

test("rejects protected branches before provisioning", async () => {
  const state = setup();
  const run = createDisposableRepairRunner(state.provider);
  const result = await run({ branch: "main", adapters: state.adapters });
  assert.equal(result.status, "rejected");
  assert.equal(state.calls.length, 0);
});

test("refuses a workspace that does not attest all isolation controls", async () => {
  const state = setup({ provider: { provision: async () => ({ ...workspace, networkDisabled: false }) } });
  const run = createDisposableRepairRunner(state.provider);
  const result = await run({ branch: "feature-x", adapters: state.adapters });
  assert.equal(result.status, "workspace_not_isolated");
  assert.equal(state.calls.at(-1)[0], "destroy");
  assert.equal(state.calls.some(call => call[0] === "inspect"), false);
});

test("does not report success when disposable workspace cleanup fails", async () => {
  const state = setup({ provider: { destroy: async () => { throw new Error("cleanup unavailable"); } } });
  const run = createDisposableRepairRunner(state.provider);
  const result = await run({ branch: "feature-x", adapters: state.adapters });
  assert.equal(result.status, "cleanup_failed");
  assert.equal(result.ok, false);
  assert.equal(result.priorResult.status, "completed");
});

test("requires inspection, proposal and diagnosis adapters", async () => {
  const state = setup({ adapters: { propose: undefined } });
  const run = createDisposableRepairRunner(state.provider);
  const result = await run({ branch: "feature-x", adapters: state.adapters });
  assert.equal(result.status, "rejected");
  assert.equal(state.calls.length, 0);
});

test("destroys a provisioned workspace when inspection throws", async () => {
  const state = setup({ adapters: { inspect: async () => { throw new Error("inspect failed"); } } });
  const run = createDisposableRepairRunner(state.provider);
  const result = await run({ branch: "feature-x", adapters: state.adapters });
  assert.equal(result.status, "inspection_failed");
  assert.equal(state.calls.at(-1)[0], "destroy");
});

test("attempts cleanup even when provision returns malformed metadata", async () => {
  const malformedHandle = { isolated: true, ephemeral: true, networkDisabled: true, secretsAvailable: false };
  const state = setup({
    provider: {
      provision: async () => malformedHandle,
      destroy: async input => { state.calls.push(["destroy", input]); }
    }
  });
  const run = createDisposableRepairRunner(state.provider);
  const result = await run({ branch: "feature-x", adapters: state.adapters });
  assert.equal(result.status, "workspace_not_isolated");
  assert.equal(state.calls.at(-1)[0], "destroy");
  assert.equal(state.calls.at(-1)[1].workspace, malformedHandle);
});

test("rejects incomplete provider implementations", () => {
  assert.throws(() => createDisposableRepairRunner({ provision() {} }), TypeError);
});
