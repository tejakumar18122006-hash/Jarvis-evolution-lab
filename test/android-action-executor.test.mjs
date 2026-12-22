import test from "node:test";
import assert from "node:assert/strict";
import { AndroidActionExecutor } from "../src/agent/android-action-executor.mjs";

test("Android executor dispatches only declared capabilities", async () => {
  const calls = [];
  const executor = new AndroidActionExecutor({
    launchApp: async payload => { calls.push(payload.packageName); return true; },
    pressBack: async () => true
  });
  assert.equal(await executor.execute({ type: "launch_app", packageName: "com.example.app" }), true);
  assert.deepEqual(calls, ["com.example.app"]);
  assert.deepEqual(executor.capabilities(), ["launch_app", "press_back"]);
});

test("Android executor rejects unknown actions and missing host capabilities", async () => {
  const executor = new AndroidActionExecutor({});
  await assert.rejects(() => executor.execute({ type: "run_shell", command: "id" }), /Unsupported Android action/);
  await assert.rejects(() => executor.execute({ type: "tap", x: 1, y: 2 }), /capability is unavailable/);
});
