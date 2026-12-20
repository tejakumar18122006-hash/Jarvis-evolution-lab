# Freefall-inspired Android Agent Adapter

## Scope

This adapter ports the useful Freefall control-loop ideas into the JavaScript
Evolution Lab without importing Freefall's desktop application or its
macOS/Windows/Linux mouse and keyboard backends.

## Control loop

`FreefallAgentLoop` implements a bounded cycle:

1. Observe the current app/screen state.
2. Ask an injected decision provider for a structured proposal.
3. Authorize every action through the existing JARVIS policy boundary.
4. Ask for human approval when the policy marks an action approval-sensitive.
5. Execute through an injected platform adapter.
6. Observe again on the next turn and verify completion.

The model is not trusted to authorize itself. Missing/negative policy decisions
stop the run. The loop has bounded turns and actions per turn and supports an
external AbortSignal or an explicit stop call.

## Android boundary

`AndroidActionExecutor` is a narrow bridge interface for these action types:
`launch_app`, `open_url`, `tap`, `swipe`, `type_text`, `press_back`,
and `capture_screen`.

It only calls capabilities actually exposed by the Android host. It does not
execute shell text, arbitrary JavaScript, arbitrary intent strings, or
unreviewed accessibility commands. The native Android host still needs to
enforce Android runtime permissions, foreground-service and MediaProjection
consent, package/URL validation, and user-visible controls.

## Deliberately not included

- No Freefall desktop UI automation backend.
- No direct model-provider/network client.
- No always-on microphone or wake-word service.
- No native Android bridge implementation.
- No automatic GitHub writes, merges, signing, or releases.

Those integrations must be added behind explicit interfaces and tested on the
target Android device. The adapter is a foundation, not evidence of a working
Android build.
