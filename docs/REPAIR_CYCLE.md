# Bounded Repair Cycle

The repair-cycle controller coordinates a single bounded improvement attempt. It is an orchestration boundary, not a sandbox.

## Flow

1. Inspect the disposable workspace and return structured findings.
2. Ask the proposal adapter for candidate patches.
3. Validate every patch with Patch Guard (development branch, allowed path and extension, text-only content, size limit).
4. Ask the workspace adapter to apply the guarded patch in a disposable workspace.
5. Run validation through the injected validation adapter.
6. If validation fails, record a diagnosis and retry only within the configured attempt limit.
7. Return a structured result and history. A successful result means only that the injected validator reported success.

## Adapter contract

- `inspect()` returns an array of findings.
- `propose(findings, attempt)` returns candidate objects containing a `patch`.
- `apply(patches, context)` returns `{ ok: true, workspace }` only after the isolated workspace confirms application.
- `validate(context)` returns `{ ok: true }` only after the actual checks finish successfully.
- `diagnose(context)` returns optional replacement findings for the next attempt.

Adapters are trusted host integrations and must enforce their own timeouts, resource quotas, filesystem boundaries, and network restrictions. The controller does not execute shell commands, access the filesystem, or create a sandbox itself.

## Safety limits

- Protected branches `main` and `master` are rejected.
- Patch Guard limits changes to approved `src/` and `test/` text files.
- Default retry limit is two; callers may select one to five attempts.
- Failed or unconfirmed application stops the cycle.
- Validation failure at the retry limit returns `retry_limit_reached`; it is never reported as success.
- The controller does not commit, push, merge, publish, or release changes.

## Current limitation

A production host still needs to implement and independently verify a disposable, least-privilege workspace and real build/test adapters. Until those exist, this module is a tested control-flow foundation, not autonomous self-modification.

## Restricted validation adapter

`src/agent/isolated-validation.mjs` provides a host-injected validation adapter. It accepts only these fixed commands:

- `npm run check`
- `npm test`

It refuses a workspace unless the host supplies a non-empty workspace ID and explicitly marks it `isolated: true`. It applies a bounded timeout (two minutes by default, five minutes maximum), aborts the supplied signal on timeout, and stops at the first failed command. The host executor receives explicit `network: "disabled"` and `secrets: "none"` requirements.

These flags are a contract to the host executor, not proof that the operating system has enforced network isolation or secret removal. The host must enforce those properties and must honor the abort signal. The adapter itself does not spawn a process.
