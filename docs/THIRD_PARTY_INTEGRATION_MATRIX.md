# JARVIS Source Reuse and Integration Matrix

This document records the intended reuse of the upstream projects. It does not claim that upstream source has already been copied or integrated.

## Integration decision

JARVIS is one Android-first product with a Vision mode. Reuse complete subsystems when their platform, architecture, security model, and license permit it. Do not merge repositories blindly or duplicate equivalent pipelines.

| Source | Intended reuse | Adaptation boundary |
|---|---|---|
| Freefall | Agent orchestration, observe/decide/authorize/act/verify concepts, model/provider abstraction, tool schemas and evaluation ideas | Freefall is primarily a desktop/macOS project. Port platform-independent logic and replace macOS screen/input executors with Android host capabilities. |
| OpenAI Skydive | Study real-time session, streaming, voice and computer-use interaction patterns where publicly documented | No accessible public source repository was confirmed in this audit. Do not assume code is available to copy. Do not make JARVIS depend on Skydive login, ChatGPT plan, or private protocols. |
| Joyride | Android MediaProjection, foreground service, accessibility lifecycle, voice session and user-visible control patterns | Selectively port Kotlin code after auditing exact files and dependencies. Remove Skydive-specific coupling. Preserve MIT notices. |
| VR-X | Vision rendering, camera passthrough, stereo layout, head tracking and existing hand tracking | Upstream repository currently has no declared license in GitHub metadata. Treat source as reference-only until the owner grants permission or a license is added. Do not copy source/assets into JARVIS yet. |
| SK Vision | Gesture semantics and interaction state design | Repository declares MIT. Reuse/adapt the minimal gesture logic needed, retain license notices, and connect to VR-X's existing hand landmarks rather than creating a second tracker. |

## Repository audit findings

- Freefall: MIT license; Python/macOS-oriented codebase.
- Joyride: MIT license; Kotlin Android codebase.
- SK Vision: MIT license; browser-based HTML/JavaScript codebase.
- VR-X: no license declared in the GitHub repository metadata at audit time. Public visibility alone does not grant permission to copy, modify, or redistribute code.
- Skydive: a public source repository suitable for copying was not confirmed during this audit. Use documented behaviour and public interfaces only unless source access and license are verified.

## Target architecture

```
Vision UI
  ├─ VR rendering / passthrough / head tracking (VR-X-derived, subject to permission)
  └─ Gesture state machine (SK Vision-derived)
             |
JARVIS Android Host (Kotlin; Joyride-derived patterns)
  ├─ MediaProjection consent + foreground capture
  ├─ Accessibility capability adapter
  ├─ Voice session + mute lifecycle
  └─ typed, validated capability API
             |
JARVIS Agent Core (Freefall-derived)
  ├─ observe → decide → authorize → act → verify
  ├─ provider-neutral model router
  └─ audit log + approval gate
```

## Rules for source reuse

1. Audit each source file and dependency before copying it.
2. Preserve copyright, license, NOTICE, attribution and third-party asset notices.
3. Never copy VR-X source or assets until a compatible license or written permission is confirmed.
4. Keep upstream projects as separate provenance references; record source URL, commit SHA, files copied, modifications and license.
5. Do not import desktop-only executors into Android. Port interfaces and platform-independent logic only.
6. Avoid copying secrets, credentials, account flows, analytics identifiers or provider-specific assumptions.
7. Keep user consent and native Android permission enforcement in the JARVIS host.
8. Keep the Vision rendering and hand-tracking pipeline single-instance; gesture logic consumes its landmarks.
9. Run dependency/license checks, syntax checks, unit tests and Android builds before considering a subsystem integrated.
10. Never claim a feature is integrated until it is present in the JARVIS repository and tested.

## Immediate implementation order

1. Build and validate the Android host scaffold.
2. Port the Freefall agent loop into a tested Android-compatible module and wire it to JARVIS planner/policy.
3. Implement the Joyride-inspired MediaProjection session and stop controls.
4. Add the typed Accessibility adapter with strict allowlisting and explicit user enablement.
5. Bring SK Vision gesture state logic into the Vision module after checking its exact source and license notice.
6. Resolve VR-X licensing before copying its rendering, camera or hand-tracking code; meanwhile use it as a behavioural/architecture reference.
7. Add provider-neutral streaming/voice transport. Use Skydive patterns only where publicly documented and independently implementable.
8. Integrate, test, profile and package for the target OnePlus device.

## Current implementation status

The Android host PR currently contains only a minimal app shell and typed bridge interface. No upstream runtime source from Freefall, Skydive, Joyride, VR-X or SK Vision has yet been copied into the Android module. No Android build or device test has yet been completed.
