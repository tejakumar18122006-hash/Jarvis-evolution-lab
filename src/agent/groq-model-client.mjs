/**
 * Minimal Groq chat-completions client.
 *
 * The host injects fetch and a secret provider. No key is read from disk,
 * logged, serialized into prompts, or passed to a repair workspace.
 */
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const MAX_PROMPT_CHARS = 64000;
const MAX_COMPLETION_TOKENS = 8192;

export function createGroqModelClient({
  secretProvider,
  fetchImpl = globalThis.fetch,
  model,
  maxCompletionTokens = 4096
} = {}) {
  if (!secretProvider || typeof secretProvider.get !== "function") {
    throw new TypeError("A host secretProvider.get(name) is required");
  }
  if (typeof fetchImpl !== "function") throw new TypeError("A fetch implementation is required");
  if (typeof model !== "string" || !/^[a-zA-Z0-9._/-]{1,100}$/.test(model)) {
    throw new TypeError("A valid Groq model name must be configured");
  }
  if (!Number.isInteger(maxCompletionTokens) || maxCompletionTokens < 1 || maxCompletionTokens > MAX_COMPLETION_TOKENS) {
    throw new RangeError("maxCompletionTokens must be between 1 and 8192");
  }

  return Object.freeze({
    async complete({ system, prompt, responseFormat = "json" } = {}) {
      if (typeof system !== "string" || typeof prompt !== "string" ||
          system.length + prompt.length > MAX_PROMPT_CHARS) {
        throw new Error("Groq request prompt is missing or exceeds the 64 KiB limit");
      }
      if (responseFormat !== "json") throw new Error("Only JSON response format is supported");

      const apiKey = await secretProvider.get("GROQ_API_KEY");
      if (typeof apiKey !== "string" || apiKey.trim().length < 20 || apiKey.length > 512) {
        throw new Error("GROQ_API_KEY is not configured in the host secret provider");
      }

      const response = await fetchImpl(GROQ_ENDPOINT, {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt }
          ],
          response_format: { type: "json_object" },
          max_completion_tokens: maxCompletionTokens,
          temperature: 0.1
        }),
        signal: AbortSignal.timeout(30000)
      });

      if (!response?.ok) {
        const status = Number.isInteger(response?.status) ? response.status : 0;
        throw new Error(`Groq request failed with HTTP status ${status}`);
      }
      const payload = await response.json();
      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || content.length === 0 || content.length > 64000) {
        throw new Error("Groq returned an empty or oversized completion");
      }
      return { content };
    }
  });
}
