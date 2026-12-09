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
