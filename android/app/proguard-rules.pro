# FreeTune release 打包 keep 规则
#
# 说明：android/app/build.gradle 中 enableReleaseShrinking 目前为 false（1.0.4.0 基线）。
# 开启 R8 前请先按本文件实测一遍：minify + shrinkResources 同时打开，装机验证
# 播放、通知栏五键、悬浮歌词、封面取色、插件加载、下载、音轨标签读写是否正常。

# ---- React Native / Hermes / JSI ----
-keep,allowobfuscation @interface com.facebook.proguard.annotations.DoNotStrip
-keep,allowobfuscation @interface com.facebook.proguard.annotations.KeepGettersAndSetters
-keep @com.facebook.proguard.annotations.DoNotStrip class *
-keepclassmembers class * {
    @com.facebook.proguard.annotations.DoNotStrip *;
    @com.facebook.proguard.annotations.KeepGettersAndSetters *;
}
-keep class com.facebook.react.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.jni.** { *; }
-keepclassmembers class * { native <methods>; }
-dontwarn com.facebook.**

# codegen 生成的 spec 与 TurboModule 注册
-keep class com.freetune.player.specs.** { *; }
-keep class com.freetune.player.**Package { *; }
-keep class com.freetune.player.MainApplication { *; }
-keep class com.freetune.player.MainActivity { *; }
-keep class * extends com.facebook.react.bridge.ReactContextBaseJavaModule { *; }

# ---- 原生能力的第三方库（大量反射，不可裁） ----
-keep class net.jthink.** { *; }        # jaudiotagger：音频标签读写
-keep class org.jaudiotagger.** { *; }
-keep class org.jsoup.** { *; }         # 插件脚本解析
-keep class org.mozilla.javascript.** { *; }
-dontwarn org.jaudiotagger.**
-dontwarn org.jsoup.**
-dontwarn org.mozilla.javascript.**

# ---- 我们的原生模块（JNI 名字写死，混淆会断符号） ----
-keep class com.freetune.player.audiotags.** { *; }
-keep class com.freetune.player.imageColor.** { *; }
-keep class com.freetune.player.utils.** { *; }
-keep class com.freetune.player.apkInstaller.** { *; }
-keep class com.freetune.player.crash.** { *; }

# ---- 长生命周期/反射型第三方库 ----
-keep class com.swmansion.** { *; }        # reanimated / gesture-handler / screens
-keep class com.th3rdwave.** { *; }       # mmkv
-keep class com.facebook.react.turbomodule.** { *; }
-keep class expo.** { *; }               # expo modules（原生自注册 + 反射）
-keep class versionedpool.** { *; }
-dontwarn expo.**
-dontwarn com.facebook.react.**
-dontwarn okhttp3.**
-dontwarn okio.**

# React Native 反射入口：@ReactMethod 不可被裁
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod <methods>;
}
# TurboModule 注册表按类名反射查找
-keepnames class * implements com.facebook.react.bridge.TurboModule

# ---- Kotlin ----
-keep class kotlin.Metadata { *; }
-dontwarn kotlin.**

# 保留行号便于线上崩溃定位，不保留源文件名
-keepattributes SourceFile,LineNumberTable
