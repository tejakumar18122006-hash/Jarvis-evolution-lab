# Implementation Roadmap

## Phase 0 — Foundation (current)
- [x] Create isolated `evolution-foundation` branch.
- [x] Document product direction and repository safety rules.
- [x] Define component boundaries and trust boundaries.
- [ ] Select the orchestration runtime and deployment target.
- [ ] Add repository contribution and licensing decisions.

## Phase 1 — Reliable orchestration core
- Define typed task, run, artifact, and approval states.
- Implement deterministic task planning interfaces.
- Add policy checks before every tool action.
- Add structured, secret-redacting audit logs.
- Unit-test state transitions, retries, cancellation, and policy denial.

**Exit criteria:** automated tests cover normal, failed, cancelled, and denied task flows; no external write tools are enabled by default.

## Phase 2 — Safe developer workspace
- Add a disposable workspace abstraction.
- Add repository read and patch-generation adapters.
- Restrict writes to named feature branches.
- Add diff inspection and secret scanning.
- Generate pull requests with test evidence.

**Exit criteria:** a sample change can be built and tested in isolation and proposed as a pull request without touching `main`.

## Phase 3 — Validation and repair
- Add formatting, lint, static analysis, unit and integration test runners.
- Capture reproducible build metadata and logs.
- Classify failures and allow bounded repair attempts.
- Stop on repeated failures or policy violations.

**Exit criteria:** intentionally introduced defects are detected; repair proposals pass the full validation suite before being proposed.

## Phase 4 — Jarvis Android integration
- Inspect the existing Android project before selecting integration points.
- Establish a reproducible Android build pipeline.
- Test launcher behavior, voice interaction, permissions, and lifecycle behavior.
- Add offline capability experiments and document device limitations.

**Exit criteria:** build and test results are reproducible and documented on supported devices.

## Phase 5 — Controlled continuous operation
- Add a job queue, health checks, and restart strategy.
- Add bounded scheduled maintenance tasks and alerting.
- Add human-controlled approval for merges and releases.
- Measure cost, latency, reliability, and battery/network impact.

**Exit criteria:** unattended jobs can run safely within explicit quotas and cannot merge or release without approval.

## Release rule

No phase is considered complete because files were written. Completion requires passing its stated exit criteria and retaining test evidence.