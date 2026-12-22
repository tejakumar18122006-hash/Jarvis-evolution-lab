import test from "node:test";
import assert from "node:assert/strict";
import { GroqProvider, GROQ_BASE_URL, GROQ_DEFAULT_MODEL } from "../src/providers/groq-provider.mjs";

test("sends an authenticated OpenAI-compatible chat request", async () => {
  let request;
  const provider = new GroqProvider({
    apiKey: "test-secret",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, json: async () => ({
        model: GROQ_DEFAULT_MODEL,
        choices: [{ message: { content: "Hello from Groq" } }],
        usage: { total_tokens: 12 }
      }) };
    }
  });
  const result = await provider.chat([{ role: "user", content: "Say hello" }], { temperature: 0.2, maxTokens: 64 });
  assert.equal(request.url, `${GROQ_BASE_URL}/chat/completions`);
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers.authorization, "Bearer test-secret");
  assert.deepEqual(JSON.parse(request.options.body), {
    model: GROQ_DEFAULT_MODEL,
    messages: [{ role: "user", content: "Say hello" }],
    temperature: 0.2,
    max_completion_tokens: 64
  });
  assert.equal(result.content, "Hello from Groq");
  assert.equal(result.model, GROQ_DEFAULT_MODEL);
  assert.equal(result.usage.total_tokens, 12);
});

test("requires a key and rejects empty messages", async () => {
  const noKey = new GroqProvider({ apiKey: "", fetchImpl: async () => { throw new Error("unexpected fetch"); } });
  await assert.rejects(noKey.chat([{ role: "user", content: "hello" }]), /GROQ_API_KEY is not configured/);
  const provider = new GroqProvider({ apiKey: "test-secret", fetchImpl: async () => { throw new Error("unexpected fetch"); } });
  await assert.rejects(provider.chat([]), /messages must be a non-empty array/);
});

test("reports API errors without exposing the API key", async () => {
  const provider = new GroqProvider({
    apiKey: "test-secret",
    fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ error: { message: "Invalid API Key" } }) })
  });
  await assert.rejects(provider.chat([{ role: "user", content: "hello" }]),
    error => error.message.includes("Invalid API Key") && !error.message.includes("test-secret"));
});
