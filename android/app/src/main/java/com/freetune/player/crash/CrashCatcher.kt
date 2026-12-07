package com.freetune.player.crash

import android.content.Context
import android.util.Log
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * 轻量崩溃捕获器（诊断用）
 * ==================================
 * - 安装全局 UncaughtExceptionHandler，把 Java / Native 崩溃堆栈写入
 *   getExternalFilesDir(null)/crash.txt（与 RNFS.ExternalDirectoryPath 一致）。
 * - 写完仍交给系统默认 handler，保持原本的崩溃/重启行为不变。
 * - 下次启动时 MainActivity 可读取该文件并用原生 Dialog 展示，便于无 logcat 场景定位。
 */
object CrashCatcher {

    private const val TAG = "FreeTuneCrash"
    private const val CRASH_FILE = "crash.txt"

    @Volatile
    private var installed = false

    fun install(context: Context) {
        if (installed) return
        installed = true
        val appContext = context.applicationContext
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            try {
                val text = buildString {
                    append("==== ${now()} ${thread.name} ====\n")
                    val sw = StringWriter()
                    throwable.printStackTrace(PrintWriter(sw))
                    append(sw.toString())
                    // 打印 cause 链，native crash 往往在 Caused by 里
                    var cause = throwable.cause
                    while (cause != null) {
                        append("\n-- Caused by --\n")
                        val csw = StringWriter()
                        cause.printStackTrace(PrintWriter(csw))
                        append(csw.toString())
                        cause = cause.cause
                    }
                }
                writeCrash(appContext, text)
                Log.e(TAG, "uncaught crash recorded:\n$text")
            } catch (e: Throwable) {
                Log.e(TAG, "failed to write crash log", e)
            }
            // 交给系统默认处理器，保持原崩溃行为
            previous?.uncaughtException(thread, throwable)
        }
    }

    fun getCrashFile(context: Context): File =
        File(context.getExternalFilesDir(null), CRASH_FILE)

    fun writeCrash(context: Context, text: String) {
        runCatching {
            val file = getCrashFile(context)
            file.parentFile?.mkdirs()
            file.appendText(text + "\n")
        }
    }

    fun readCrash(context: Context): String =
        runCatching {
            val file = getCrashFile(context)
            if (file.exists()) file.readText() else ""
        }.getOrDefault("")

    fun clearCrash(context: Context) {
        runCatching { getCrashFile(context).delete() }
    }

    private fun now(): String =
        SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault()).format(Date())
}
