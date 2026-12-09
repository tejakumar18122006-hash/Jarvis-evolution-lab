import test from "node:test";
import assert from "node:assert/strict";
import { createGroqModelClient } from "../src/agent/groq-model-client.mjs";

const key = "gsk_test_key_that_is_long_enough_123";

test("sends bounded JSON chat request using host-provided key", async () => {
  let request;
  const client = createGroqModelClient({
    secretProvider: { async get(name) { assert.equal(name, "GROQ_API_KEY"); return key; } },
    model: "openai/gpt-oss-120b",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, async json() { return { choices: [{ message: { content: '{"candidates":[]}' } }] }; } };
    }
  });
  const result = await client.complete({ system: "system", prompt: "prompt", responseFormat: "json" });
  assert.equal(result.content, '{"candidates":[]}');
  assert.equal(request.url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(request.options.headers.authorization, `Bearer ${key}`);
  const body = JSON.parse(request.options.body);
  assert.equal(body.model, "openai/gpt-oss-120b");
  assert.deepEqual(body.response_format, { type: "json_object" });
  assert.equal(body.messages[1].content, "prompt");
});

test("fails closed when the host secret is unavailable", async () => {
  let called = false;
  const client = createGroqModelClient({
    secretProvider: { async get() { return undefined; } },
    model: "llama-3.3-70b-versatile",
    fetchImpl: async () => { called = true; }
  });
  await assert.rejects(client.complete({ system: "s", prompt: "p" }), /not configured/);
  assert.equal(called, false);
});

test("does not expose provider response bodies in HTTP errors", async () => {
  const client = createGroqModelClient({
    secretProvider: { async get() { return key; } },
    model: "llama-3.3-70b-versatile",
    fetchImpl: async () => ({ ok: false, status: 401, async text() { return key; } })
  });
  await assert.rejects(client.complete({ system: "s", prompt: "p" }), /HTTP status 401/);
});

test("rejects oversized prompts before retrieving credentials", async () => {
  let secretRead = false;
  const client = createGroqModelClient({
    secretProvider: { async get() { secretRead = true; return key; } },
    model: "llama-3.3-70b-versatile",
    fetchImpl: async () => { throw new Error("must not fetch"); }
  });
  await assert.rejects(client.complete({ system: "s", prompt: "x".repeat(64000) }), /64 KiB/);
  assert.equal(secretRead, false);
});

test("requires an explicit model and secret provider", () => {
  assert.throws(() => createGroqModelClient(), /secretProvider/);
  assert.throws(() => createGroqModelClient({ secretProvider: { get() {} } }), /model name/);
});
