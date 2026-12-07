package com.freetune.player.apkInstaller

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

/**
 * 应用内更新：调起系统安装界面安装已下载的 APK。
 *
 * Android 7.0 (API 24) 起禁止向其它 App 暴露 file:// URI，必须通过 FileProvider
 * 生成 content:// URI 并授予临时读取权限，否则安装会抛 FileUriExposedException。
 * Android 8.0 (API 26) 起安装未知来源应用需要 REQUEST_INSTALL_PACKAGES 权限，
 * 由用户在系统设置中授权（canInstallUnknownApps / openInstallSettings 配合引导）。
 */
class ApkInstallerModule(context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {

    private val reactContext: ReactApplicationContext = context

    override fun getName() = "ApkInstaller"

    /** 判断当前应用是否已被授予「安装未知应用」权限（Android 8+） */
    @ReactMethod
    fun canInstallUnknownApps(promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            promise.resolve(true)
            return
        }
        val granted = reactContext.packageManager.canRequestPackageInstalls()
        promise.resolve(granted)
    }

    /** 跳转到「安装未知应用」设置页，引导用户为本应用授权 */
    @ReactMethod
    fun openInstallSettings(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val uri = Uri.parse("package:${reactContext.packageName}")
                val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, uri)
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                reactContext.startActivity(intent)
                promise.resolve(true)
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.reject("OPEN_SETTINGS_ERROR", e.message, e)
        }
    }

    /**
     * 调起系统安装界面。
     * @param apkPath 已下载 APK 的绝对路径（须在 FileProvider 配置的目录内）。
     */
    @ReactMethod
    fun installApk(apkPath: String, promise: Promise) {
        try {
            val file = File(apkPath)
            if (!file.exists()) {
                promise.reject("APK_NOT_FOUND", "APK 文件不存在: $apkPath")
                return
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                !reactContext.packageManager.canRequestPackageInstalls()
            ) {
                promise.reject("INSTALL_PERMISSION_DENIED", "尚未授予安装未知应用权限")
                return
            }

            val uri: Uri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                FileProvider.getUriForFile(
                    reactContext,
                    "${reactContext.packageName}.fileprovider",
                    file,
                )
            } else {
                Uri.fromFile(file)
            }

            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            // 老版本需要 package 信息，新版本系统会自动处理
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
                intent.putExtra(Intent.EXTRA_PACKAGE_NAME, reactContext.packageName)
            }

            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("INSTALL_ERROR", e.message, e)
        }
    }
}
