import test from "node:test";
import assert from "node:assert/strict";
import { FreefallAgentLoop } from "../src/agent/freefall-agent-loop.mjs";

test("agent observes, acts, and verifies completion", async () => {
  const calls = [];
  const loop = new FreefallAgentLoop({
    observe: async () => ({ screen: "home" }),
    decide: async () => ({ done: true, actions: [{ type: "launch_app", target: "calendar" }] }),
    authorize: async () => ({ allowed: true }),
    execute: async action => { calls.push(action.type); return "ok"; },
    verify: async () => ({ done: true })
  });
  const result = await loop.run("Open calendar");
  assert.equal(result.status, "completed");
  assert.deepEqual(calls, ["launch_app"]);
});

test("agent denies actions by default when policy does not allow them", async () => {
  const loop = new FreefallAgentLoop({
    observe: async () => ({}),
    decide: async () => ({ actions: [{ type: "delete", target: "file" }] }),
    authorize: async () => ({ allowed: false, reason: "approval required" }),
    execute: async () => assert.fail("denied action must not execute")
  });
  const result = await loop.run("Delete file");
  assert.equal(result.status, "blocked");
});

test("approval-sensitive actions stop unless explicitly approved", async () => {
  const loop = new FreefallAgentLoop({
    observe: async () => ({}),
    decide: async () => ({ done: true, actions: [{ type: "external_message", target: "contact" }] }),
    authorize: async () => ({ allowed: true, requiresApproval: true }),
    approve: async () => false,
    execute: async () => assert.fail("unapproved action must not execute")
  });
  assert.equal((await loop.run("Send message")).status, "approval_required");
});

test("agent enforces per-turn action limit", async () => {
  const loop = new FreefallAgentLoop({
    observe: async () => ({}),
    decide: async () => ({ actions: Array.from({ length: 3 }, () => ({ type: "inspect" })) }),
    authorize: async () => ({ allowed: true }),
    execute: async () => "ok",
    limits: { maxActionsPerTurn: 2 }
  });
  assert.equal((await loop.run("Inspect")).status, "rejected");
});

test("stop interrupts before the next action", async () => {
  let loop;
  let executed = 0;
  loop = new FreefallAgentLoop({
    observe: async () => ({}),
    decide: async () => ({ actions: [{ type: "inspect" }, { type: "inspect" }] }),
    authorize: async () => ({ allowed: true }),
    execute: async () => { executed += 1; loop.stop("user interrupt"); }
  });
  const result = await loop.run("Inspect");
  assert.equal(executed, 1);
  assert.equal(result.status, "stopped");
});

test("explicit approval can authorize an approval-gated policy decision", async () => {
  let executed = false;
  const loop = new FreefallAgentLoop({
    observe: async () => ({}),
    decide: async () => ({ done: true, actions: [{ type: "external_message", target: "contact" }] }),
    authorize: async () => ({ allowed: false, requiresApproval: true, reason: "human approval required" }),
    approve: async () => true,
    execute: async () => { executed = true; return "sent"; },
    verify: async () => ({ done: true })
  });
  const result = await loop.run("Send message");
  assert.equal(executed, true);
  assert.equal(result.status, "completed");
});
