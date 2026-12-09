# Security and Approval Policy

## Default-deny permissions

Agents begin with read-only access. A task must declare the minimum permissions it needs. A policy layer checks the requested action, target, branch, and scope before execution.

## Allowed without per-step approval

Within the approved development workspace, agents may inspect source, draft plans, create or edit files on designated feature branches, run non-destructive tests, and prepare pull requests. Actions must be logged and reversible where practical.

## Always require human approval

- Merging into `main` or another protected/stable branch.
- Publishing an app, release, package, or public deployment.
- Signing builds or accessing release keystores.
- Changing repository visibility, permissions, collaborators, or security settings.
- Deleting repositories, branches, data, or user files.
- Spending money, provisioning paid infrastructure, or increasing usage limits.
- Sending messages or taking actions on external accounts as the user.

## Secrets and sensitive data

- Store secrets in a dedicated secret manager or protected CI variables.
- Never place secrets in source files, prompts, issues, commits, artifacts, or logs.
- Redact tokens, passwords, private keys, personal identifiers, and sensitive environment values from logs.
- Rotate any credential that is accidentally exposed.

## Isolation

Builds and generated code run in disposable workspaces with restricted network and filesystem access. Do not execute untrusted generated code on the host or on the user's phone without an explicit, reviewed deployment step.

## Failure handling

Use bounded retries. Stop on permission errors, suspected secret exposure, destructive commands, unexpected network access, or repeated test failures. Preserve logs and report the exact blocker instead of bypassing controls.

## Audit trail

Every task records its goal, plan, permission decision, files changed, commit/PR references, test commands, results, and timestamps. Logs must not contain secrets.