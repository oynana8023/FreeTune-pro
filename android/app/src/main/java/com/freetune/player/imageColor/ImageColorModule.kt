package com.freetune.player.imageColor

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.freetune.player.appWidget.CoverTint
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min

/**
 * 封面取色（原生）
 * ================
 * JS 侧 `@ft/utils/imageColors` 早前只有「按 uri 哈希生成 HSL」的降级实现，
 * 与 1.0.3.x「按封面真实取色」不是一回事。这里把取色搬回原生：
 *
 *  - dominant：复用上游小部件那套「饱和度加权平均」（{@link CoverTint}），
 *              鲜艳像素权重大，不会被大片灰白冲淡成泥色；
 *  - average ：全像素算术平均，用作大面积背景的兜底；
 *  - vibrant ：饱和度 × 亮度的加权峰值色，用于强调块。
 *
 * 三种颜色都以 `#RRGGBB` 返回；解不出（本地文件缺失 / 网络失败 / 全透明）时
 * 对应字段为 null，由 JS 回退到哈希色，调用方无需判空分支。
 */
class ImageColorModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "FTImageColor"

    /** 解码放到后台线程：封面多为网络图，绝不能在 JS 线程上阻塞 */
    private val executor = Executors.newFixedThreadPool(2)

    @ReactMethod
    fun getColors(uri: String, promise: Promise) {
        executor.execute {
            try {
                val bitmap = decodeSquare(uri)
                if (bitmap == null) {
                    promise.resolve(emptyResult())
                    return@execute
                }
                val side = SAMPLE_SIDE
                val sample = Bitmap.createScaledBitmap(bitmap, side, side, true)
                val pixels = IntArray(side * side)
                sample.getPixels(pixels, 0, side, 0, 0, side, side)
                if (sample !== bitmap) sample.recycle()
                bitmap.recycle()

                val result = Arguments.createMap()
                result.putString("dominant", CoverTint.dominantColor(pixels)?.let(::hex))
                result.putString("average", averageColor(pixels)?.let(::hex))
                result.putString("vibrant", vibrantColor(pixels)?.let(::hex))
                promise.resolve(result)
            } catch (e: Throwable) {
                // 取色失败不该冒泡成红屏：给空结果让 JS 回退
                promise.resolve(emptyResult())
            }
        }
    }

    private fun emptyResult() = Arguments.createMap().apply {
        putString("dominant", null)
        putString("average", null)
        putString("vibrant", null)
    }

    private fun decodeSquare(uri: String): Bitmap? {
        val stream: InputStream = openStream(uri) ?: return null
        return stream.use {
            val options = BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.ARGB_8888 }
            BitmapFactory.decodeStream(it, null, options)
        }
    }

    private fun openStream(uri: String): InputStream? {
        return try {
            when {
                uri.startsWith("http://", true) || uri.startsWith("https://", true) -> {
                    val conn = URL(uri).openConnection() as HttpURLConnection
                    conn.connectTimeout = 8000
                    conn.readTimeout = 8000
                    conn.instanceFollowRedirects = true
                    conn.inputStream
                }
                uri.startsWith("content://", true) ->
                    reactApplicationContext.contentResolver.openInputStream(Uri.parse(uri))
                uri.startsWith("file://", true) ->
                    Uri.parse(uri).path?.let { java.io.FileInputStream(it) }
                else -> {
                    val file = java.io.File(uri)
                    if (file.exists()) java.io.FileInputStream(file) else null
                }
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun averageColor(pixels: IntArray): Int? {
        var r = 0L
        var g = 0L
        var b = 0L
        var n = 0L
        for (p in pixels) {
            if ((p ushr 24) and 0xFF < 128) continue
            r += (p shr 16) and 0xFF
            g += (p shr 8) and 0xFF
            b += p and 0xFF
            n++
        }
        if (n == 0L) return null
        return rgb((r / n).toInt(), (g / n).toInt(), (b / n).toInt())
    }

    private fun vibrantColor(pixels: IntArray): Int? {
        var best = -1
        var bestScore = 0.0
        for (p in pixels) {
            val a = (p ushr 24) and 0xFF
            if (a < 128) continue
            val pr = (p shr 16) and 0xFF
            val pg = (p shr 8) and 0xFF
            val pb = p and 0xFF
            val hi = max(pr, max(pg, pb))
            val lo = min(pr, min(pg, pb))
            if (hi == 0) continue
            val sat = (hi - lo).toDouble() / hi
            // 饱和度为主、亮度为辅；过暗或过亮都压低，免得选到近黑/近白
            val score = sat * (hi / 255.0) * (1 - Math.abs(hi - 170) / 255.0)
            if (score > bestScore) {
                bestScore = score
                best = p
            }
        }
        return if (best < 0) null else rgb((best shr 16) and 0xFF, (best shr 8) and 0xFF, best and 0xFF)
    }

    private fun rgb(r: Int, g: Int, b: Int) =
        (0xFF shl 24) or (r.coerceIn(0, 255) shl 16) or (g.coerceIn(0, 255) shl 8) or b.coerceIn(0, 255)

    private fun hex(color: Int) = String.format("#%06X", color and 0xFFFFFF)

    private companion object {
        const val SAMPLE_SIDE = 32
    }
}
