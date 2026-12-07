package com.freetune.player.lyricUtil

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.Drawable
import kotlin.math.min

/**
 * 桌面歌词卡片的「液态玻璃 3D」背景。
 *
 * 为什么不用 GradientDrawable 纯色/单段渐变：
 * 单色或两色渐变在手机上看就是一块死板的素色底，完全没有玻璃的通透感。
 * 这里用 6 层叠加模拟真实玻璃在暖色壁纸上的折射：
 *
 * 1. 基底斜向多段渐变：左上暖白 → 中部暖杏 → 右下淡紫反光（玻璃对不同波长折射不同）；
 * 2. 左上大面积柔光斑（RadialGradient）：液体表面的高光；
 * 3. 右下暖色折射光斑：把用户选的歌词主色渗进玻璃里，卡片与歌词同源；
 * 4. 顶部高光带：玻璃上沿反射，制造「凸起」的立体感；
 * 5. 底部内侧暗影：玻璃厚度产生的内阴影，3D 感的关键一层；
 * 6. 边缘渐变描边 + 内圈高光线：像玻璃切边一样勾出轮廓。
 *
 * 所有图层的透明度都跟随用户设置的「卡片透明度」，
 * 用户把它调到很低时依然只是淡淡的玻璃，不会变成实心色块。
 */
class LiquidGlassDrawable(
    private val cornerRadius: Float,
    private var cardOpacity: Float,
    private var accentColor: Int,
) : Drawable() {

    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1.2f
    }
    private val innerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1f
    }

    private val rect = RectF()
    private val path = Path()

    /** 卡片透明度变化时只改参数、复用同一个 Drawable，避免每次重建 */
    fun update(opacity: Float, accent: Int) {
        cardOpacity = opacity
        accentColor = accent
        invalidateSelf()
    }

    override fun draw(canvas: Canvas) {
        val b = bounds
        val w = b.width().toFloat()
        val h = b.height().toFloat()
        if (w <= 0f || h <= 0f) {
            return
        }
        val left = b.left.toFloat()
        val top = b.top.toFloat()
        val right = b.right.toFloat()
        val bottom = b.bottom.toFloat()
        rect.set(left, top, right, bottom)

        val radius = cornerRadius.coerceAtMost(min(w, h) / 2f)
        path.reset()
        path.addRoundRect(rect, radius, radius, Path.Direction.CW)

        val baseA = (255 * cardOpacity.coerceIn(0.06f, 1f)).toInt()
        val accentR = Color.red(accentColor)
        val accentG = Color.green(accentColor)
        val accentB = Color.blue(accentColor)

        canvas.save()
        canvas.clipPath(path)

        // 1) 基底：斜向暖白 → 暖杏 → 淡紫反光
        fillPaint.shader = LinearGradient(
            left, top, right, bottom,
            intArrayOf(
                argb(baseA, 0xFF, 0xFC, 0xF7),
                argb((baseA * 0.96f).toInt(), 0xFD, 0xEF, 0xE2),
                argb((baseA * 0.90f).toInt(), 0xF3, 0xE8, 0xF7),
            ),
            floatArrayOf(0f, 0.52f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(rect, fillPaint)

        // 2) 左上液态高光斑
        fillPaint.shader = RadialGradient(
            left + w * 0.20f,
            top - h * 0.10f,
            w * 0.70f,
            intArrayOf(
                argb((baseA * 0.62f).toInt(), 255, 255, 255),
                argb(0, 255, 255, 255),
            ),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(rect, fillPaint)

        // 3) 右下暖色折射：把歌词主色渗进玻璃，卡片与歌词同源
        fillPaint.shader = RadialGradient(
            right - w * 0.12f,
            bottom - h * 0.06f,
            w * 0.62f,
            intArrayOf(
                argb((baseA * 0.40f).toInt(), accentR, accentG, accentB),
                argb(0, accentR, accentG, accentB),
            ),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(rect, fillPaint)

        // 4) 顶部高光带：玻璃上沿反射
        val glowBottom = top + h * 0.48f
        fillPaint.shader = LinearGradient(
            left, top, left, glowBottom,
            intArrayOf(
                argb((baseA * 0.50f).toInt(), 255, 255, 255),
                argb(0, 255, 255, 255),
            ),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(left, top, right, glowBottom, fillPaint)

        // 5) 底部内侧暗影：玻璃厚度的立体感
        val shadowTop = bottom - h * 0.42f
        fillPaint.shader = LinearGradient(
            left, bottom, left, shadowTop,
            intArrayOf(
                argb((baseA * 0.26f).toInt(), 0x5A, 0x2F, 0x16),
                argb(0, 0x5A, 0x2F, 0x16),
            ),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(left, shadowTop, right, bottom, fillPaint)

        canvas.restore()

        // 6) 边缘描边：上亮下暗，像玻璃切边的反光
        strokePaint.strokeWidth = 1.2f
        strokePaint.shader = LinearGradient(
            left, top, right, bottom,
            intArrayOf(
                argb(0xE6, 255, 255, 255),
                argb(0x70, 255, 255, 255),
                argb(0xA6, 255, 255, 255),
            ),
            floatArrayOf(0f, 0.55f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawPath(path, strokePaint)

        // 7) 内圈高光线：加一层厚度，避免边缘像贴纸
        val inset = 1.6f
        val innerPath = Path().apply {
            addRoundRect(
                RectF(left + inset, top + inset, right - inset, bottom - inset),
                (radius - inset).coerceAtLeast(0f),
                (radius - inset).coerceAtLeast(0f),
                Path.Direction.CW,
            )
        }
        innerPaint.shader = LinearGradient(
            left, top, left, bottom,
            intArrayOf(
                argb(0x66, 255, 255, 255),
                argb(0x00, 255, 255, 255),
                argb(0x2E, 255, 255, 255),
            ),
            floatArrayOf(0f, 0.5f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawPath(innerPath, innerPaint)
    }

    private fun argb(a: Int, r: Int, g: Int, b: Int) = Color.argb(
        a.coerceIn(0, 255), r.coerceIn(0, 255), g.coerceIn(0, 255), b.coerceIn(0, 255),
    )

    override fun setAlpha(alpha: Int) {
        // 透明度由 cardOpacity 统一控制，这里不额外叠乘
    }

    override fun setColorFilter(colorFilter: ColorFilter?) {
        fillPaint.colorFilter = colorFilter
        strokePaint.colorFilter = colorFilter
        innerPaint.colorFilter = colorFilter
    }

    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}
