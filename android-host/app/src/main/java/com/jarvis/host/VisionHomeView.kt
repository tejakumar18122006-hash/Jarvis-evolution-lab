package com.jarvis.host

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.view.View
import kotlin.math.min

/**
 * Premium spatial UI shell. The camera surface is intentionally not simulated:
 * the status remains "camera link pending" until the consent-based CameraX
 * passthrough pipeline is connected.
 */
class VisionHomeView(context: Context) : View(context) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val bounds = RectF()
    private val cyan = Color.rgb(104, 226, 235)
    private val muted = Color.rgb(145, 169, 184)
    private val white = Color.rgb(235, 246, 250)

    init {
        contentDescription = "JARVIS Vision. Camera link pending. Spatial interface preview."
        setLayerType(View.LAYER_TYPE_SOFTWARE, null)
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        p.shader = LinearGradient(0f, 0f, w, h,
            intArrayOf(Color.rgb(5, 13, 22), Color.rgb(8, 24, 34), Color.rgb(4, 10, 18)),
            null, Shader.TileMode.CLAMP)
        canvas.drawRect(0f, 0f, w, h, p)
        p.shader = null

        // Fine spatial guide marks: deliberately low contrast so they never
        // compete with a future live passthrough camera layer.
        p.color = Color.argb(22, 125, 220, 232)
        p.strokeWidth = dp(1f)
        val step = dp(44f)
        var x = 0f
        while (x < w) { canvas.drawLine(x, 0f, x, h, p); x += step }
        var y = 0f
        while (y < h) { canvas.drawLine(0f, y, w, y, p); y += step }

        drawTopBar(canvas, w)
        drawCenterMark(canvas, w, h)
        drawBottomBar(canvas, w, h)
    }

    private fun drawTopBar(c: Canvas, w: Float) {
        val left = dp(22f)
        val top = dp(28f)
        text(c, "JARVIS", left, top + dp(16f), dp(13f), white, true, 1.8f)
        text(c, "VISION SYSTEM", left, top + dp(35f), dp(8f), muted, true, 1.5f)

        val label = "CAMERA LINK PENDING"
        val size = dp(8f)
        val pillW = dp(154f)
        val pillH = dp(30f)
        bounds.set(w - pillW - left, top, w - left, top + pillH)
        p.color = Color.argb(34, 104, 226, 235)
        p.style = Paint.Style.FILL
        c.drawRoundRect(bounds, pillH / 2f, pillH / 2f, p)
        p.color = Color.argb(105, 104, 226, 235)
        p.style = Paint.Style.STROKE
        p.strokeWidth = dp(0.8f)
        c.drawRoundRect(bounds, pillH / 2f, pillH / 2f, p)
        p.style = Paint.Style.FILL
        p.color = Color.rgb(245, 184, 94)
        c.drawCircle(bounds.left + dp(13f), bounds.centerY(), dp(3f), p)
        text(c, label, bounds.left + dp(23f), bounds.centerY() + size * .36f, size, white, true, .8f)
    }

    private fun drawCenterMark(c: Canvas, w: Float, h: Float) {
        val cx = w / 2f
        val cy = h * .48f
        val r = min(w, h) * .105f
        p.color = Color.argb(35, 104, 226, 235)
        p.style = Paint.Style.STROKE
        p.strokeWidth = dp(1f)
        c.drawCircle(cx, cy, r, p)
        p.color = Color.argb(75, 104, 226, 235)
        c.drawCircle(cx, cy, r * .72f, p)
        c.drawArc(cx-r*1.2f, cy-r*1.2f, cx+r*1.2f, cy+r*1.2f, -70f, 95f, false, p)
        c.drawArc(cx-r*1.2f, cy-r*1.2f, cx+r*1.2f, cy+r*1.2f, 110f, 85f, false, p)
        p.style = Paint.Style.FILL
        p.color = cyan
        c.drawCircle(cx, cy, dp(2.5f), p)
        text(c, "SPATIAL INTERFACE", cx, cy + r + dp(31f), dp(9f), muted, true, 2f, true)
        text(c, "Passthrough engine not connected yet", cx, cy + r + dp(50f), dp(10f), white, false, .2f, true)
    }

    private fun drawBottomBar(c: Canvas, w: Float, h: Float) {
        val margin = dp(20f)
        val barH = dp(62f)
        bounds.set(margin, h - barH - dp(24f), w - margin, h - dp(24f))
        p.color = Color.argb(190, 10, 25, 36)
        p.style = Paint.Style.FILL
        c.drawRoundRect(bounds, dp(20f), dp(20f), p)
        p.color = Color.argb(65, 104, 226, 235)
        p.style = Paint.Style.STROKE
        p.strokeWidth = dp(1f)
        c.drawRoundRect(bounds, dp(20f), dp(20f), p)
        p.style = Paint.Style.FILL

        val labels = listOf("GESTURES", "CAMERA", "SETTINGS")
        val cell = bounds.width() / 3f
        labels.forEachIndexed { i, label ->
            val cx = bounds.left + cell * (i + .5f)
            p.color = if (i == 0) cyan else muted
            c.drawCircle(cx, bounds.centerY() - dp(7f), dp(3f), p)
            text(c, label, cx, bounds.centerY() + dp(17f), dp(8f), if (i == 0) white else muted, true, 1f, true)
        }
    }

    private fun text(c: Canvas, value: String, x: Float, y: Float, size: Float,
                     color: Int, bold: Boolean, spacing: Float, centered: Boolean = false) {
        p.color = color
        p.textSize = size
        p.typeface = if (bold) Typeface.create("sans-serif-medium", Typeface.NORMAL)
                     else Typeface.create("sans-serif", Typeface.NORMAL)
        p.letterSpacing = spacing / 10f
        p.textAlign = if (centered) Paint.Align.CENTER else Paint.Align.LEFT
        c.drawText(value, x, y, p)
    }

    private fun dp(value: Float): Float = value * resources.displayMetrics.density
}
