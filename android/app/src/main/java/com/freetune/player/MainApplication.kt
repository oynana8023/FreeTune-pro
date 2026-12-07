package com.freetune.player

import android.app.Application
import android.content.res.Configuration
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.freetune.player.appWidget.NativeAppWidgetPackage
import com.freetune.player.appWidget.PlaybackWidgets
import com.freetune.player.audio.NativeAudioPackage
import com.freetune.player.download.NativeDownloadPackage
import com.freetune.player.floatingLyric.NativeFloatingLyricPackage
import com.freetune.player.crash.CrashCatcher
import com.freetune.player.imageColor.ImageColorPackage
import com.freetune.player.lyricUtil.LyricUtilPackage
import com.freetune.player.mp3Util.Mp3UtilPackage
import com.freetune.player.apkInstaller.ApkInstallerPackage
import com.freetune.player.utils.UtilsPackage
import com.freetune.player.mediaScanner.NativeMediaScannerPackage
import com.freetune.player.sharedStorage.NativeSharedStoragePackage
import com.freetune.player.system.NativeSystemPackage
import com.freetune.player.tags.NativeAudioTagsPackage
import com.freetune.player.timer.NativeTimerPackage
import expo.modules.ApplicationLifecycleDispatcher
import expo.modules.ExpoReactHostFactory

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    ExpoReactHostFactory.getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
          add(NativeAudioPackage())
          add(NativeDownloadPackage())
          add(NativeSystemPackage())
          add(NativeTimerPackage())
          add(NativeAudioTagsPackage())
          // FreeTune 自有的桌面悬浮歌词（原生卡片 + LiquidGlass），与上游 NativeFloatingLyric 并存但只启用这一套
          add(LyricUtilPackage())
          add(UtilsPackage())
          add(Mp3UtilPackage())
          add(ApkInstallerPackage())
          // 封面取色（原生）：JS 侧 imageColors 的真实取色来源
          add(ImageColorPackage())
          add(NativeFloatingLyricPackage())
          add(NativeMediaScannerPackage())
          add(NativeSharedStoragePackage())
          add(NativeAppWidgetPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // 崩溃堆栈落盘（诊断用），须在 RN 初始化前装好
    CrashCatcher.install(this)
    loadReactNative(this)
    ApplicationLifecycleDispatcher.onApplicationCreate(this)
    // 进程新起时 JS 尚未接上引擎：小部件先画成快照态（按钮打开 App），接上后自会重画
    PlaybackWidgets.refresh(this)
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    ApplicationLifecycleDispatcher.onConfigurationChanged(this, newConfig)
    // 深浅色 / 语言 / 字号变化：低版本的颜色与文案是渲染时解析的，S+ 的尺寸取舍也依赖字号
    PlaybackWidgets.refresh(this)
  }
}
