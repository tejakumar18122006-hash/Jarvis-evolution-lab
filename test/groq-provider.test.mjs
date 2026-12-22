import test from "node:test";
import assert from "node:assert/strict";
import { GroqProvider, GROQ_BASE_URL, GROQ_DEFAULT_MODEL } from "../src/providers/groq-provider.mjs";

test("Groq provider sends an authenticated OpenAI-compatible chat request", async () => {
  let request;
  const provider = new GroqProvider({
    apiKey: "test-secret",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          model: GROQ_DEFAULT_MODEL,
          choices: [{ message: { content: "Hello from Groq" } }],
          usage: { total_tokens: 12 }
        })
      };
    }
  });

  const result = await provider.chat([{ role: "user", content: "Say hello" }], {
    temperature: 0.2,
    maxTokens: 64
  });

  assert.equal(request.url, `${GROQ_BASE_URL}/chat/completions`);
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers.authorization, "Bearer test-secret");
  assert.equal(request.options.headers["content-type"], "application/json");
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

test("Groq provider requires a key without exposing a secret", async () => {
  const provider = new GroqProvider({ apiKey: "", fetchImpl: async () => { throw new Error("must not call fetch"); } });
  await assert.rejects(
    provider.chat([{ role: "user", content: "hello" }]),
    /GROQ_API_KEY is not configured/
  );
});

test("Groq provider rejects empty message lists", async () => {
  const provider = new GroqProvider({ apiKey: "test-secret", fetchImpl: async () => { throw new Error("must not call fetch"); } });
  await assert.rejects(provider.chat([]), /messages must be a non-empty array/);
});

test("Groq provider reports API errors without printing credentials", async () => {
  const provider = new GroqProvider({
    apiKey: "test-secret",
    fetchImpl: async () => ({
      ok: false,
      status: 401,
      json: async () => ({ error: { message: "Invalid API Key" } })
    })
  });
  await assert.rejects(
    provider.chat([{ role: "user", content: "hello" }]),
    error => error.message.includes("Invalid API Key") && !error.message.includes("test-secret")
  );
});
