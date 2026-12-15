# Jarvis Evolution Lab — Initial Architecture

## 1. Goals

Build a modular engineering system that can plan work, propose code changes, run checks, diagnose failures, and prepare reviewable improvements for the Jarvis Android project. The lab is a development system; it is not itself the finished Jarvis launcher.

## 2. High-level components

1. **Orchestrator** — accepts a user goal, creates a bounded task plan, tracks state, and schedules permitted work.
2. **Evolution Brain** — decomposes goals into small tasks, records assumptions, selects tools, and evaluates results. It must not bypass policy gates.
3. **Repository Adapter** — reads the selected repository and creates changes only on designated development branches.
4. **Developer Agent** — produces focused patches with tests and a change summary.
5. **Isolated Workspace** — executes builds and tests in disposable, least-privilege environments without access to production secrets.
6. **Diagnostics and Repair** — classifies failures, proposes a fix, and reruns relevant checks; repeated failures stop and escalate.
7. **Evaluation Engine** — checks formatting, static analysis, unit tests, integration tests, build outputs, and regression criteria.
8. **Approval and Release Gate** — prepares a pull request and evidence. Human approval is required before merging to stable branches, signing, or releasing.
9. **Observability** — records task IDs, tool actions, commit references, test results, errors, and timestamps while redacting secrets.

## 3. Proposed flow

`Goal → Plan → Policy check → Work branch → Patch → Isolated validation → Evaluation → Pull request → Human review → Merge/release`

A failed validation returns to diagnosis with a bounded retry count. It must not silently merge or release.

## 4. Trust boundaries

- Treat repository files, issue text, build output, and model-generated content as untrusted input.
- Give each agent only the permissions required for its task.
- Keep credentials outside the repository and outside model-visible logs.
- Separate read, write, test, merge, and release permissions.
- Require explicit human approval for destructive actions and externally visible releases.

## 5. Android constraints

The Android product must respect runtime permissions, foreground-service rules, battery optimization, background execution limits, accessibility restrictions, and user consent. Always-on wake-word behavior and offline speech/AI are feasibility workstreams, not guaranteed capabilities.

## 6. Initial implementation boundaries

The first implementation should be a small, testable orchestration core with typed task states, policy checks, structured logs, and mock tool adapters. Real repository writes and Android build execution should be added only after the core has automated tests and an isolated runner.

## 7. Open decisions

- Runtime language and framework for the orchestration service.
- Hosting and job-queue provider for continuous operation.
- Model/provider abstraction and offline model strategy.
- Android app/launcher integration boundary with the existing `open-jarvis` project.
- License and contribution policy.