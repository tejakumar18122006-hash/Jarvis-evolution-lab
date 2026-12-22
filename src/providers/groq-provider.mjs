const DEFAULT_BASE_URL = "https://api.groq.com/openai/v1";
const DEFAULT_MODEL = "openai/gpt-oss-20b";

/**
 * Minimal Groq chat-completions adapter for the JARVIS agent runtime.
 * The API key is supplied at runtime and is never written to disk or logs.
 */
export class GroqProvider {
  constructor({
    apiKey = process.env.GROQ_API_KEY,
    model = process.env.GROQ_MODEL || DEFAULT_MODEL,
    baseUrl = process.env.GROQ_BASE_URL || DEFAULT_BASE_URL,
    fetchImpl = globalThis.fetch
  } = {}) {
    if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");
    this.apiKey = apiKey;
    this.model = model;
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.fetch = fetchImpl;
  }

  async chat(messages, { model = this.model, temperature, maxTokens, signal } = {}) {
    if (!this.apiKey || !String(this.apiKey).trim()) {
      throw new Error("GROQ_API_KEY is not configured");
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new TypeError("messages must be a non-empty array");
    }

    const body = { model, messages };
    if (temperature !== undefined) body.temperature = temperature;
    if (maxTokens !== undefined) body.max_completion_tokens = maxTokens;

    const response = await this.fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`
      },
      body: JSON.stringify(body),
      signal
    });

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new Error(`Groq returned an unreadable response (HTTP ${response.status})`);
    }

    if (!response.ok) {
      const message = payload?.error?.message || `HTTP ${response.status}`;
      throw new Error(`Groq API request failed: ${message}`);
    }

    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string") {
      throw new Error("Groq response did not contain assistant text");
    }
    return {
      content,
      model: payload.model || model,
      usage: payload.usage ?? null
    };
  }
}

export const GROQ_DEFAULT_MODEL = DEFAULT_MODEL;
export const GROQ_BASE_URL = DEFAULT_BASE_URL;
