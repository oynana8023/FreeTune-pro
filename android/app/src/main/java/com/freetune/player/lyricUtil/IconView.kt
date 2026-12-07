package com.freetune.player.lyricUtil

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.view.View
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * 桌面歌词控制栏的矢量线稿图标。
 *
 * 为什么不用 emoji / 系统图标：
 * - emoji（🔒 ⏮ ▶ ⏭ ⚙）在大多数国产 ROM 上会被渲染成彩色卡通图，
 *   与 FreeTune 暖阳 UI 的扁平暖棕线稿风格完全冲突；
 * - 系统 drawable 在不同 API 上形态不一，还会被 ROM 主题染色；
 * - 用 Path 在 24x24 逻辑坐标系手绘后整体等比缩放，
 *   任意 dpi 都清晰锐利，颜色也完全跟随暖阳设计变量。
 *
 * 交互约定：本 View 不设置 OnClickListener，触摸由 LyricView 的
 * 命中测试统一处理（悬浮窗是非标准窗口，自绘命中更可控）。
 */
class IconView(context: Context) : View(context) {

    enum class Icon {
        PREV,
        PLAY,
        PAUSE,
        NEXT,
        LOCK,
        UNLOCK,
        SETTINGS,
        CLOSE,
    }

    var icon: Icon = Icon.PLAY
        set(value) {
            field = value
            invalidate()
        }

    /** 线条颜色（默认暖棕，与卡片内文字一致） */
    var tint: Int = COLOR_ICON
        set(value) {
            field = value
            invalidate()
        }

    /** 是否画圆形底 */
    var showBackground: Boolean = true
        set(value) {
            field = value
            invalidate()
        }

    /** 底色（未激活时是极淡的暖橙） */
    var bgColor: Int = COLOR_BG_IDLE
        set(value) {
            field = value
            invalidate()
        }

    /** 激活态：实心暖橙底 + 白色线条（用于「锁定」「播放态」等状态表达） */
    var active: Boolean = false
        set(value) {
            field = value
            invalidate()
        }

    /** 禁用/次要态：整体降低不透明度 */
    var dimmed: Boolean = false
        set(value) {
            field = value
            invalidate()
        }

    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
        strokeWidth = 2.1f
    }

    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }

    private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }

    private val iconBox = 24f

    override fun onDraw(canvas: Canvas) {
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) {
            return
        }
        val cx = w / 2f
        val cy = h / 2f

        if (showBackground) {
            bgPaint.color = if (active) COLOR_ACTIVE else bgColor
            canvas.drawCircle(cx, cy, min(w, h) / 2f, bgPaint)
        }

        val paintColor = if (active && showBackground) Color.WHITE else tint
        strokePaint.color = paintColor
        fillPaint.color = paintColor
        // dimmed 直接作用在画笔 alpha 上，避免 View.alpha 影响父容器
        val alpha = if (dimmed) 110 else 255
        strokePaint.alpha = alpha
        fillPaint.alpha = alpha

        // 把 24x24 逻辑坐标等比映射到控件中心
        val box = min(w, h) * 0.60f
        val scale = box / iconBox
        canvas.save()
        canvas.translate(cx - box / 2f, cy - box / 2f)
        canvas.scale(scale, scale)

        when (icon) {
            Icon.PREV -> drawPrev(canvas)
            Icon.PLAY -> drawPlay(canvas)
            Icon.PAUSE -> drawPause(canvas)
            Icon.NEXT -> drawNext(canvas)
            Icon.LOCK -> drawLock(canvas, opened = false)
            Icon.UNLOCK -> drawLock(canvas, opened = true)
            Icon.SETTINGS -> drawGear(canvas)
            Icon.CLOSE -> drawClose(canvas)
        }

        canvas.restore()
    }

    // ---------------- 各图标绘制（逻辑坐标 24x24，线宽 2.1） ----------------

    private fun drawPolyline(canvas: Canvas, vararg pts: Float) {
        val path = Path()
        path.moveTo(pts[0], pts[1])
        var i = 2
        while (i + 1 < pts.size) {
            path.lineTo(pts[i], pts[i + 1])
            i += 2
        }
        canvas.drawPath(path, strokePaint)
    }

    /** 上一首：|◀ */
    private fun drawPrev(canvas: Canvas) {
        val tri = Path().apply {
            moveTo(16.5f, 6f)
            lineTo(16.5f, 18f)
            lineTo(7.5f, 12f)
            close()
        }
        canvas.drawPath(tri, strokePaint)
        drawPolyline(canvas, 19.5f, 6f, 19.5f, 18f)
    }

    /** 播放：▶ */
    private fun drawPlay(canvas: Canvas) {
        val tri = Path().apply {
            moveTo(7.5f, 5.5f)
            lineTo(18.5f, 12f)
            lineTo(7.5f, 18.5f)
            close()
        }
        canvas.drawPath(tri, strokePaint)
    }

    /** 暂停：|| */
    private fun drawPause(canvas: Canvas) {
        val saved = strokePaint.strokeWidth
        strokePaint.strokeWidth = 2.8f
        drawPolyline(canvas, 9f, 5.5f, 9f, 18.5f)
        drawPolyline(canvas, 15f, 5.5f, 15f, 18.5f)
        strokePaint.strokeWidth = saved
    }

    /** 下一首：▶| */
    private fun drawNext(canvas: Canvas) {
        val tri = Path().apply {
            moveTo(7.5f, 6f)
            lineTo(7.5f, 18f)
            lineTo(16.5f, 12f)
            close()
        }
        canvas.drawPath(tri, strokePaint)
        drawPolyline(canvas, 19.5f, 6f, 19.5f, 18f)
    }

    /**
     * 锁 / 解锁。
     * 闭锁：锁体居中、锁钩正上方闭合；
     * 开锁：锁体右移、锁钩向左上张开且右端悬空 —— 一眼可辨。
     */
    private fun drawLock(canvas: Canvas, opened: Boolean) {
        if (opened) {
            val body = RectF(9f, 11f, 20f, 20f)
            canvas.drawRoundRect(body, 2.4f, 2.4f, strokePaint)
            val hook = Path().apply {
                moveTo(12f, 11f)
                lineTo(12f, 6f)
                arcTo(RectF(12f, 3f, 18f, 9f), 180f, 180f, false)
                lineTo(18f, 9f)
            }
            canvas.drawPath(hook, strokePaint)
        } else {
            val body = RectF(6.5f, 11f, 17.5f, 20f)
            canvas.drawRoundRect(body, 2.4f, 2.4f, strokePaint)
            val hook = Path().apply {
                moveTo(9f, 11f)
                lineTo(9f, 7f)
                arcTo(RectF(9f, 4f, 15f, 10f), 180f, 180f, false)
                lineTo(15f, 11f)
            }
            canvas.drawPath(hook, strokePaint)
        }
    }

    /** 设置：齿轮（中心孔 + 外环 + 8 齿） */
    private fun drawGear(canvas: Canvas) {
        val c = 12f
        canvas.drawCircle(c, c, 6.2f, strokePaint)
        canvas.drawCircle(c, c, 2.3f, strokePaint)
        val saved = strokePaint.strokeWidth
        strokePaint.strokeWidth = 2.4f
        for (i in 0 until 8) {
            val angle = Math.toRadians((i * 45).toDouble())
            val cs = cos(angle).toFloat()
            val sn = sin(angle).toFloat()
            canvas.drawLine(
                c + 6.6f * cs,
                c + 6.6f * sn,
                c + 9.8f * cs,
                c + 9.8f * sn,
                strokePaint,
            )
        }
        strokePaint.strokeWidth = saved
    }

    /** 关闭：× */
    private fun drawClose(canvas: Canvas) {
        drawPolyline(canvas, 7f, 7f, 17f, 17f)
        drawPolyline(canvas, 17f, 7f, 7f, 17f)
    }

    companion object {
        private val COLOR_ICON = Color.parseColor("#FF6B3F1F")
        private val COLOR_BG_IDLE = Color.parseColor("#14DF7B45")
        private val COLOR_ACTIVE = Color.parseColor("#FFDF7B45")
    }
}
