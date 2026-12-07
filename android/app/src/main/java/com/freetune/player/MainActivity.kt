package com.freetune.player

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.appcompat.app.AlertDialog
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory
import expo.modules.splashscreen.SplashScreenManager
import com.freetune.player.appWidget.WidgetIntents
import com.freetune.player.crash.CrashCatcher

class MainActivity : ReactActivity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    supportFragmentManager.fragmentFactory = RNScreensFragmentFactory()
    SplashScreenManager.registerOnActivity(this)
    super.onCreate(savedInstanceState)
    // 重建（savedInstanceState 非空）时系统重发的是旧 Intent，不算新的入口
    if (savedInstanceState == null) WidgetIntents.markNowPlayingRequested(intent)
    showCrashReportIfAny()
  }

  /**
   * 诊断：上次进程若崩过，弹原生对话框展示堆栈（无 logcat 场景靠截图定位）。
   * 与 1.0.3.x 行为一致：只展示最近 6000 字，可整段复制，关闭即清除。
   */
  private fun showCrashReportIfAny() {
    val crash = CrashCatcher.readCrash(this)
    if (crash.isBlank()) return
    val shown = if (crash.length > 6000) crash.takeLast(6000) else crash
    val dialog = AlertDialog.Builder(this)
      .setTitle("检测到上次崩溃（诊断信息）")
      .setMessage(shown)
      .setPositiveButton("复制全部") { _, _ ->
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("FreeTune崩溃日志", crash))
      }
      .setNeutralButton("清除并继续") { _, _ -> CrashCatcher.clearCrash(this) }
      .setCancelable(true)
      .create()
    dialog.setOnDismissListener { CrashCatcher.clearCrash(this) }
    try {
      dialog.show()
    } catch (_: Exception) {
      // Activity 未就绪时忽略，下次启动仍会显示
    }
  }

  /**
   * singleTask 下外部入口走这里。只有正在播放页入口才 setIntent 并记一笔（React 未就绪时系统那次 url 事件
   * 会被丢掉，由 JS 就绪后一次性消费，重复送达也只跳一次页）；打开文件等其它 Intent 保持原交付路径，
   * 否则启动阶段 getInitialURL 与 url 事件会各处理一次、同一个文件播两遍
   */
  override fun onNewIntent(intent: Intent) {
    if (WidgetIntents.isNowPlaying(intent)) {
      setIntent(intent)
      WidgetIntents.markNowPlayingRequested(intent)
    }
    super.onNewIntent(intent)
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "FreeTune"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
