import test from "node:test";
import assert from "node:assert/strict";
import { createGroqRepairAdapters } from "../src/agent/groq-repair-adapters.mjs";
import { runRepairCycle } from "../src/agent/repair-cycle.mjs";

const finding = {
  id: "finding-1",
  path: "src/sample.mjs",
  line: 1,
  rule: "TODO",
  message: "TODO marker remains"
};
const patch = {
  operation: "update",
  path: "src/sample.mjs",
  content: "export const repaired = true;\\n"
};

function jsonResponse(content) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] })
  };
}

test("shared Groq wiring completes a bounded AI diagnosis and retry cycle", async () => {
  const responses = [
    { candidates: [{ findingId: finding.id, patch }] },
    { summary: "The first validation failed; retry the inspected finding.", findings: [finding] },
    { candidates: [{ findingId: finding.id, patch }] }
  ];
  const requests = [];
  const fetchImpl = async (url, options) => {
    requests.push({ url, options });
    return jsonResponse(responses.shift());
  };
  const secretProvider = {
    get: async name => {
      assert.equal(name, "GROQ_API_KEY");
      return "test-secret-value-that-is-not-real";
    }
  };
  const ai = createGroqRepairAdapters({
    secretProvider,
    fetchImpl,
    model: "llama-3.3-70b-versatile"
  });

  let validationCount = 0;
  const result = await runRepairCycle({
    branch: "autonomous-repair-loop",
    maxAttempts: 2,
    adapters: {
      inspect: async () => [finding],
      propose: ai.propose,
      diagnose: ai.diagnose,
      apply: async () => ({ ok: true, workspace: "test-disposable-workspace" }),
      validate: async () => (++validationCount === 1
        ? { ok: false, summary: "Unit test failed on first attempt" }
        : { ok: true, summary: "Unit tests passed on retry" })
    }
  });

  assert.equal(result.status, "completed");
  assert.equal(result.attempts, 2);
  assert.equal(validationCount, 2);
  assert.equal(requests.length, 3);
  assert.ok(requests.every(item => item.url === "https://api.groq.com/openai/v1/chat/completions"));
  assert.ok(requests.every(item => item.options.headers.authorization === "Bearer test-secret-value-that-is-not-real"));
  assert.ok(requests.every(item => item.options.body.includes('"response_format":{"type":"json_object"}')));
  assert.equal(JSON.stringify(result).includes("test-secret-value-that-is-not-real"), false);
});

test("shared Groq wiring rejects missing host credentials before making a request", async () => {
  let requested = false;
  const ai = createGroqRepairAdapters({
    secretProvider: { get: async () => undefined },
    fetchImpl: async () => { requested = true; throw new Error("must not run"); },
    model: "llama-3.3-70b-versatile"
  });

  await assert.rejects(
    () => ai.modelClient.complete({ system: "system", prompt: "prompt", responseFormat: "json" }),
    /GROQ_API_KEY is not configured/
  );
  assert.equal(requested, false);
});
