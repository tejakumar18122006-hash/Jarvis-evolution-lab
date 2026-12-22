package com.jarvis.host

/**
 * Typed boundary between the model-independent agent core and Android.
 * Implementations must validate inputs again at the native boundary.
 */
sealed interface HostAction {
    data class LaunchApp(val packageName: String) : HostAction
    data class OpenUrl(val url: String) : HostAction
    data class Tap(val x: Int, val y: Int) : HostAction
    data class Swipe(val fromX: Int, val fromY: Int, val toX: Int, val toY: Int, val durationMs: Long) : HostAction
    data class TypeText(val text: String) : HostAction
    data object PressBack : HostAction
    data object CaptureScreen : HostAction
}

sealed interface HostResult {
    data class Accepted(val detail: String = "") : HostResult
    data class Rejected(val reason: String) : HostResult
    data object RequiresUserConsent : HostResult
    data object CapabilityUnavailable : HostResult
}

/**
 * No implementation is wired yet. Each capability will be added behind
 * Android's permission/consent flow and JARVIS policy approval.
 */
interface AndroidHostBridge {
    suspend fun execute(action: HostAction): HostResult
    fun availableCapabilities(): Set<String>
}
