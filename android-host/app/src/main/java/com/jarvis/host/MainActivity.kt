package com.jarvis.host

import android.app.Activity
import android.os.Bundle
import android.view.WindowManager

/**
 * Vision-first launcher shell. Camera capture is not started here; the next
 * stage will add an explicit, permission-gated passthrough session.
 */
class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.statusBarColor = android.graphics.Color.rgb(5, 13, 22)
        window.navigationBarColor = android.graphics.Color.rgb(5, 13, 22)
        window.decorView.systemUiVisibility = 0
        setContentView(VisionHomeView(this))
    }
}
