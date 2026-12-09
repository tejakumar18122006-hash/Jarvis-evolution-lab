import test from "node:test";
import assert from "node:assert/strict";
import { createIsolatedValidationAdapter, VALIDATION_COMMANDS } from "../src/agent/isolated-validation.mjs";

test("runs only the fixed check and test commands in a verified isolated workspace", async () => {
  const calls = [];
  const validate = createIsolatedValidationAdapter({
    execute: async input => { calls.push(input); return { ok: true, exitCode: 0 }; }
  });
  const result = await validate({ workspace: { id: "job-123", isolated: true } });
  assert.equal(result.ok, true);
  assert.deepEqual(calls.map(call => call.command), VALIDATION_COMMANDS);
  assert.ok(calls.every(call => call.network === "disabled" && call.secrets === "none"));
});

test("refuses workspaces without an explicit isolation guarantee", async () => {
  let called = false;
  const validate = createIsolatedValidationAdapter({ execute: async () => { called = true; return { ok: true }; } });
  const result = await validate({ workspace: { id: "local", isolated: false } });
  assert.equal(result.status, "workspace_not_verified");
  assert.equal(called, false);
});

test("stops after the first failed validation command", async () => {
  const calls = [];
  const validate = createIsolatedValidationAdapter({
    execute: async input => {
      calls.push(input.command);
      return { ok: false, exitCode: 1, summary: "unit tests failed" };
    }
  });
  const result = await validate({ workspace: { id: "job-456", isolated: true } });
  assert.equal(result.status, "validation_failed");
  assert.equal(calls.length, 1);
});

test("aborts a command that exceeds the configured timeout", async () => {
  let receivedSignal;
  const validate = createIsolatedValidationAdapter({
    timeoutMs: 1000,
    execute: async input => {
      receivedSignal = input.signal;
      return new Promise(() => {});
    }
  });
  const result = await validate({ workspace: { id: "job-timeout", isolated: true } });
  assert.equal(result.status, "validation_timed_out");
  assert.equal(receivedSignal.aborted, true);
});

test("rejects invalid timeout configuration", () => {
  assert.throws(() => createIsolatedValidationAdapter({ execute: async () => ({ ok: true }), timeoutMs: 10 }), RangeError);
});

test("requires an execution adapter", () => {
  assert.throws(() => createIsolatedValidationAdapter({}), TypeError);
});
