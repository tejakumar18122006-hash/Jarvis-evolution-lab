# Existing Jarvis Project — Integration Notes

## Inspected source

Repository: `adewaskar/jarvis` (public upstream). This was inspected read-only; no upstream files were changed.

## Confirmed characteristics

- The upstream describes itself as a browser voice assistant with a React/Vite/Three.js interface and a Node.js bridge.
- Its package metadata uses TypeScript/JavaScript with Node.js 20 or newer.
- The bridge uses the Anthropic Claude Agent SDK.
- The documented voice path uses browser speech APIs, with optional voice/transcription providers.
- The bridge exposes a tool policy and documents default-deny behavior for effectful tools.
- Its documented tests use Node's built-in test runner.
- The upstream repository is not an Android launcher project. Its browser UI and local Node bridge cannot be assumed to provide native Android launcher behavior or 24/7 Android background execution.

## Integration implications

1. Keep Evolution Lab as a separate orchestration and validation project.
2. Treat the existing Jarvis codebase as a potential product integration target, not as a dependency to copy wholesale.
3. Preserve the upstream's permission-gating concepts, but independently review any implementation before reuse.
4. Design an explicit Android integration layer for launcher role, voice input/output, foreground services, lifecycle, and platform permissions.
5. Do not connect the agent to personal accounts, phone-control tools, or unrestricted shell execution by default.

## Limitations of this inspection

This was a repository metadata, root-file, package-manifest, and README inspection. It was not a full source-code audit, dependency audit, build, or runtime test. No compatibility or security certification is implied.

## Guarded AI proposal adapter

The Evolution Lab now includes `src/agent/ai-proposal-adapter.mjs`. It accepts a host-injected `modelClient.complete({ system, prompt, responseFormat })` implementation; the adapter itself has no network client and stores no credentials.

- Findings sent to the model are reduced to bounded IDs, paths, line numbers, rules, and messages.
- Input and output are size-limited, and the response must be strict JSON.
- Every candidate must refer to a known finding and use exactly that finding's path.
- All proposed patches pass through the existing Patch Guard before they are returned to the repair cycle.
- Protected branches are refused.

This is an integration seam, not a live model connection. A host must supply and configure a real model client. Provider credentials must remain outside the disposable Docker workspace. The adapter's automated tests use a mock model client and do not claim live-provider verification.


## Groq host adapter

The optional `src/agent/groq-model-client.mjs` implements the OpenAI-compatible Groq chat-completions API. Construct it on the trusted host with an explicit model name, a host-owned `secretProvider.get("GROQ_API_KEY")`, and (optionally) an injected fetch implementation. The API key is retrieved only when a completion is requested and is used only in the HTTPS authorization header. The client enforces JSON mode, a bounded prompt, a bounded completion-token count, and a 30-second request timeout. It does not log the key or include it in errors.

Example host wiring:

```js
import { createGroqModelClient } from "./src/agent/groq-model-client.mjs";
import { createAiProposalAdapter } from "./src/agent/ai-proposal-adapter.mjs";

const modelClient = createGroqModelClient({
  secretProvider: hostSecrets,
  model: process.env.GROQ_MODEL
});
const propose = createAiProposalAdapter({ modelClient });
// Pass propose as adapters.propose to runRepairCycle({ branch, adapters }).
```

Keep `GROQ_API_KEY` in the host's secret manager or runtime environment; never commit it, put it in a prompt, or mount it into the disposable Docker workspace. This repository integration is tested with mocked HTTP responses. A live Groq request has not been made until a host runtime supplies the secret and network access.


## AI failure diagnosis

`src/agent/ai-diagnosis-adapter.mjs` adds a host-injected diagnosis adapter that accepts bounded validation output, recent repair-cycle history, and the original inspector findings. It requires strict JSON, rejects unknown finding IDs and any path changes, and returns only annotations of existing inspected findings. The repair cycle passes those findings into diagnosis, records only a bounded summary and finding count, and uses the returned findings for the next bounded proposal attempt. Diagnosis output never bypasses the Patch Guard.

The diagnosis adapter can share the same host-injected Groq model client as the proposal adapter. Automated tests use a mock model client; they do not constitute a live Groq call.


## Shared Groq repair wiring

`src/agent/groq-repair-adapters.mjs` composes one host-created Groq model client with both the guarded AI proposal and AI diagnosis adapters. The host can pass `propose` and `diagnose` to the disposable repair runner while retaining credential ownership outside the workspace provider.

The integration test `test/groq-repair-adapters.test.mjs` uses a mocked Groq-compatible HTTP endpoint to exercise proposal, failed validation, AI diagnosis, a second proposal, and successful validation. It verifies that the shared client uses the host-provided API key only in the authorization header and that the key is absent from the repair result. This is an end-to-end wiring test, not a live Groq API test.

Example:

```js
import { createGroqRepairAdapters } from "./src/agent/groq-repair-adapters.mjs";

const ai = createGroqRepairAdapters({
  secretProvider: hostSecrets,
  model: process.env.GROQ_MODEL
});
// Keep hostSecrets and ai on the trusted host. Pass only ai.propose and
// ai.diagnose into the repair runner's adapters; never mount secrets in Docker.
```

Set `GROQ_API_KEY` in the host secret manager and `GROQ_MODEL` in the host runtime. Neither value belongs in the repository. A live provider run remains pending until a trusted host supplies the secret and permitted outbound HTTPS access.
