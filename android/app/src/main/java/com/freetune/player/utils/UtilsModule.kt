package com.freetune.player.utils; // replace your-apps-package-name with your app’s package name
import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Environment
import android.util.DisplayMetrics
import android.view.WindowInsets
import android.view.WindowManager
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import kotlin.system.exitProcess

class UtilsModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {

    private val reactContext: ReactApplicationContext = context;

    private companion object {
        /** 存储权限运行时申请请求码 */
        const val STORAGE_REQUEST_CODE = 1001
    }

    override fun getName() = "NativeUtils"

    @ReactMethod
    fun exitApp() {
        val activity = reactContext.currentActivity
        activity?.finishAndRemoveTask()
        android.os.Process.killProcess(android.os.Process.myPid())
        exitProcess(0)
    }

    /**
     * 存储权限检查。
     *
     * 采用「媒体读取」模型（Google Play 认可），而非 MANAGE_EXTERNAL_STORAGE：
     *   - Android 13+ (TIRAMISU)：READ_MEDIA_AUDIO
     *   - Android 11–12：READ_EXTERNAL_STORAGE
     *   - Android 10 及以下：READ + WRITE_EXTERNAL_STORAGE
     *
     * 兼容处理：若设备仍授予了「所有文件访问」（旧版本升级用户手动开启），
     * 也视为已授权，避免升级后本地音乐突然不可用。
     */
    @ReactMethod
    fun checkStoragePermission(promise: Promise) {
        val mediaGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.READ_MEDIA_AUDIO
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.READ_EXTERNAL_STORAGE
            ) == PackageManager.PERMISSION_GRANTED
        }

        val allFilesGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Environment.isExternalStorageManager()
        } else {
            false
        }

        promise.resolve(mediaGranted || allFilesGranted)
    }

    /**
     * 申请存储权限。
     * 走系统运行时权限弹窗（而非跳到「所有文件访问」设置页），
     * 这样在未声明 MANAGE_EXTERNAL_STORAGE 的情况下也能正常工作。
     */
    @ReactMethod
    fun requestStoragePermission() {
        val activity = reactContext.currentActivity ?: return
        val permission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.READ_MEDIA_AUDIO
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }
        ActivityCompat.requestPermissions(activity, arrayOf(permission), STORAGE_REQUEST_CODE)
    }

    /**
     * 探测当前窗口支持的所有物理刷新率（Hz）。
     * Android 11 (API 30)+ 用 Display.getSupportedModes()；低版本返回 [60f]。
     * JS 层据此决定是否为歌词滚动请求高刷（Android 15 起默认锁 60Hz）。
     */
    @ReactMethod
    fun getSupportedRefreshRates(promise: Promise) {
        val rates = mutableListOf<Float>()
        try {
            val activity = reactContext.currentActivity
            val display = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                activity?.display
            } else {
                @Suppress("DEPRECATION")
                (reactContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay
            }
            if (display != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                display.supportedModes?.forEach { mode ->
                    val hz = mode.refreshRate
                    if (hz > 0f) rates.add(hz)
                }
            }
        } catch (_: Exception) {
            // 某些定制 ROM 会抛异常，回退到 60Hz
        }
        if (rates.isEmpty()) rates.add(60f)
        // 去重 + 升序
        val distinct = rates.distinct().sorted()
        val array = Arguments.createArray()
        distinct.forEach { array.pushDouble(it.toDouble()) }
        promise.resolve(array)
    }

    /**
     * 为当前窗口请求最高刷新率，让歌词滚动 / 封面旋转跑满高刷。
     * 关键背景：Android 15 (API 35) 起系统默认把帧率锁在 60Hz 省电，
     * 必须显式调用 Window.setFrameRate() 才会解锁 90/120Hz。
     * 系统仍可能因省电/温控降帧，这里只是"请求"而非强制。
     */
    @ReactMethod
    fun requestHighFrameRate() {
        // setFrameRate 是 API 31 (Android 12) 引入；低版本系统本身默认跟随高刷，无需请求。
        // 用反射调用以兼容各 flavor 的编译 classpath，避免符号解析差异。
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
        try {
            val activity = reactContext.currentActivity ?: return
            val window = activity.window ?: return
            val display = activity.display ?: return
            val maxRate = display.supportedModes?.maxOfOrNull { it.refreshRate } ?: 60f
            // Window.setFrameRate(float, int)；FRAME_RATE_COMPATIBILITY_DEFAULT 常量值 = 0
            val method = android.view.Window::class.java.getMethod(
                "setFrameRate", Float::class.javaPrimitiveType, Int::class.javaPrimitiveType
            )
            method.invoke(window, maxRate, 0)
        } catch (_: Exception) {
            // 低端机 / ROM 不支持时静默降级，绝不影响播放
        }
    }

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun getWindowDimensions(): WritableMap {
        val windowManager = reactApplicationContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val displayMetrics: DisplayMetrics = reactApplicationContext.resources.displayMetrics
        val density = displayMetrics.density

        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            // Android 11 (API 30) 及以上使用新 API
            val windowMetrics = windowManager.currentWindowMetrics
            val insets = windowMetrics.windowInsets.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars())
            val bounds = windowMetrics.bounds

            val totalWidthPx = bounds.width()
            val totalHeightPx = bounds.height()

            val leftInsetPx = insets.left
            val rightInsetPx = insets.right
            val topInsetPx = insets.top
            val bottomInsetPx = insets.bottom

            val usableWidthPx = totalWidthPx - leftInsetPx - rightInsetPx
            val usableHeightPx = totalHeightPx - topInsetPx - bottomInsetPx

            val usableWidthDp = usableWidthPx / density
            val usableHeightDp = usableHeightPx / density

            Arguments.createMap().apply {
                putDouble("width", usableWidthDp.toDouble())
                putDouble("height", usableHeightDp.toDouble())
            }
        } else {
            // Android 10 及以下使用旧 API
            val display = windowManager.defaultDisplay
            val realSize = android.graphics.Point()
            display.getRealSize(realSize)

            // 获取状态栏和导航栏高度
            val resources = reactApplicationContext.resources
            var statusBarHeight = 0
            var navigationBarHeight = 0

            // 状态栏高度
            val statusBarResourceId = resources.getIdentifier("status_bar_height", "dimen", "android")
            if (statusBarResourceId > 0) {
                statusBarHeight = resources.getDimensionPixelSize(statusBarResourceId)
            }

            // 导航栏高度
            val navigationBarResourceId = resources.getIdentifier("navigation_bar_height", "dimen", "android")
            if (navigationBarResourceId > 0) {
                navigationBarHeight = resources.getDimensionPixelSize(navigationBarResourceId)
            }

            val usableWidthPx = realSize.x
            val usableHeightPx = realSize.y - statusBarHeight - navigationBarHeight

            val usableWidthDp = usableWidthPx / density
            val usableHeightDp = usableHeightPx / density

            Arguments.createMap().apply {
                putDouble("width", usableWidthDp.toDouble())
                putDouble("height", usableHeightDp.toDouble())
            }
        }
    }
}
