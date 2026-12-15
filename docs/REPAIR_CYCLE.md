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

## Disposable workspace lifecycle integration

\`src/agent/disposable-repair-runner.mjs\` joins the repair controller to a host-supplied workspace provider. It provisions once, requires the provider to attest that the workspace is isolated, ephemeral, network-disabled and has no secrets, then passes the same workspace to inspection, patch application and validation. It attempts destruction in a finally path. If cleanup fails, the overall result is reported as failure even if validation had passed.

The provider contract requires \`provision\`, \`applyPatches\`, \`execute\` and \`destroy\`. Repair adapters supply \`inspect\`, \`propose\` and \`diagnose\`. The validation adapter still runs only the fixed syntax-check and unit-test commands.

**Important:** The current tests use a fake provider to verify lifecycle ordering and refusal behavior. They do not prove OS/container isolation. A production provider must implement and independently verify process, filesystem, network, secret, resource and timeout isolation before being trusted. No production shell executor is included in this repository.

## Docker-backed provider

\`src/agent/docker-workspace-provider.mjs\` supplies a real Docker container provider for a host with a trusted Docker daemon. It copies only \`src/\`, \`test/\` and \`package.json\` into a temporary workspace, creates a container with network mode \`none\`, a read-only root filesystem, all Linux capabilities dropped, no-new-privileges, PID/memory/CPU limits, and only the workspace plus bounded temporary filesystems writable. It inspects the created container's actual HostConfig and mount list before starting it. Only \`npm run check\` and \`npm test\` are accepted by the command executor. Patch application is revalidated with Patch Guard and path/symlink checks. Destruction removes both container and temporary workspace.

The image defaults to \`node:20-alpine\`; production deployments should pin it by digest. Pulling the image happens on the host before the isolated container starts, so the host needs registry access. The container itself has no network. Docker is a container isolation boundary, not a virtual machine; the Docker daemon and host kernel remain trusted. Do not run this provider on a shared or untrusted Docker host.

\`scripts/docker-repair-smoke.mjs\` creates an intentionally failing fixture, runs it through the Docker-backed repair runner, patches the defect, then requires syntax checks and unit tests to pass. CI invokes this smoke test on the development branch. A passing CI run is evidence for the GitHub runner's Docker environment, not a claim that every deployment host is configured identically.
