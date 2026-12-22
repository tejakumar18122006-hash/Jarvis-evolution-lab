# JARVIS Android Host

This is a standalone Android application module for the native capability layer.

## Initial scope

- Android app shell targeting API 36, minimum API 33.
- Typed Kotlin action contract for the Freefall agent adapter.
- No screen capture, microphone, accessibility, remote input, or background service is enabled in this scaffold.

## Planned implementation order

1. Add explicit MediaProjection consent and a foreground capture service.
2. Add session state, persistent notification, pause and one-tap stop.
3. Add AccessibilityService only after an opt-in explanation and explicit Android Settings enablement.
4. Implement the typed action allowlist with native input validation.
5. Add tests and device validation before connecting the agent loop.

## Build

Open this directory as a standalone Gradle project in Android Studio, or use a compatible Gradle installation with the Android SDK installed:

```sh
gradle :app:assembleDebug
gradle :app:testDebugUnitTest
```

A Gradle wrapper has not been added yet. The module has not been built or tested on a device.
