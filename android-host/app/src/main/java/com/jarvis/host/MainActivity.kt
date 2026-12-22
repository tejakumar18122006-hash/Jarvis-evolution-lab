package com.jarvis.host

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

/**
 * Minimal host shell. Screen capture, microphone, and accessibility are
 * deliberately not requested or started by this activity.
 */
class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(
            TextView(this).apply {
                text = "JARVIS Android Host\nNative capability layer: initialized"
                textSize = 18f
                setPadding(32, 48, 32, 32)
            }
        )
    }
}
