# Groq model provider

JARVIS uses Groq through its OpenAI-compatible Chat Completions API.

## Runtime configuration

Set these values in the runtime environment or a protected secret store:

- `GROQ_API_KEY` — required; create/manage it in the Groq console.
- `GROQ_MODEL` — optional; defaults to `openai/gpt-oss-20b`.
- `GROQ_BASE_URL` — optional; defaults to `https://api.groq.com/openai/v1`.

Never commit the API key, put it in Android source/resources, or print it in logs. For an Android release, the preferred design is a small authenticated backend that holds the provider key; a key embedded in an APK can be extracted.

## Usage

```js
import { GroqProvider } from "./src/providers/groq-provider.mjs";

const groq = new GroqProvider();
const answer = await groq.chat([
  { role: "system", content: "You are JARVIS, a concise assistant." },
  { role: "user", content: "Hello, JARVIS." }
]);

console.log(answer.content);
```

The adapter accepts an injected `fetchImpl` for deterministic tests and accepts an AbortSignal for cancellation. It does not execute tools or Android actions; the Freefall agent loop must continue to authorize every proposed action independently.

## Validation

Run `npm test`. Tests mock the HTTP endpoint and do not use a real API key or consume Groq quota.

## Important scope

This adds the provider adapter to the JARVIS JavaScript orchestration core. It does not yet wire the provider into the Android app, configure a live secret, or prove a live API call. Those require a runtime deployment/configuration step and a real key check outside source control.
