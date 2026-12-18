import test from "node:test";
import assert from "node:assert/strict";
import { createAiProposalAdapter } from "../src/agent/ai-proposal-adapter.mjs";

const finding = {
  id: "src/example.mjs:1:todo",
  path: "src/example.mjs",
  line: 1,
  rule: "todo",
  message: "Replace the TODO with a safe implementation"
};

test("accepts a model proposal only after Patch Guard validation", async () => {
  const adapter = createAiProposalAdapter({
    modelClient: {
      async complete(request) {
        assert.equal(request.responseFormat, "json");
        assert.match(request.system, /Return only JSON/);
        return JSON.stringify({
          candidates: [{
            findingId: finding.id,
            patch: { operation: "update", path: finding.path, content: "export const ready = true;" }
          }]
        });
      }
    }
  });
  const result = await adapter([finding], 1, { branch: "autonomous-repair-loop" });
  assert.equal(result.length, 1);
  assert.equal(result[0].findingId, finding.id);
  assert.equal(result[0].patch.content, "export const ready = true;");
});

test("rejects model output that targets a path other than the finding", async () => {
  const adapter = createAiProposalAdapter({
    modelClient: {
      async complete() {
        return JSON.stringify({
          candidates: [{
            findingId: finding.id,
            patch: { operation: "update", path: "src/other.mjs", content: "unsafe" }
          }]
        });
      }
    }
  });
  await assert.rejects(
    adapter([finding], 1, { branch: "autonomous-repair-loop" }),
    /Patch Guard/
  );
});

test("rejects malformed model JSON", async () => {
  const adapter = createAiProposalAdapter({ modelClient: { async complete() { return "not-json"; } } });
  await assert.rejects(adapter([finding], 1, { branch: "autonomous-repair-loop" }), /valid JSON/);
});

test("refuses protected branches before calling the model", async () => {
  let called = false;
  const adapter = createAiProposalAdapter({
    modelClient: { async complete() { called = true; return '{"candidates":[]}'; } }
  });
  await assert.rejects(adapter([finding], 1, { branch: "main" }), /non-protected branch/);
  assert.equal(called, false);
});

test("requires a host-injected model client", () => {
  assert.throws(() => createAiProposalAdapter(), /modelClient.complete/);
});


test("rejects AI proposals that target tests or configuration files", async () => {
  const adapter = createAiProposalAdapter({
    modelClient: {
      async complete() {
        return JSON.stringify({
          candidates: [{
            findingId: finding.id,
            patch: { operation: "update", path: "test/example.test.mjs", content: "unsafe" }
          }]
        });
      }
    }
  });
  await assert.rejects(adapter([finding], 1, { branch: "autonomous-repair-loop" }), /only modify files under src/);
});

test("rejects fully qualified protected branch refs before calling the model", async () => {
  let called = false;
  const adapter = createAiProposalAdapter({
    modelClient: { async complete() { called = true; return '{"candidates":[]}'; } }
  });
  await assert.rejects(adapter([finding], 1, { branch: "refs/heads/main" }), /non-protected branch/);
  assert.equal(called, false);
});
