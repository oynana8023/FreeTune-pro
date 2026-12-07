package com.freetune.player.lyricUtil

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.DisplayMetrics
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.TextView
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext

/**
 * 桌面歌词玻璃卡片（FreeTune 二创 · 暖阳风格）
 *
 * 视觉全部使用 FreeTune 暖阳设计系统 + 自绘矢量线稿图标（见 IconView）：
 * - 顶部：仅展开态显示的关闭 ×
 * - 中部：歌词。单排=当前一句（过长可自动折行，仍算一行）；
 *   双排=当前句 + 第二行（该歌有译文时第二行是译文，否则是下一句歌词）
 * - 控制栏：锁定 / 上一首 / 播放暂停 / 下一首 / 设置
 * - 设置区（点设置按钮在卡片内展开）：预设配色圆点 / 自定义色 /
 *   透明度 / 宽度 / 字号 A- A+ / 单排双排切换
 * - 展开后 5 秒无操作自动收起，只留歌词文字；设置区打开期间不自动收起；
 *   点歌词重新展开（锁定态先浮现「点此解锁」）
 *
 * 所有动作通过 emitDeviceEvent("DesktopLyricControl", {action, ...}) 回调 JS。
 *
 * 稳定性约定：悬浮窗是辅助功能，任何异常都不得导致主 App 崩溃。
 * 所有异步 UI 操作统一走 postSafe，异常在此被吞掉并记日志，绝不逃逸到主线程。
 */
@SuppressLint("InflateParams", "ViewConstructor")
class LyricView(private val reactContext: ReactApplicationContext) {

    companion object {
        private const val TAG = "FreeTuneLyric"
        private const val EVENT = "DesktopLyricControl"
        private const val AUTO_HIDE_MS = 5000L
        private const val TOUCH_SLOP_DP = 6f

        /** 前奏 / 纯音乐 / 无歌词时的占位文案 */
        private const val PLACEHOLDER = "Free Tune·听见好时光"

        /** 歌词窗口默认占屏宽比例（原固定 280dp 太窄，长句会被挤成多排） */
        private const val DEFAULT_WIDTH_PERCENT = 0.90f

        /**
         * 歌词容器固定高度。
         * 关键：以前窗口高度是 WRAP_CONTENT，用户调字号时文字行高变化 →
         * 卡片跟着变高变矮，观感像「容器在抖」。改成固定高度的容器后，
         * 改字号只影响字形本身，卡片尺寸完全不动（用户明确要求）。
         * 高度按最大字号（32sp 折成两行）预留，任何字号下都不会被裁切。
         */
        private const val LYRIC_BOX_SINGLE_DP = 88f
        private const val LYRIC_BOX_DUAL_DP = 132f

        private const val MIN_FONT_SIZE = 11f
        private const val MAX_FONT_SIZE = 32f

        // 暖阳预设配色：每套 = [原文色, 译文色]
        // 默认暖阳杏橙 + 奶油白，其余为暖阳系衍生色，均带浅色译文保证任意壁纸清晰。
        private val PRESETS = arrayOf(
            arrayOf("#F0A26E", "#FFF3E6"), // 暖阳（默认）
            arrayOf("#FF9E9E", "#FFE8E8"), // 蜜桃
            arrayOf("#7FD1B9", "#E8FFF7"), // 薄荷
            arrayOf("#6FBEE5", "#E6F6FF"), // 晴空
            arrayOf("#B39DDB", "#F0EAFF"), // 薰衣草
            arrayOf("#DF7B45", "#FBE3C6"), // 暖棕
        )
    }

    private val windowManager: WindowManager =
        reactContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val mainHandler = Handler(Looper.getMainLooper())

    private var layoutParams: WindowManager.LayoutParams? = null
    private var root: FrameLayout? = null

    /**
     * 布局结构（FrameLayout 根 + overlay）：
     *   root
     *    ├─ contentCol（普通流式布局）
     *    │    ├─ lyricBox：歌词区，固定高度 —— 永远位于窗口顶部，收起/展开/锁定位置恒定
     *    │    └─ controlWrap：控制栏 + 设置区，展开态显示，向下延伸
     *    ├─ closeBtn（overlay，右上角，GONE 时零占位）
     *    └─ unlockBar（overlay，居中浮现，不推动歌词）
     *
     * 为什么这样设计：以前关闭×和解锁条是 LinearLayout 里的普通子项，
     * 出现/消失会改变卡片高度、把歌词顶上顶下 —— 用户定位好的歌词
     * 「一锁定就往上跳一格，点歌词又跳回来」。全部改成 overlay 后
     * 歌词位置与任何控件的出现/消失无关。
     */
    private var contentCol: LinearLayout? = null
    private var controlRow: LinearLayout? = null
    private var controlWrap: LinearLayout? = null
    private var settingsPanel: LinearLayout? = null
    private var presetTabBtn: TextView? = null
    private var customTabBtn: TextView? = null
    private var presetRow: LinearLayout? = null
    private var customRow: LinearLayout? = null
    private var closeBtn: View? = null
    private var unlockBar: TextView? = null
    private var lyricBox: LinearLayout? = null
    private var lyricOriginal: TextView? = null
    private var lyricTranslation: TextView? = null
    private var dualLineBtn: TextView? = null
    private var opacityLabel: TextView? = null
    private var widthLabel: TextView? = null
    private var sizeLabel: TextView? = null

    /** 液态玻璃背景（复用同一个实例，透明度变化时只更新参数） */
    private var glassBg: LiquidGlassDrawable? = null

    private var windowWidth = 0
    private var windowHeight = 0

    // ---- 可配置状态（暖阳默认） ----
    private var lyricColor = "#F0A26E"
    private var translationColor = "#FFF3E6"
    private var lyricFontSize = 16f
    private var cardOpacity = 0.78f
    private var presetIndex = 0

    /** 双排：同时显示两行歌词（当前句 + 第二行）；单排只显示当前句 */
    private var dualLine = false
    private var hasTranslation = false
    private var originalText = PLACEHOLDER
    private var translationText = ""

    /** 下一句歌词：双排模式且该歌无译文时作为第二行 */
    private var nextText = ""

    /** 歌词窗口占屏宽比例，决定长句折行位置，设置区可调 */
    private var widthPercent = DEFAULT_WIDTH_PERCENT

    private var isPlaying = true
    private var locked = false
    private var settingsOpen = false

    // ---- 交互状态 ----
    private var expanded = true
    private var added = false
    private var dragging = false
    private var downRawX = 0f
    private var downRawY = 0f
    private var startX = 0
    private var startY = 0

    // ---- i18n 文案（由 JS 在 show 时传入，默认中文） ----
    private var textPreset = "预设配色"
    private var textCustom = "自定义色"
    private var textOpacity = "透明度"
    private var textWidth = "宽度"
    private var textDual = "双行"
    private var textSingle = "单行"
    private var textUnlock = "点此解锁"
    private var textOriginalColor = "原文颜色"
    private var textTranslationColor = "译文颜色"
    private var textCustomHint = "选择下方颜色项进行修改"

    private data class Btn(val action: String, val view: View)
    private val buttons = mutableListOf<Btn>()

    /** 所有异步 UI 操作的统一入口：异常在此被吞掉，绝不逃逸到主线程。 */
    private fun postSafe(action: () -> Unit) {
        mainHandler.post {
            try {
                action()
            } catch (t: Throwable) {
                Log.e(TAG, "async operation failed", t)
            }
        }
    }

    /**
     * 自动收起。
     * 关键：设置区打开期间必须完全不收起 —— 用户正在里面调颜色/宽度/字号，
     * 手一停 5 秒就消失会让设置根本没法完成（这是上一版的实际体验问题）。
     */
    private val autoHideRunnable = Runnable {
        if (added && expanded && !dragging && !locked && !settingsOpen) {
            expanded = false
            applyExpandedState()
        }
    }

    private fun dp(value: Float): Int = TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP, value, reactContext.resources.displayMetrics,
    ).toInt()

    private fun sp(value: Float): Float = value

    private fun rgba2argb(color: String): Int {
        val hex = color.removePrefix("#")
        return try {
            when (hex.length) {
                6 -> Color.parseColor("#FF$hex")
                8 -> {
                    val a = hex.substring(6, 8)
                    val rgb = hex.substring(0, 6)
                    Color.parseColor("#$a$rgb")
                }
                else -> Color.parseColor("#$hex")
            }
        } catch (e: Exception) {
            Color.parseColor("#FFF0A26E")
        }
    }

    private fun applyCardBackground() {
        if (!expanded) {
            // 收起态：完全透明无背景、无边框，只留歌词文字
            root?.background = null
            root?.setPadding(0, 0, 0, 0)
            return
        }
        root?.setPadding(dp(12f), dp(9f), dp(12f), dp(12f))
        // 液态玻璃 3D 背景：多层渐变 + 高光 + 内阴影，替代原来单调的素色底
        val bg = glassBg ?: LiquidGlassDrawable(
            cornerRadius = dp(22f).toFloat(),
            cardOpacity = cardOpacity,
            accentColor = rgba2argb(lyricColor),
        ).also { glassBg = it }
        bg.update(cardOpacity, rgba2argb(lyricColor))
        if (root?.background !== bg) {
            root?.background = bg
        }
    }

    // ---------- 视图构建 ----------

    /**
     * 控制栏圆形矢量图标按钮。
     * 全部用 IconView 自绘，不再使用 emoji（emoji 在国产 ROM 上是彩色卡通图，
     * 与暖阳 UI 的扁平暖棕线稿风格冲突）。
     * 尺寸 42dp（播放键 50dp）+ 间距 6dp：上一版 32dp 太小，手指很难点中。
     */
    private fun makeIcon(icon: IconView.Icon, action: String, sizeDp: Float = 42f): IconView {
        return IconView(reactContext).apply {
            this.icon = icon
            val size = dp(sizeDp)
            layoutParams = LinearLayout.LayoutParams(size, size).apply {
                marginStart = dp(6f)
                marginEnd = dp(6f)
            }
        }.also { buttons.add(Btn(action, it)) }
    }

    private fun makeTextBtn(label: String): TextView = TextView(reactContext).apply {
        text = label
        textSize = sp(12f)
        gravity = Gravity.CENTER
        setTextColor(Color.parseColor("#FF6B3F1F"))
        setPadding(dp(10f), dp(5f), dp(10f), dp(5f))
        background = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(10f).toFloat()
            setColor(Color.parseColor("#26DF7B45"))
        }
        layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply { marginStart = dp(6f); marginEnd = dp(6f) }
    }

    private fun buildView(initText: String?) {
        originalText = initText?.takeIf { it.isNotBlank() } ?: PLACEHOLDER

        root = FrameLayout(reactContext)

        // ---- 内容列：歌词（固定高） + 控制栏/设置区（展开态向下延伸） ----
        // 注意：contentCol 必须最先 addView（位于最底层），
        // 后面的关闭×和解锁条 overlay 才能浮在歌词上层
        contentCol = LinearLayout(reactContext).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
            )
        }
        root?.addView(contentCol)

        // ---- 关闭按钮：overlay 在右上角，GONE 时不占布局位，歌词位置不受影响 ----
        val closeIcon = IconView(reactContext).apply {
            icon = IconView.Icon.CLOSE
            // 带淡暖圆底：overlay 在歌词上方，需要视觉上与歌词分开
            showBackground = true
            layoutParams = FrameLayout.LayoutParams(
                dp(34f), dp(34f), Gravity.TOP or Gravity.END,
            ).apply {
                topMargin = dp(2f)
                marginEnd = dp(2f)
            }
        }.also { buttons.add(Btn("close", it)) }
        closeBtn = closeIcon
        root?.addView(closeIcon)

        // ---- 解锁条：overlay 居中浮现，出现/消失不推动歌词 ----
        unlockBar = TextView(reactContext).apply {
            text = textUnlock
            textSize = sp(13f)
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            setPadding(dp(18f), dp(9f), dp(18f), dp(9f))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(16f).toFloat()
                setColor(Color.parseColor("#CC6B3F1F"))
            }
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER,
            )
            visibility = View.GONE
        }
        buttons.add(Btn("unlock", unlockBar!!))
        root?.addView(unlockBar)

        // ---- 歌词容器：高度固定，改字号时窗口尺寸不变；始终位于窗口顶部 ----
        lyricBox = LinearLayout(reactContext).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(if (dualLine) LYRIC_BOX_DUAL_DP else LYRIC_BOX_SINGLE_DP),
            )
        }
        contentCol?.addView(lyricBox)

        // ---- 歌词：第 1 行当前句；第 2 行在「双排」时显示（译文或下一句）----
        lyricOriginal = TextView(reactContext).apply {
            text = originalText
            setTextColor(rgba2argb(lyricColor))
            // 字号严格等于用户在设置里选的歌词字号（旧版 +3sp 加粗显得过大）
            setTextSize(TypedValue.COMPLEX_UNIT_SP, lyricFontSize)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            gravity = Gravity.CENTER
            // 一句歌词太长时允许折成两行（仍算一行歌词）；再长才省略
            maxLines = 2
            ellipsize = android.text.TextUtils.TruncateAt.END
            breakStrategy = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M)
                android.text.Layout.BREAK_STRATEGY_HIGH_QUALITY else 0
            setShadowLayer(dp(3f).toFloat(), 0f, 0f, Color.argb(170, 0, 0, 0))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
        }
        lyricBox?.addView(lyricOriginal)

        lyricTranslation = TextView(reactContext).apply {
            text = translationText
            setTextColor(rgba2argb(translationColor))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, lyricFontSize - 2f)
            typeface = Typeface.create("sans-serif", Typeface.NORMAL)
            gravity = Gravity.CENTER
            // 第二行固定一行，超出省略：容器高度固定，不能让译文把卡片撑高
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
            breakStrategy = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M)
                android.text.Layout.BREAK_STRATEGY_HIGH_QUALITY else 0
            setShadowLayer(dp(3f).toFloat(), 0f, 0f, Color.argb(170, 0, 0, 0))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(4f) }
        }
        lyricBox?.addView(lyricTranslation)

        // ---- 控制栏：全部矢量线稿图标，尺寸放大到 42dp（播放 50dp）便于点击 ----
        // 关键：宽度必须是 MATCH_PARENT —— contentCol 是垂直 LinearLayout 且默认
        // 左对齐，WRAP_CONTENT 宽度会让整行按钮靠左，gravity CENTER 只在行内
        // 居中、救不了整行的位置（用户反馈「没有居中」的根因）。
        controlRow = LinearLayout(reactContext).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(6f) }
        }
        controlRow?.addView(makeIcon(IconView.Icon.UNLOCK, "lock", 42f))
        controlRow?.addView(makeIcon(IconView.Icon.PREV, "prev", 42f))
        controlRow?.addView(makeIcon(IconView.Icon.PAUSE, "playPause", 50f))
        controlRow?.addView(makeIcon(IconView.Icon.NEXT, "next", 42f))
        controlRow?.addView(makeIcon(IconView.Icon.SETTINGS, "settings", 42f))

        // ---- 控制区包装：展开态整体显示/隐藏，位于歌词下方向下延伸 ----
        controlWrap = LinearLayout(reactContext).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
        }
        controlWrap?.addView(controlRow)

        // ---- 设置区（卡片内嵌） ----
        // 统一水平内边距：滑杆行（透明度/宽度）的 label 原来直接顶到卡片左边缘，
        // 而 Tab 行、配色圆点行是居中的，视觉上「乱」；统一 padding 后
        // 所有行与卡片左右边缘保持一致的安全距离。
        settingsPanel = LinearLayout(reactContext).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            setPadding(dp(16f), 0, dp(16f), 0)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(8f) }
        }
        buildSettingsPanel()
        controlWrap?.addView(settingsPanel)

        contentCol?.addView(controlWrap)

        applyCardBackground()
        applyFontMetrics()
        updateLockIcon()
        updatePlayIcon()
        updateDualLine()
        updateOpacityLabel()
        updateWidthLabel()
        updateSizeLabel()
        applyExpandedState()

        root?.setOnTouchListener { _, event -> handleTouch(event) }
    }

    private fun buildSettingsPanel() {
        val panel = settingsPanel ?: return

        // Tab 行：预设配色 / 自定义色
        val tabRow = LinearLayout(reactContext).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
        }
        presetTabBtn = makeTextBtn(textPreset)
        customTabBtn = makeTextBtn(textCustom)
        tabRow.addView(presetTabBtn)
        tabRow.addView(customTabBtn)
        panel.addView(tabRow)

        // 预设配色圆点行
        presetRow = LinearLayout(reactContext).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(8f) }
        }
        for (i in PRESETS.indices) {
            val dot = TextView(reactContext).apply {
                text = ""
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(rgba2argb(PRESETS[i][0]))
                    setStroke(dp(2f), Color.WHITE)
                }
                layoutParams = LinearLayout.LayoutParams(dp(30f), dp(30f)).apply {
                    marginStart = dp(5f); marginEnd = dp(5f)
                }
                setOnClickListener { runCatching { applyPreset(i) } }
            }
            presetRow?.addView(dot)
        }
        panel.addView(presetRow)

        // 自定义色行：原文颜色 / 译文颜色（点击通知 JS 打开取色器）
        customRow = LinearLayout(reactContext).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(8f) }
        }
        val originalColorBtn = makeTextBtn(textOriginalColor).apply {
            setOnClickListener { runCatching { emit("customColor", "original") } }
        }
        val translationColorBtn = makeTextBtn(textTranslationColor).apply {
            setOnClickListener { runCatching { emit("customColor", "translation") } }
        }
        customRow?.addView(originalColorBtn)
        customRow?.addView(translationColorBtn)
        panel.addView(customRow)

        // Tab 点击切换
        presetTabBtn?.setOnClickListener { runCatching { switchTab(true) } }
        customTabBtn?.setOnClickListener { runCatching { switchTab(false) } }
        updateTabUi()

        // 透明度行
        val opacityRow = LinearLayout(reactContext).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(10f) }
        }
        opacityLabel = TextView(reactContext).apply {
            text = "$textOpacity ${Math.round(cardOpacity * 100)}%"
            textSize = sp(12f)
            setTextColor(Color.parseColor("#FF6B3F1F"))
            layoutParams = LinearLayout.LayoutParams(dp(120f), LinearLayout.LayoutParams.WRAP_CONTENT)
        }
        val opacitySeek = SeekBar(reactContext).apply {
            max = 85
            progress = ((cardOpacity - 0.15f) * 100).toInt().coerceIn(0, 85)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(sb: SeekBar?, p: Int, fromUser: Boolean) {
                    if (!fromUser) return
                    cardOpacity = (0.15f + p / 100f).coerceIn(0.15f, 1f)
                    updateOpacityLabel()
                    applyCardBackground()
                    emit("opacityChanged", cardOpacity.toDouble())
                }
                override fun onStartTrackingTouch(sb: SeekBar?) {}
                override fun onStopTrackingTouch(sb: SeekBar?) {}
            })
        }
        opacityRow.addView(opacityLabel)
        opacityRow.addView(opacitySeek)
        panel.addView(opacityRow)

        // 宽度行：长歌词被挤成多排的根因是窗口太窄，这里直接放开调节
        val widthRow = LinearLayout(reactContext).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(4f) }
        }
        widthLabel = TextView(reactContext).apply {
            text = "$textWidth ${Math.round(widthPercent * 100)}%"
            textSize = sp(12f)
            setTextColor(Color.parseColor("#FF6B3F1F"))
            layoutParams = LinearLayout.LayoutParams(dp(120f), LinearLayout.LayoutParams.WRAP_CONTENT)
        }
        val widthSeek = SeekBar(reactContext).apply {
            max = 55
            progress = Math.round((widthPercent - 0.45f) * 100).coerceIn(0, 55)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(sb: SeekBar?, p: Int, fromUser: Boolean) {
                    if (!fromUser) return
                    applyWidthPercent(0.45f + p / 100f)
                    emit("widthChanged", widthPercent.toDouble())
                }
                override fun onStartTrackingTouch(sb: SeekBar?) {
                    resetAutoHide()
                }
                override fun onStopTrackingTouch(sb: SeekBar?) {
                    resetAutoHide()
                }
            })
        }
        widthRow.addView(widthLabel)
        widthRow.addView(widthSeek)
        panel.addView(widthRow)

        // 字号 + 双行 行
        val fontRow = LinearLayout(reactContext).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(6f) }
        }
        val minusBtn = makeTextBtn("A-").apply {
            setOnClickListener { runCatching { changeFontSize(-1f) } }
        }
        sizeLabel = makeTextBtn("${lyricFontSize.toInt()}").apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { marginStart = dp(6f); marginEnd = dp(6f) }
        }
        val plusBtn = makeTextBtn("A+").apply {
            setOnClickListener { runCatching { changeFontSize(1f) } }
        }
        dualLineBtn = makeTextBtn(textDual).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { marginStart = dp(12f) }
            setOnClickListener { runCatching { toggleDualLine() } }
        }
        fontRow.addView(minusBtn)
        fontRow.addView(sizeLabel)
        fontRow.addView(plusBtn)
        fontRow.addView(dualLineBtn)
        panel.addView(fontRow)
    }

    // ---------- 设置区交互 ----------

    private var presetTabActive = true

    private fun switchTab(preset: Boolean) {
        presetTabActive = preset
        presetRow?.visibility = if (preset) View.VISIBLE else View.GONE
        customRow?.visibility = if (preset) View.GONE else View.VISIBLE
        updateTabUi()
    }

    private fun updateTabUi() {
        val activeColor = Color.parseColor("#FFFFFFFF")
        val inactiveColor = Color.parseColor("#FF6B3F1F")
        presetTabBtn?.setTextColor(if (presetTabActive) activeColor else inactiveColor)
        customTabBtn?.setTextColor(if (!presetTabActive) activeColor else inactiveColor)
    }

    private fun applyPreset(index: Int) {
        if (index !in PRESETS.indices) return
        presetIndex = index
        lyricColor = PRESETS[index][0]
        translationColor = PRESETS[index][1]
        lyricOriginal?.setTextColor(rgba2argb(lyricColor))
        lyricTranslation?.setTextColor(rgba2argb(translationColor))
        val args = Arguments.createMap().apply {
            putString("action", "presetChanged")
            putInt("presetIndex", index)
            putString("color", lyricColor)
            putString("translationColor", translationColor)
        }
        runCatching { reactContext.emitDeviceEvent(EVENT, args) }
    }

    private fun changeFontSize(delta: Float) {
        lyricFontSize = (lyricFontSize + delta).coerceIn(MIN_FONT_SIZE, MAX_FONT_SIZE)
        applyFontMetrics()
        updateSizeLabel()
        emit("fontSizeChanged", lyricFontSize.toDouble())
    }

    private fun toggleDualLine() {
        dualLine = !dualLine
        updateDualLine()
        emit("dualLineChanged", dualLine)
    }

    /**
     * 单排 / 双排渲染。
     * - 单排：只显示当前句（一句太长会自动折成两行，仍属于「一行歌词」）
     * - 双排：第二行优先取译文（该歌确实有译文时），否则取下一句歌词
     */
    private fun updateDualLine() {
        val second = when {
            !dualLine -> ""
            hasTranslation && translationText.isNotBlank() -> translationText
            else -> nextText
        }
        lyricTranslation?.text = second
        lyricTranslation?.visibility = if (second.isNotBlank()) View.VISIBLE else View.GONE
        dualLineBtn?.text = if (dualLine) textDual else textSingle
        // 歌词容器高度只随「单排/双排」切换，不随字号变化
        val target = dp(if (dualLine) LYRIC_BOX_DUAL_DP else LYRIC_BOX_SINGLE_DP)
        lyricBox?.let { box ->
            val lp = box.layoutParams
            if (lp != null && lp.height != target) {
                lp.height = target
                box.layoutParams = lp
            }
        }
    }

    /** 应用窗口宽度比例：窗口越宽，长句越不容易被挤成多排 */
    private fun applyWidthPercent(pct: Float) {
        widthPercent = pct.coerceIn(0.45f, 1f)
        updateWidthLabel()
        val lp = layoutParams ?: return
        lp.width = (widthPercent * windowWidth).toInt().coerceAtLeast(dp(160f))
        lp.x = lp.x.coerceIn(0, (windowWidth - lp.width).coerceAtLeast(0))
        runCatching { windowManager.updateViewLayout(root, lp) }
    }

    private fun updateWidthLabel() {
        widthLabel?.text = "$textWidth ${Math.round(widthPercent * 100)}%"
    }

    private fun updateOpacityLabel() {
        opacityLabel?.text = "$textOpacity ${Math.round(cardOpacity * 100)}%"
    }

    private fun updateSizeLabel() {
        sizeLabel?.text = "${lyricFontSize.toInt()}"
    }

    // ---------- 触摸与展开 ----------

    private fun handleTouch(event: MotionEvent): Boolean {
        val lp = layoutParams ?: return false
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downRawX = event.rawX
                downRawY = event.rawY
                startX = lp.x
                startY = lp.y
                dragging = false
                resetAutoHide()
                return true
            }
            MotionEvent.ACTION_MOVE -> {
                if (locked) return true
                val dx = event.rawX - downRawX
                val dy = event.rawY - downRawY
                if (!dragging && (kotlin.math.abs(dx) > dp(TOUCH_SLOP_DP) || kotlin.math.abs(dy) > dp(TOUCH_SLOP_DP))) {
                    dragging = true
                }
                if (dragging) {
                    lp.x = (startX + dx).toInt()
                    lp.y = (startY + dy).toInt()
                    runCatching { windowManager.updateViewLayout(root, lp) }
                    resetAutoHide()
                }
                return true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                if (dragging) {
                    dragging = false
                    // 拖动结束：把位置写回 JS 配置，App 内隐藏再回桌面重建卡片时位置不丢
                    savePosition()
                    return true
                }
                val action = hitTest(event.rawX, event.rawY)
                if (action != null) {
                    performAction(action)
                } else {
                    // 传入坐标：锁定态需要判断是否点在「歌词文字」上，
                    // 而不是点在 90% 屏宽的整块隐形框上（否则旁边空白也会弹解锁）
                    onLyricAreaTap(event.rawX, event.rawY)
                }
                resetAutoHide()
                return true
            }
        }
        return false
    }

    /** 拖动结束后的位置持久化：以比例回传 JS 写入配置 */
    private fun savePosition() {
        val lp = layoutParams ?: return
        val rangeX = (windowWidth - lp.width).coerceAtLeast(1)
        val rangeY = windowHeight.coerceAtLeast(1)
        val args = Arguments.createMap().apply {
            putString("action", "positionChanged")
            putDouble("leftPercent", (lp.x.toDouble() / rangeX).coerceIn(0.0, 1.0))
            putDouble("topPercent", (lp.y.toDouble() / rangeY).coerceIn(0.0, 1.0))
        }
        runCatching { reactContext.emitDeviceEvent(EVENT, args) }
    }

    /**
     * 命中测试。
     * 悬浮窗不是标准窗口，触摸由这里统一分发；按钮本身尺寸已经放大到 42dp，
     * 这里再额外给 4dp 容差，手指略偏也能点中（相邻按钮间隙 12dp，不会误触）。
     */
    private fun hitTest(x: Float, y: Float): String? {
        val slop = dp(4f)
        var near: String? = null
        for (btn in buttons) {
            if (!btn.view.isShown) continue
            val loc = IntArray(2)
            btn.view.getLocationOnScreen(loc)
            val l = loc[0].toFloat()
            val t = loc[1].toFloat()
            val r = l + btn.view.width
            val b = t + btn.view.height
            if (x >= l && x <= r && y >= t && y <= b) {
                return btn.action
            }
            if (near == null && x >= l - slop && x <= r + slop && y >= t - slop && y <= b + slop) {
                near = btn.action
            }
        }
        return near
    }

    /**
     * 点击歌词区域：
     * - 锁定态：点一下歌词就浮现「🔓 点此解锁」按钮（5 秒后自动消失），
     *   不展开控制栏、不弹 Toast，看小说等场景误触也不会被弹窗打扰。
     * - 未锁定：点击收起态歌词展开控制栏。
     */
    private fun onLyricAreaTap(x: Float, y: Float) {
        if (locked) {
            // 锁定态：作用域只在「歌词的字」上。
            // 悬浮窗宽达 90% 屏宽、歌词 TextView 又是 MATCH_PARENT，
            // 早期这里点窗口任意位置都会 showUnlockBar，等于文字旁一大片
            // 隐形区域被歌词框占用（用户点小说/桌面都会被误弹「点此解锁」）。
            // 现在用 StaticLayout 逐行取文字真实绘制边界，点在字上才响应。
            if (isTapOnLyricText(x, y)) {
                showUnlockBar()
            }
            return
        }
        if (!expanded) {
            expanded = true
            applyExpandedState()
        }
        resetAutoHide()
    }

    /**
     * 点击坐标是否落在「歌词文字」上（原文行 + 双排时的译文/下一句行）。
     * 只用于锁定态判断解锁提示的命中，避免整块隐形窗口被占用。
     */
    private fun isTapOnLyricText(x: Float, y: Float): Boolean {
        if (isPointOnTextViewText(lyricOriginal, x, y)) return true
        val second = lyricTranslation
        if (second != null && second.visibility == View.VISIBLE &&
            isPointOnTextViewText(second, x, y)
        ) {
            return true
        }
        return false
    }

    /**
     * 判断点是否落在TextView「文字实际绘制的行矩形」内。
     *
     * TextView 是 MATCH_PARENT 宽 + gravity CENTER，文字只在中间一小段；
     * 直接用 view 的 bounds 会把两侧留白也算进去（正是要避免的）。
     * 这里借 TextView 排版后的 StaticLayout，用 getLineLeft/getLineRight 取
     * 每行文字相对内容区左右的真实位置（已含居中偏移），加上 view 在屏幕上的
     * 位置与 padding 换算成屏幕坐标，再与点击坐标比对，并给一点手指容差。
     *
     * layout 尚未生成（首帧未绘制）时保守返回 false：宁可点一下没反应，
     * 也不要在文字旁边误弹解锁提示。
     */
    private fun isPointOnTextViewText(tv: TextView?, x: Float, y: Float): Boolean {
        if (tv == null || tv.visibility != View.VISIBLE) return false
        val layout = tv.layout ?: return false
        val lineCount = layout.lineCount
        if (lineCount <= 0) return false

        val loc = IntArray(2)
        tv.getLocationOnScreen(loc)
        // StaticLayout 的坐标相对内容区（去掉 padding），gravity 居中已体现在
        // getLineLeft/getLineRight 中，无需再按对齐方式手工偏移。
        val contentLeft = loc[0].toFloat() + tv.paddingLeft
        val contentTop = loc[1].toFloat() + tv.paddingTop

        val slop = dp(4f).toFloat()
        for (i in 0 until lineCount) {
            val lineL = contentLeft + layout.getLineLeft(i)
            val lineR = contentLeft + layout.getLineRight(i)
            val lineT = contentTop + layout.getLineTop(i)
            val lineB = contentTop + layout.getLineBottom(i)
            if (x >= lineL - slop && x <= lineR + slop &&
                y >= lineT - slop && y <= lineB + slop
            ) {
                return true
            }
        }
        return false
    }

    /** 短暂显示解锁条，5 秒后自动隐藏 */
    private fun showUnlockBar() {
        mainHandler.removeCallbacks(hideUnlockRunnable)
        unlockBar?.visibility = View.VISIBLE
        mainHandler.postDelayed(hideUnlockRunnable, AUTO_HIDE_MS)
    }

    private val hideUnlockRunnable = Runnable {
        try {
            unlockBar?.visibility = View.GONE
        } catch (t: Throwable) {
            Log.e(TAG, "hide unlock bar failed", t)
        }
    }

    private fun performAction(action: String) {
        when (action) {
            "lock" -> {
                locked = !locked
                updateLockIcon()
                if (locked) {
                    expanded = false
                    applyExpandedState()
                }
                val args = Arguments.createMap().apply {
                    putString("action", "lockChanged")
                    putBoolean("locked", locked)
                }
                runCatching { reactContext.emitDeviceEvent(EVENT, args) }
            }
            "unlock" -> {
                // 解锁并展开控制栏，回传锁定状态写回配置
                locked = false
                updateLockIcon()
                unlockBar?.visibility = View.GONE
                mainHandler.removeCallbacks(hideUnlockRunnable)
                expanded = true
                applyExpandedState()
                val args = Arguments.createMap().apply {
                    putString("action", "lockChanged")
                    putBoolean("locked", false)
                }
                runCatching { reactContext.emitDeviceEvent(EVENT, args) }
            }
            "settings" -> {
                settingsOpen = !settingsOpen
                settingsPanel?.visibility = if (settingsOpen) View.VISIBLE else View.GONE
                resetAutoHide()
                if (settingsOpen) {
                    clampToScreen()
                }
            }
            else -> emit(action)
        }
        resetAutoHide()
    }

    /**
     * 展开设置区后卡片会变高，如果原来贴着屏幕下方，底部设置项会被切掉。
     * 这里在布局完成后把整卡上移到屏幕内，保证每一项都能看见、都能点到。
     */
    private fun clampToScreen() {
        root?.post {
            try {
                val lp = layoutParams ?: return@post
                val h = root?.height ?: return@post
                if (h <= 0) {
                    return@post
                }
                val maxY = (windowHeight - h).coerceAtLeast(0)
                if (lp.y > maxY) {
                    lp.y = maxY
                    runCatching { windowManager.updateViewLayout(root, lp) }
                }
            } catch (t: Throwable) {
                Log.e(TAG, "clamp to screen failed", t)
            }
        }
    }

    private fun emit(action: String) {
        runCatching {
            reactContext.emitDeviceEvent(
                EVENT,
                Arguments.createMap().apply { putString("action", action) },
            )
        }.onFailure { Log.w(TAG, "emit failed", it) }
    }

    private fun emit(action: String, value: Any) {
        runCatching {
            val args = Arguments.createMap().apply { putString("action", action) }
            when (value) {
                is Boolean -> args.putBoolean("value", value)
                is Double -> args.putDouble("value", value)
                is Int -> args.putInt("value", value)
                is String -> args.putString("value", value)
            }
            reactContext.emitDeviceEvent(EVENT, args)
        }.onFailure { Log.w(TAG, "emit failed", it) }
    }

    private fun resetAutoHide() {
        mainHandler.removeCallbacks(autoHideRunnable)
        // 设置区打开时不进入倒计时（否则改到一半就收起）
        if (expanded && !locked && !settingsOpen) {
            mainHandler.postDelayed(autoHideRunnable, AUTO_HIDE_MS)
        }
    }

    private fun applyExpandedState() {
        val chromeVisibility = if (expanded) View.VISIBLE else View.GONE
        // overlay 的关闭×与下方的控制区都随展开态切换；
        // 歌词区在窗口顶部固定位置，收起/展开/锁定时歌词位置恒定不动
        closeBtn?.visibility = chromeVisibility
        controlWrap?.visibility = chromeVisibility
        if (!expanded) {
            settingsOpen = false
            settingsPanel?.visibility = View.GONE
        }
        applyCardBackground()
    }

    private fun updateLockIcon() {
        (buttons.firstOrNull { it.action == "lock" }?.view as? IconView)?.apply {
            icon = if (locked) IconView.Icon.LOCK else IconView.Icon.UNLOCK
            active = locked
        }
    }

    private fun updatePlayIcon() {
        (buttons.firstOrNull { it.action == "playPause" }?.view as? IconView)?.icon =
            if (isPlaying) IconView.Icon.PAUSE else IconView.Icon.PLAY
    }

    /** 统一字号：原文严格等于用户设置的歌词字号，译文小 2sp，行距略放宽避免拥挤 */
    private fun applyFontMetrics() {
        val main = lyricFontSize.coerceIn(MIN_FONT_SIZE, MAX_FONT_SIZE)
        val sub = (main - 2f).coerceAtLeast(9f)
        lyricOriginal?.setTextSize(TypedValue.COMPLEX_UNIT_SP, main)
        lyricTranslation?.setTextSize(TypedValue.COMPLEX_UNIT_SP, sub)
        lyricOriginal?.setLineSpacing(dp(4f).toFloat(), 1f)
        lyricTranslation?.setLineSpacing(dp(3f).toFloat(), 1f)
    }

    // ================= 对外 API（供 LyricUtilModule 调用）=================

    fun showLyricWindow(initText: String?, options: Map<String, Any>) {
        postSafe {
            if (!Settings.canDrawOverlays(reactContext)) {
                Log.w(TAG, "no overlay permission, skip showing lyric card")
                return@postSafe
            }
            (options["lyricColor"] as? String)?.let { lyricColor = it }
            (options["translationColor"] as? String)?.let { translationColor = it }
            (options["fontSize"] as? Number)?.let { lyricFontSize = it.toFloat().coerceIn(MIN_FONT_SIZE, MAX_FONT_SIZE) }
            (options["opacity"] as? Number)?.let { cardOpacity = it.toFloat().coerceIn(0.15f, 1f) }
            (options["presetIndex"] as? Number)?.let { presetIndex = it.toInt().coerceIn(0, PRESETS.lastIndex) }
            (options["dualLine"] as? Boolean)?.let { dualLine = it }
            (options["widthPercent"] as? Number)?.let { widthPercent = it.toFloat().coerceIn(0.45f, 1f) }
            // i18n 文案
            (options["tPreset"] as? String)?.let { textPreset = it }
            (options["tCustom"] as? String)?.let { textCustom = it }
            (options["tOpacity"] as? String)?.let { textOpacity = it }
            (options["tWidth"] as? String)?.let { textWidth = it }
            (options["tDual"] as? String)?.let { textDual = it }
            (options["tSingle"] as? String)?.let { textSingle = it }
            (options["tUnlock"] as? String)?.let { textUnlock = it }
            (options["tOriginalColor"] as? String)?.let { textOriginalColor = it }
            (options["tTranslationColor"] as? String)?.let { textTranslationColor = it }

            if (!added) {
                val metrics = DisplayMetrics()
                try {
                    @Suppress("DEPRECATION")
                    windowManager.defaultDisplay.getMetrics(metrics)
                    windowWidth = metrics.widthPixels
                    windowHeight = metrics.heightPixels
                } catch (e: Exception) {
                    windowWidth = reactContext.resources.displayMetrics.widthPixels
                    windowHeight = reactContext.resources.displayMetrics.heightPixels
                }
                if (windowWidth <= 0 || windowHeight <= 0) {
                    Log.w(TAG, "invalid display size, skip")
                    return@postSafe
                }

                layoutParams = WindowManager.LayoutParams().apply {
                    type = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O)
                        WindowManager.LayoutParams.TYPE_SYSTEM_ALERT
                    else
                        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    width = (widthPercent * windowWidth).toInt().coerceAtLeast(dp(160f))
                    height = WindowManager.LayoutParams.WRAP_CONTENT
                    gravity = Gravity.TOP or Gravity.START
                    flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                    format = PixelFormat.TRANSLUCENT
                }

                // 默认位置：底部往上三分之一
                val topPct = (options["topPercent"] as? Number)?.toDouble() ?: 0.66
                val leftPct = (options["leftPercent"] as? Number)?.toDouble() ?: 0.5
                val lp = layoutParams ?: return@postSafe
                lp.x = (leftPct * (windowWidth - lp.width)).toInt().coerceAtLeast(0)
                lp.y = (topPct * windowHeight).toInt()
                    .coerceIn(0, (windowHeight - dp(120f)).coerceAtLeast(0))

                buildView(initText)
                val view = root
                if (view == null) {
                    Log.w(TAG, "buildView returned null, skip")
                    return@postSafe
                }
                try {
                    windowManager.addView(view, lp)
                } catch (e: Exception) {
                    Log.w(TAG, "addView failed, skip lyric card", e)
                    runCatching { windowManager.removeView(view) }
                    resetViews()
                    return@postSafe
                }
                added = true
                expanded = true
                applyExpandedState()
                resetAutoHide()
            } else {
                initText?.let { setLyricText(it, translationText, hasTranslation, nextText) }
            }
        }
    }

    private fun resetViews() {
        root = null
        contentCol = null
        controlWrap = null
        closeBtn = null
        unlockBar = null
        controlRow = null
        settingsPanel = null
        presetTabBtn = null
        customTabBtn = null
        presetRow = null
        customRow = null
        lyricBox = null
        lyricOriginal = null
        lyricTranslation = null
        dualLineBtn = null
        opacityLabel = null
        widthLabel = null
        sizeLabel = null
        glassBg = null
        buttons.clear()
        layoutParams = null
        settingsOpen = false
        added = false
    }

    fun hideLyricWindow() {
        postSafe {
            mainHandler.removeCallbacks(autoHideRunnable)
            mainHandler.removeCallbacks(hideUnlockRunnable)
            if (added) {
                runCatching { windowManager.removeView(root) }
            }
            resetViews()
        }
    }

    /**
     * 设置桌面歌词：原文 / 译文 / 该歌曲是否有译文 / 下一句。
     * 下一句只在「双排」且该歌没有译文时填充第二行。
     */
    fun setLyricText(original: String, translation: String, hasTrans: Boolean, next: String = "") {
        postSafe {
            originalText = original
            translationText = translation
            hasTranslation = hasTrans
            nextText = next
            lyricOriginal?.text = original.ifBlank { PLACEHOLDER }
            updateDualLine()
        }
    }

    /** 兼容旧调用 */
    fun setText(text: String) {
        setLyricText(text, translationText, hasTranslation, nextText)
    }

    fun setAlign(gravity: Int) {
        postSafe {
            lyricOriginal?.gravity = gravity or Gravity.CENTER_VERTICAL
            lyricTranslation?.gravity = gravity or Gravity.CENTER_VERTICAL
        }
    }

    fun setTopPercent(pct: Double) {
        postSafe {
            val lp = layoutParams ?: return@postSafe
            lp.y = (pct.coerceIn(0.0, 1.0) * windowHeight).toInt()
            runCatching { windowManager.updateViewLayout(root, lp) }
        }
    }

    fun setLeftPercent(pct: Double) {
        postSafe {
            val lp = layoutParams ?: return@postSafe
            lp.x = (pct.coerceIn(0.0, 1.0) * (windowWidth - lp.width)).toInt()
            runCatching { windowManager.updateViewLayout(root, lp) }
        }
    }

    fun setWidth(pct: Double) {
        postSafe {
            applyWidthPercent(pct.toFloat())
        }
    }

    fun setColors(textColor: String?, backgroundColor: String?) {
        postSafe {
            textColor?.let {
                lyricColor = it
                lyricOriginal?.setTextColor(rgba2argb(it))
            }
            applyCardBackground()
        }
    }

    fun setFontSize(fontSize: Float) {
        postSafe {
            if (!fontSize.isNaN() && !fontSize.isInfinite() && fontSize > 0f) {
                lyricFontSize = fontSize.coerceIn(MIN_FONT_SIZE, MAX_FONT_SIZE)
                applyFontMetrics()
                updateSizeLabel()
            }
        }
    }

    /** 桌面歌词样式（对象式，字段可选） */
    fun setDesktopStyle(color: String?, translationColor: String?, fontSize: Float?, opacity: Float?) {
        postSafe {
            color?.let {
                lyricColor = it
                lyricOriginal?.setTextColor(rgba2argb(it))
            }
            translationColor?.let {
                this.translationColor = it
                lyricTranslation?.setTextColor(rgba2argb(it))
            }
            fontSize?.let {
                if (!it.isNaN() && !it.isInfinite() && it > 0f) {
                    lyricFontSize = it.coerceIn(MIN_FONT_SIZE, MAX_FONT_SIZE)
                    applyFontMetrics()
                    updateSizeLabel()
                }
            }
            opacity?.let { if (!it.isNaN() && !it.isInfinite()) cardOpacity = it.coerceIn(0.15f, 1f) }
            applyCardBackground()
            updateOpacityLabel()
        }
    }

    /** 双行显示开关（来自 JS 的翻译开关） */
    fun setDualLine(enabled: Boolean) {
        postSafe {
            dualLine = enabled
            updateDualLine()
        }
    }

    fun setPlaying(playing: Boolean) {
        postSafe {
            isPlaying = playing
            updatePlayIcon()
        }
    }

    fun setFavorite(favorite: Boolean) {
        // 参考图控制栏不含收藏，保留接口兼容（no-op）
    }

    fun setLocked(lock: Boolean) {
        postSafe {
            locked = lock
            updateLockIcon()
            if (lock) {
                mainHandler.removeCallbacks(hideUnlockRunnable)
                unlockBar?.visibility = View.GONE
                expanded = false
                applyExpandedState()
            }
        }
    }

    /** 主动展开卡片（锁定时不展开） */
    fun expand() {
        postSafe {
            if (locked) return@postSafe
            expanded = true
            applyExpandedState()
            resetAutoHide()
        }
    }
}
