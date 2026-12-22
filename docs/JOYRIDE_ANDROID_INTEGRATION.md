# Joyride Android Integration Plan

## Decision

Use `fundotinc/joyride` as the reference implementation and selective Android-native foundation for JARVIS. Do not ship Joyride as a separate assistant and do not couple JARVIS intelligence to OpenAI Skydive.

Upstream: https://github.com/fundotinc/joyride
Upstream license: MIT (copyright notice must be retained for any copied or adapted source).

## What to reuse or adapt

| Joyride subsystem | JARVIS use | Integration boundary |
|---|---|---|
| MediaProjection capture lifecycle | User-consented screen observation | Native Android capture service; fresh consent and visible session state |
| AccessibilityService | App navigation and supported UI actions | Narrow allowlisted action API; no unrestricted remote command execution |
| Foreground service + notification | Visible, stoppable active-assistant session | JARVIS-owned lifecycle and stop control |
| WebRTC transport patterns | Optional low-latency screen/audio transport | Provider-neutral transport interface; disabled unless user enables remote processing |
| Microphone session/mute handling | Push-to-talk or explicitly active voice sessions | Android microphone permission, visible indicator and immediate mute/stop |
| Quick Settings tile and widget | Fast JARVIS entry points | JARVIS-branded controls; no hidden always-on capture |

## What not to reuse as a dependency

- Skydive-specific login, account/workspace selection, signaling, protocol messages, usage limits, or service assumptions.
- Any requirement that JARVIS must use ChatGPT Pro or a particular model provider.
- Joyride's session duration and UX as a fixed JARVIS product requirement.
- Any behavior that streams screen/audio without a clear user-visible consent state.

JARVIS must retain its own model/provider abstraction (Groq, compatible cloud providers, and local providers where feasible). Freefall's observe/decide/authorize/act/verify loop remains the agent control plane.

## Target architecture

```
JARVIS Vision UI (VR-X + SK Vision gesture layer)
                    |
             JARVIS Agent Core
       Freefall loop + JARVIS policy
                    |
         Typed Android capability API
                    |
       JARVIS Android Host (Kotlin)
       |          |           |
  Screen       Accessibility  Voice
 capture       actions        session
       |          |           |
 Foreground service + notification + Quick Settings entry
                    |
       Optional provider-neutral transport
                    |
       JARVIS model/provider router
```

The Android host exposes only typed operations such as `capture_screen`, `launch_app`, `tap`, `swipe`, `type_text`, and `press_back`. Validate package names, coordinate bounds, text length, URL schemes, action frequency, and session state on the native side. The agent policy remains authoritative; the model cannot grant itself permission.

## Safety and privacy requirements

1. Screen capture starts only after Android's MediaProjection consent flow.
2. Accessibility is opt-in, explained, and revocable in Android Settings.
3. Show a persistent notification and visible in-app status while capture/control is active.
4. Provide a one-tap stop control; stop capture, microphone and remote input together.
5. Microphone defaults to off until the user explicitly starts voice interaction.
6. Sensitive actions (messages, calls, purchases, payments, deleting data, permissions, credentials) require an explicit per-action user approval.
7. Redact credentials and sensitive fields from observations and logs where feasible.
8. No raw screen/audio leaves the device unless the user enables a named provider/session and is told what is transmitted.
9. Never treat Accessibility permission as blanket consent for arbitrary actions.

## Android compatibility notes

Joyride currently declares Android 13+ (minSdk 33), compiles against SDK 37, and packages ARM32/ARM64 native WebRTC libraries. JARVIS must confirm its own compile SDK, target SDK, ABI and Android 16 behavior before adopting dependencies. Keep the capture/accessibility host separate from the VR rendering layer so Vision mode can consume observations without owning Android permissions.

## Implementation sequence

1. Complete and validate the Freefall agent foundation PR.
2. Create a JARVIS-owned Android host module and define the typed bridge contract.
3. Port/adapt the minimal MediaProjection + foreground-service lifecycle, preserving upstream MIT notices for any copied code.
4. Add AccessibilityService operations behind the typed allowlist and existing JARVIS policy.
5. Add local/mock bridge tests before enabling real device actions.
6. Add user-visible session, mute, pause and emergency-stop controls.
7. Integrate voice and optional provider transport.
8. Connect Vision mode to the same Android capability API; do not duplicate camera/hand-tracking pipelines.

## Current limitations

This document is an integration design, not an implementation claim. No Joyride source has yet been copied into JARVIS, no Android module has been built, and no device permissions or runtime actions have been tested.
