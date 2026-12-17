// 国际化语言数据接口定义
export interface ILanguageData {
    'checkUpdate.openPage': string;
    'checkUpdate.noRelease': string;
    'checkUpdate.found': string;
    'checkUpdate.failed': string;
    'plugin.installSkippedSame': string;
    'plugin.installAlready': string;
    'diag.title': string;
    'diag.total': string;
    'diag.copy': string;
    'diag.copied': string;
    'diag.pluginFail': string;
    'diag.health': string;
    'diag.recent': string;
    'diag.chain': string;
    'perf.title': string;
    'perf.boot': string;
    'perf.audio': string;
    'diag.chainEmpty': string;
    'diag.export': string;
    'diag.exported': string;
    'diag.lastRun': string;
    'diag.probe': string;
    'diag.probeRun': string;
    'diag.probeRunning': string;
    'diag.probeNone': string;
    'pluginCheck.pass': string;
    'pluginCheck.fail': string;
    'pluginCheck.rollbackOk': string;
    'pluginCheck.rollbackNone': string;
    'comments.vendorUnsupported': string;
    'plugin.zip.bad': string;
    'plugin.zip.empty': string;
    'plugin.zip.tooLarge': string;
    'plugin.zip.readFail': string;
    'plugin.capability': string;
    'plugin.capability.missing': string;
    'plugin.capability.search': string;
    'plugin.capability.rank': string;
    'plugin.capability.play': string;
    'plugin.capability.lyric': string;
    'plugin.capability.comment': string;
    'plugin.capability.mv': string;
    'plugin.capability.album': string;
    'plugin.capability.sheet': string;

    'plugin.scan.title': string;
    'plugin.scan.body': string;
    'plugin.scan.cancelled': string;

    'crash.title': string;
    'crash.count': string;
    'crash.none': string;
    'crash.reportOff': string;
    'crash.export': string;
    'crash.exported': string;
    'perf.sheet': string;
    'perf.stage': string;
    'login.notice.title': string;
    'login.notice.body': string;
    'login.notice.go': string;
    'login.notice.snooze': string;
    'diag.chainSwitch': string;
    'newAlbum.sourceEmpty': string;
    'newAlbum.sourceError': string;
    'pluginSetting.pluginItem.options.networkAndLogin': string;
    'pluginSetting.pluginItem.login.qr': string;
    'pluginSetting.pluginItem.login.cookie': string;
    'pluginSetting.pluginItem.login.none': string;
    'pluginSetting.pluginItem.loginLabel': string;
    'pluginSetting.pluginItem.loginItems': string;
    'pluginSetting.pluginItem.noLoginItems': string;
    'pluginSetting.pluginItem.noVendorDecl': string;
    'pluginSetting.pluginItem.networkNote': string;
    'about.feedback': string;
    'about.changelog': string;
    'plugin.disclaimer': string;

    // 通用词汇
    'common.setting': string; // 设置
    'common.software': string; // 软件
    'common.language': string; // 语言
    'common.theme': string; // 主题
    'common.other': string; // 其他
    'common.cancel': string; // 取消
    'common.about': string; // 关于
    'common.batchEdit': string; // 批量编辑
    'common.selectAll': string; // 全选
    'common.unselectAll': string; // 全不选
    'common.save': string; // 保存
    'common.download': string; // 下载
    'common.play': string; // 播放
    'common.delete': string; // 删除
    'common.retry': string; // 重试
    'common.unknownName': string; // 未知名称
    'common.default': string; // 默认
    'common.search': string; // 搜索
    'common.clear': string; // 清除
    'common.singleMusic': string; // 单曲
    'common.album': string; // 专辑
    'common.artist': string; // 艺术家
    'common.sheet': string; // 歌单
    'common.done': string; // 完成
    'common.edit': string; // 编辑
    'common.local': string; // 本地
    'common.sure': string; // 确定
    'common.confirm': string; // 确认
    'common.view': string; // 查看
    'common.open': string; // 打开
    'common.username': string; // 用户名
    'common.password': string; // 密码
    'common.cover': string; // 封面
    'common.name': string; // 名称
    'common.comment': string; // 评论
    'common.emptyList': string; // 空列表
    'common.loading': string; // 加载中
    'common.error': string;
    'common.errorHint': string; // 出错
    'common.clickToRetry': string; // 点击重试
    'common.failToLoad': string; // 加载失败
    'common.listReachEnd': string; // 列表到底

    // 侧边栏相关
    'sidebar.basicSettings': string; // 基本设置
    'sidebar.pluginManagement': string; // 插件管理
    'sidebar.themeSettings': string; // 主题设置
    'sidebar.scheduleClose': string; // 定时关闭
    'sidebar.backupAndResume': string; // 备份与恢复
    'sidebar.permissionManagement': string; // 权限管理
    'sidebar.checkUpdate': string; // 检查更新
    'sidebar.currentVersion': string; // 当前版本
    'sidebar.backToDesktop': string; // 返回桌面
    'sidebar.exitApp': string; // 退出应用
    'sidebar.languageSettings': string; // 语言设置

    'sidebar.discover': string; // 发现
    'sidebar.discoverMusic': string; // 发现音乐
    'sidebar.rank': string; // 排行榜
    'sidebar.myMusic': string; // 我的音乐
    'sidebar.downloading': string; // 下载管理
    'sidebar.history': string; // 最近播放
    'sidebar.timeline': string; // 听歌时光机
    'sidebar.tagline': string; // 听见好时光
    'sidebar.emptyPlaying': string; // 暂无播放
    'sidebar.expand': string; // 展开侧栏
    'sidebar.collapse': string; // 折叠侧栏
    'sidebar.openPlayer': string; // 进入歌曲播放页
    'sidebar.expandControls': string; // 展开播放控制
    'sidebar.previous': string; // 上一首
    'sidebar.next': string; // 下一首
    'sidebar.play': string; // 播放
    'sidebar.pause': string; // 暂停

    // 检查更新相关
    'checkUpdate.error.latestVersion': string; // 当前已是最新版本

    // 首页相关
    'home.recommendSheet': string; // 推荐歌单
    'home.topList': string; // 榜单
    'home.playHistory': string; // 播放历史
    'home.localMusic': string; // 本地音乐
    'home.openSidebar.a11y': string; // 打开侧边栏
    'home.myPlaylists': string; // 我的歌单
    'home.starredPlaylists': string; // 我喜欢的歌单
    'home.newPlaylist.a11y': string; // 新建歌单
    'home.importPlaylist.a11y': string; // 导入歌单
    'home.myPlaylistsCount.a11y': string; // 我的歌单数量
    'home.starredPlaylistsCount.a11y': string; // 我喜欢的歌单数量
    'home.songCount': string; // 歌曲数量
    'home.clickToSearch': string; // 点击搜索

    // 对话框相关
    'dialog.deleteSheetTitle': string; // 删除歌单
    'dialog.deleteSheetContent': string; // 确定删除该歌单吗？

    'dialog.loading.reinitializeTrackPlayer': string;

    // 提示消息相关
    'toast.deleteSuccess': string; // 删除成功
    'toast.hasStarred': string; // 已收藏歌单
    'toast.hasUnstarred': string; // 已取消收藏歌单
    'toast.importSuccess': string; // 导入成功
    'toast.saveSuccess': string; // 保存成功
    'toast.sortHasBeenUpdated': string; // 排序已更新
    'toast.currentQualityNotAvailableForCurrentMusic': string; // 当前音乐的质量在此设备上不可用
    'toast.commmentNotAvaliableForCurrentMusic': string; // 当前音乐无法进行评论
    'toast.addToNextPlay': string; // 添加到下一曲
    'toast.beginDownload': string; // 开始下载
    'toast.rememberToSave': string; // 请记得保存

    // 本地音乐相关
    'localMusic.scanLocalMusic': string; // 扫描本地音乐
    'localMusic.beginScan': string; // 开始扫描
    'localMusic.downloadList': string; // 下载列表
    'localMusic.emptyCollection': string; // 本地分组空态
    'localMusic.tab.all': string;
    'localMusic.tab.folders': string;
    'localMusic.tab.albums': string;
    'localMusic.tab.artists': string;
    'localMusic.rootFolder': string;
    'localMusic.collectionCount': string;

    // 歌词相关
    'lyric.lyricLinkedFrom': string; // 歌词来自
    'lyric.unlinkLyric': string; // 取消链接歌词
    'lyric.noLyric': string; // 暂无歌词
    'lyric.searchLyric': string; // 搜索歌词

    // 音乐列表编辑器相关
    'musicListEditor.selectMusicCount': string; // 选择的音乐数量
    'musicListEditor.addToNextPlay': string; // 添加到下一曲
    'musicListEditor.addToSheet': string; // 添加到歌单

    // 权限设置相关
    'permissionSetting.title': string; // 权限设置
    'permissionSetting.description': string; // 权限设置说明
    'permissionSetting.floatWindowPermission': string; // 悬浮窗权限
    'permissionSetting.floatWindowPermissionDescription': string; // 悬浮窗权限说明
    'permissionSetting.fileReadWritePermission': string; // 文件读写权限
    'permissionSetting.fileReadWritePermissionDescription': string; // 文件读写权限说明

    // 推荐歌单相关
    'recommendSheet.title': string; // 推荐歌单

    // 搜索音乐列表相关
    'searchMusicList.searchPlaceHolder': string; // 搜索音乐
    'searchMusicList.searchLabel.a11y': string; // 搜索音乐标签

    // 搜索页面相关
    'searchPage.searchPlaceHolder': string; // 搜索
    'searchPage.searchLabel.a11y': string; // 搜索标签
    'searchPage.history': string; // 历史记录
    'searchPage.artistResultWorksNum': string; // 艺术家作品数量
    'searchPage.comingSoon': string; // 敬请期待

    // 榜单相关
    'topList.title': string; // 榜单
    'topList.allGroups': string; // 更多榜单分组

    // 歌单详情相关
    'sheetDetail.totalMusicCount': string; // 歌曲总数
    'sheetDetail.editSheetInfo': string; // 编辑歌单信息
    'sheetDetail.batchEditMusic': string; // 批量编辑音乐
    'sheetDetail.sortMusic': string; // 排序音乐
    'sheetDetail.sortMusicOption.byTitle': string; // 按标题排序
    'sheetDetail.sortMusicOption.byArtist': string; // 按艺术家排序
    'sheetDetail.sortMusicOption.byAlbum': string; // 按专辑排序
    'sheetDetail.sortMusicOption.newest': string; // 最新
    'sheetDetail.sortMusicOption.oldest': string; // 最旧
    'sheetDetail.deleteSheet': string; // 删除歌单
    'sheetDetail.deleteSheetContent': string; // 确定删除该歌单吗？

    // 历史记录相关
    'pluginAccount.qrLogin': string;
    'pluginAccount.noQrMethod': string;
    'pluginAccount.qrPhase.idle': string;
    'pluginAccount.qrPhase.loading': string;
    'pluginAccount.qrPhase.waiting': string;
    'pluginAccount.qrPhase.scanned': string;
    'pluginAccount.qrPhase.expired': string;
    'pluginAccount.qrRefresh': string;
    'pluginAccount.qrCreate': string;
    'pluginAccount.cookieTitle': string;
    'pluginAccount.cookieHint': string;
    'pluginAccount.cookieSave': string;
    'pluginAccount.wxLogin': string;
    'pluginAccount.wxPhase.idle': string;
    'pluginAccount.wxPhase.loading': string;
    'pluginAccount.wxPhase.waiting': string;
    'pluginAccount.wxPhase.scanned': string;
    'pluginAccount.wxPhase.expired': string;
    'pluginAccount.wxRefresh': string;
    'pluginAccount.wxCreate': string;
    'pluginAccount.accountOps': string;
    'pluginAccount.checkIn': string;
    'pluginAccount.logout': string;
    'history.empty': string; // 播放记录为空
    'history.title': string; // 历史记录
    'history.clearHistory': string; // 清除历史记录

    // 下载相关
    'downloading.title': string; // 下载
    'downloading.downloadFailReason.noWritePermission': string; // 下载失败：没有写入权限
    'downloading.downloadFailReason.failToFetchSource': string; // 下载失败：无法获取源
    'downloading.downloadFailReason.unknown': string; // 下载失败：未知原因
    'downloading.downloadStatus.completed': string; // 下载完成
    'downloading.downloadStatus.downloadProgress': string; // 下载进度
    'downloading.downloadStatus.pending': string; // 等待中
    'downloading.downloadStatus.preparing': string; // 准备中
    'downloading.tab.inProgress': string;
    'downloading.tab.queued': string;
    'downloading.tab.failed': string;
    'downloading.tab.completed': string;
    'downloading.pause': string;
    'downloading.resume': string;
    'downloading.cancel': string;
    'downloading.pauseAll': string;
    'downloading.resumeAll': string;
    'downloading.cancelAll': string;
    'downloading.removeRecord': string;
    'downloading.empty': string;
    'downloading.status.paused': string;
    'downloading.pendingPhase.resolvingSource': string;
    'downloading.pendingPhase.waitingWifi': string;
    'downloading.pendingPhase.waitingInterval': string;
    'downloading.pendingPhase.queued': string;
    'downloading.failure.network': string;
    'downloading.failure.server': string;
    'downloading.failure.sourceUnavailable': string;
    'downloading.failure.diskFull': string;
    'downloading.failure.permission': string;
    'downloading.failure.unknown': string;
    'downloading.cancelConfirm': string;
    'downloading.cancelAllConfirm': string;

    // 艺术家详情相关
    'artistDetail.fansCount': string; // 粉丝数量
    'artistDetail.menu.batchEditMusic': string; // 批量编辑音乐
    'artistDetail.musicSheet': string; // 音乐歌单

    // 插件设置相关
    'pluginSetting.pluginItem.options.updatePlugin': string; // 更新插件
    'pluginSetting.pluginItem.options.sharePlugin': string; // 分享插件
    'pluginSetting.pluginItem.options.uninstallPlugin': string; // 卸载插件
    'pluginSetting.pluginItem.options.uninstallPluginContent': string; // 确定卸载该插件吗？
    'pluginSetting.pluginItem.options.alternativePlugin': string; // 替代插件
    'pluginSetting.pluginItem.alternativePlugin': string; // 该插件实际使用的插件
    'pluginSetting.pluginItem.dialog.setAlternativePluginTitle': string; // 设置替代插件
    'pluginSetting.pluginItem.dialog.setAlternativePluginTip': string; // 将使用替代插件解析此插件的音乐源提示
    'pluginSetting.pluginItem.options.importMusic': string; // 导入音乐
    'pluginSetting.pluginItem.options.importMusicPlaceHolder': string; // 导入音乐链接
    'pluginSetting.pluginItem.options.importDialogTitle': string; // 导入音乐对话框标题
    'pluginSetting.pluginItem.options.importMusicDialogContent': string; // 导入音乐对话框内容
    'pluginSetting.pluginItem.options.importMusicToSheetName': string; // 导入音乐到歌单
    'pluginSetting.pluginItem.options.importSheet': string; // 导入歌单
    'pluginSetting.pluginItem.options.importSheetPlaceHolder': string; // 导入歌单链接
    'pluginSetting.pluginItem.options.importSheetDialogContent': string; // 导入歌单对话框内容
    'pluginSetting.pluginItem.options.userVariables': string; // 用户变量
    'pluginSetting.pluginItem.versionHint': string; // 版本提示
    'pluginSetting.pluginItem.author': string; // 作者
    'pluginSetting.menu.subscriptionSetting': string; // 订阅设置
    'pluginSetting.menu.sort': string; // 排序
    'pluginSetting.menu.uninstallAll': string; // 卸载所有
    'pluginSetting.menu.uninstallAllContent': string; // 确定卸载所有插件吗？
    'pluginSetting.menu.installPlugin': string; // 安装插件
    'pluginSetting.menu.installPluginDialogPlaceholder': string; // 插件安装对话框占位符
    'pluginSetting.menu.pluginInstallFailedDialogTitle': string; // 插件安装失败对话框标题
    'pluginSetting.menu.pluginUpdateFailedDialogTitle': string; // 插件更新失败对话框标题
    'pluginSetting.fabOptions.installFromLocal': string; // 从本地安装
    'pluginSetting.fabOptions.installFromNetwork': string; // 从网络安装
    'pluginSetting.fabOptions.updateAllPlugins': string; // 更新所有插件
    'pluginSetting.fabOptions.updateSubscription': string; // 更新订阅
    'pluginSetting.failReason': string; // 失败原因
    'pluginSetting.pluginInstallFailedDialogContent': string; // 插件安装失败对话框内容
    'pluginSetting.pluginUpdateFailedDialogContent': string; // 插件更新失败对话框内容

    // 提示消息相关 - 插件操作
    'toast.pluginUpdateSuccess': string; // 插件更新成功
    'toast.failToUpdatePlugin': string; // 插件更新失败
    'toast.copiedToClipboard': string; // 已复制到剪贴板
    'toast.copiedToClipboardFailed': string; // 复制失败
    'toast.failToSharePlugin': string; // 插件分享失败
    'toast.pluginUninstalled': string; // 插件已卸载
    'toast.failToImportMusic': string; // 音乐导入失败
    'toast.importing': string; // 正在导入
    'toast.failToImportSheet': string; // 歌单导入失败
    'toast.settingSuccess': string; // 设置成功
    'toast.installPluginSuccess': string; // 插件安装成功
    'toast.updatePluginSuccess': string; // 插件更新成功
    'toast.installPluginFail': string; // 插件安装失败
    'toast.allPluginInstallFailed': string; // 所有插件安装失败
    'toast.partialPluginInstallFailed': string; // 部分插件安装失败
    'toast.partialPluginInstallFailedWithReason': string; // 部分插件安装失败，原因：
    'toast.allPluginUpdateFailed': string; // 所有插件更新失败
    'toast.partialPluginUpdateFailed': string; // 部分插件更新失败
    'toast.noSubscription': string; // 没有订阅
    'toast.subscriptionInvalid': string; // 订阅无效
    'toast.subscriptionHaveToEndWithJs': string; // 订阅地址：仓库地址或 .js/.json 清单
    'toast.unknownError': string; // 未知错误

    // 主题设置相关
    'themeSettings.displayStyle': string; // 显示风格
    'themeSettings.followSystemTheme': string; // 跟随系统主题
    'themeSettings.setTheme': string; // 设置主题
    'themeSettings.lightMode': string; // 明亮模式
    'themeSettings.darkMode': string; // 黑暗模式
    'themeSettings.customMode': string; // 自定义模式
    'themeSettings.fontSize': string; // 字号大小
    'themeSettings.fontSizeOption.small': string; // 小
    'themeSettings.fontSizeOption.normal': string; // 标准
    'themeSettings.fontSizeOption.large': string; // 大
    'themeSettings.fontSizePreview': string; // 当前比例
    'onboarding.badge': string; // 第 N / M 步
    'onboarding.step.source.title': string;
    'onboarding.step.source.desc': string;
    'onboarding.step.login.title': string;
    'onboarding.step.login.desc': string;
    'onboarding.step.permission.title': string;
    'onboarding.step.permission.desc': string;
    'onboarding.skip': string;
    'onboarding.go': string;
    'onboarding.done': string;
    'empty.title.network': string;
    'empty.hint.network': string;
    'empty.title.source': string;
    'empty.hint.source': string;
    'empty.title.plugin': string;
    'empty.hint.plugin': string;
    'empty.title.app': string;
    'empty.hint.app': string;

    // 自定义主题相关
    'setCustomTheme.customizeBackground': string; // 自定义背景
    'setCustomTheme.blur': string; // 模糊
    'setCustomTheme.opacity': string; // 不透明度
    'setCustomTheme.primaryColor': string; // 主题色
    'setCustomTheme.textColor': string; // 文字颜色
    'setCustomTheme.appBarColor': string; // 应用栏颜色
    'setCustomTheme.appBarTextColor': string; // 应用栏文字色
    'setCustomTheme.musicBarColor': string; // 音乐栏颜色
    'setCustomTheme.musicBarTextColor': string; // 音乐栏文字色
    'setCustomTheme.pageBackgroundColor': string; // 页面背景色
    'setCustomTheme.backdropColor': string; // 背景色
    'setCustomTheme.cardColor': string; // 卡片背景色
    'setCustomTheme.placeholderColor': string; // 输入框背景色
    'setCustomTheme.tabBarColor': string; // 导航栏背景色
    'setCustomTheme.notificationColor': string; // 提示、tips背景色

    // 备份与恢复相关
    'backupAndResume.beginBackup': string; // 开始备份
    'backupAndResume.backupDialogTitle': string; // 备份对话框标题
    'backupAndResume.backuping': string; // 正在备份
    'toast.backupSuccess': string; // 备份成功
    'toast.backupFail': string; // 备份失败
    'backupAndResume.resumeFromLocalFile': string; // 从本地文件恢复
    'backupAndResume.resuming': string; // 正在恢复
    'toast.resumeSuccess': string; // 恢复成功
    'toast.resumeFail': string; // 恢复失败
    'backupAndResume.resumeFromUrlDialogTitle': string; // 从URL恢复对话框标题
    'backupAndResume.resumeFromUrlDialogPlaceHolder': string; // 从URL恢复对话框占位符
    'toast.backupFileNotFound': string; // 备份文件未找到
    'toast.resumePreCheckFailed': string; // 恢复前检查失败
    'backupAndResume.setResumeMode': string; // 设置恢复模式
    'backupAndResume.resumeMode': string; // 恢复模式
    'backupAndResume.localBackup': string; // 本地备份
    'backupAndResume.backupToLocal': string; // 备份到本地
    'backupAndResume.webdavSettings': string; // WebDAV设置
    'backupAndResume.webdavUrl': string; // WebDAV URL
    'backupAndResume.backupToWebdav': string; // 备份到WebDAV
    'backupAndResume.resumeFromWebdav': string; // 从WebDAV恢复
    'backupAndResume.resumeMode.append': string; // 附加
    'backupAndResume.resumeMode.overwrite-default': string; // 覆盖（默认）
    'backupAndResume.resumeMode.overwrite': string; // 覆盖

    // 基本设置相关
    'basicSettings.common': string; // 通用
    'basicSettings.maxHistoryLength': string; // 最大历史记录长度
    'basicSettings.musicDetailAwake': string; // 唤醒音乐详情
    'basicSettings.associateLyricType': string; // 关联歌词类型
    'basicSettings.associateLyricType.input': string; // 输入
    'basicSettings.associateLyricType.search': string; // 搜索
    'basicSettings.sheetAndAlbum': string; // 歌单和专辑
    'basicSettings.clickMusicInSearch': string; // 点击搜索中的音乐
    'basicSettings.clickMusicInSearch.playMusic': string; // 播放歌曲
    'basicSettings.clickMusicInSearch.playMusicAndReplace': string; // 播放歌曲并替换播放列表
    'basicSettings.clickMusicInAlbum': string; // 点击专辑内单曲时
    'basicSettings.clickMusicInAlbum.playMusic': string; // 播放歌曲
    'basicSettings.clickMusicInAlbum.playAlbum': string; // 播放专辑

    'basicSettings.musicOrderInLocalSheet': string; // 新建歌单时默认歌曲排序
    'basicSettings.musicOrderInLocalSheet.none': string; // 不排序（默认）
    'basicSettings.musicOrderInLocalSheet.title': string; // 按歌曲名排序
    'basicSettings.musicOrderInLocalSheet.artist': string; // 按作者名排序
    'basicSettings.musicOrderInLocalSheet.album': string; // 按专辑名排序
    'basicSettings.musicOrderInLocalSheet.newest': string; // 按收藏时间从新到旧排序
    'basicSettings.musicOrderInLocalSheet.oldest': string; // 按收藏时间从旧到新排序

    'basicSettings.plugin': string; // 插件
    'basicSettings.autoUpdatePlugin': string; // 软件启动时自动更新插件
    'basicSettings.notCheckPluginVersion': string; // 安装插件时不校验版本
    'basicSettings.lazyLoadPlugin': string; // 启用插件懒加载（实验性功能）

    'basicSettings.playback': string; // 播放
    'basicSettings.notInterrupt': string; // 允许与其他应用同时播放
    'basicSettings.autoPlayWhenAppStart': string; // 软件启动时自动播放歌曲
    'basicSettings.tryChangeSourceWhenPlayFail': string;
    'basicSettings.albumFallbackEnabled': string;
    'album.fallbackNotice': string;
    'plugin.order.title': string;
    'plugin.order.line.order': string;
    'plugin.order.line.cooldown': string;
    'plugin.order.line.strict': string;
    'plugin.order.line.lyric': string; // 播放失败时尝试更换音源
    'basicSettings.autoStopWhenError': string; // 播放失败时自动暂停
    'basicSettings.tempRemoteDuck': string; // 播放被暂时打断时
    'basicSettings.tempRemoteDuck.pause': string; // 暂停播放
    'basicSettings.tempRemoteDuck.lowerVolume': string; // 降低音量
    'basicSettings.tempRemoteDuck.volumeDecreaseLevel': string; // 音量降低幅度
    'basicSettings.defaultPlayQuality': string; // 默认播放音质
    'basicSettings.playQualityOrder': string; // 默认播放音质缺失时
    'basicSettings.playQualityOrder.asc': string; // 播放更高音质
    'basicSettings.playQualityOrder.desc': string; // 播放更低音质

    'basicSettings.download': string; // 下载
    'basicSettings.downloadPath': string; // 下载路径
    'basicSettings.fileSelector.selectFolder': string; // 选择文件夹
    'basicSettings.maxDownload': string; // 最大同时下载数目
    'basicSettings.defaultDownloadQuality': string; // 默认下载音质
    'basicSettings.downloadQualityOrder': string; // 默认下载音质缺失时
    'basicSettings.downloadQualityOrder.asc': string; // 下载更高音质
    'basicSettings.downloadQualityOrder.desc': string; // 下载更低音质

    'basicSettings.network': string; // 网络
    'basicSettings.useCelluarNetworkPlay': string; // 使用移动网络播放
    'basicSettings.useCelluarNetworkDownload': string; // 使用移动网络下载

    'basicSettings.advanced': string; // 高级设置
    'basicSettings.advanced.expand': string; // 展开更多设置
    'basicSettings.advanced.collapse': string; // 收起
    'basicSettings.lyric': string; // 歌词
    'basicSettings.lyric.autoSearchLyric': string; // 歌词缺失时自动搜索歌词
    'basicSettings.lyric.showStatusBarLyric': string; // 开启桌面歌词
    'basicSettings.lyric.desktopStyle': string; // 桌面歌词样式设置
    'basicSettings.lyric.desktopLocked': string; // 锁定桌面歌词
    'basicSettings.lyric.foregroundHint': string; // App 内不显示提示
    'basicSettings.lyric.align': string; // 对齐方式
    'basicSettings.lyric.align.left': string; // 左对齐
    'basicSettings.lyric.align.center': string; // 居中对齐
    'basicSettings.lyric.align.right': string; // 右对齐
    'basicSettings.lyric.leftRightDistance': string; // 左右距离
    'basicSettings.lyric.topBottomDistance': string; // 上下距离
    'basicSettings.lyric.width': string; // 歌词宽度
    'basicSettings.lyric.fontSize': string; // 字体大小

    'basicSettings.cache': string; // 缓存
    'basicSettings.cache.musicCacheLimit': string; // 音乐缓存上限
    'basicSettings.cache.clearMusicCache': string; // 清除音乐缓存
    'basicSettings.cache.clearLyricCache': string; // 清除歌词缓存
    'basicSettings.cache.clearImageCache': string; // 清除图片缓存

    'basicSettings.developer': string; // 开发选项
    'basicSettings.developer.errorLog': string; // 记录错误日志
    'basicSettings.developer.traceLog': string; // 记录详细日志
    'basicSettings.developer.devLog': string; // 调试面板
    'basicSettings.developer.viewErrorLog': string; // 查看错误日志
    'basicSettings.developer.clearLog': string; // 清空日志

    // 对话框相关 - 缓存设置
    'dialog.setCacheTitle': string; // 设置缓存
    'dialog.setCachePlaceholder': string; // 输入缓存占用上限提示
    'dialog.clearMusicCacheTitle': string; // 清除音乐缓存
    'dialog.clearMusicCacheContent': string; // 清除音乐缓存确认内容
    'dialog.clearLyricCacheTitle': string; // 清除歌词缓存
    'dialog.clearLyricCacheContent': string; // 清除歌词缓存确认内容
    'dialog.clearImageCacheTitle': string; // 清除图片缓存
    'dialog.clearImageCacheContent': string; // 清除图片缓存确认内容
    'dialog.errorLogKnow': string; // 我知道了
    'dialog.setScheduleCloseTime.title': string; // 设置定时关闭时间
    'dialog.setScheduleCloseTime.placeholder': string; // 请输入时间
    'dialog.setScheduleCloseTime.unit': string; // 分钟
    'dialog.setScheduleCloseTime.hint': string; // 最长支持设置24小时（1440分钟）

    // 提示消息相关 - 缓存和日志
    'toast.cacheSetSuccess': string; // 设置成功
    'toast.musicCacheCleared': string; // 已清除音乐缓存
    'toast.lyricCacheCleared': string; // 已清除歌词缓存
    'toast.imageCacheCleared': string; // 已清除图片缓存
    'toast.logCleared': string; // 日志已清空
    'toast.noFloatWindowPermission': string; // 无悬浮窗权限
    'toast.folderNotExistOrNoPermission': string; // 文件夹不存在或无权限

    // 音质相关
    'musicQuality.low': string; // 低音质
    'musicQuality.standard': string; // 标准音质
    'musicQuality.high': string; // 高音质
    'musicQuality.super': string; // 超高音质

    // 播放全部栏相关
    'playAllBar.title': string; // 播放全部

    // 无插件相关
    'noPlugin.title': string; // 还没有安装插件
    'noPlugin.titleWithType': string; // 还没有安装支持类型的插件
    'noPlugin.description': string; // 无插件描述
    'noPlugin.installNow': string; // 去安装插件按钮

    // 对话框相关 - 存储权限

    // 对话框相关 - 下载
    'dialog.subscriptionPluginDialog.title': string; // 订阅
    'dialog.markdownDialog.openExternalLink': string; // Markdown对话框打开外部链接
    'dialog.markdownDialog.clickToShowImage': string; // 点击展示图片
    'dialog.markdownDialog.loadFailed': string; // 图片加载失败

    // 面板相关 - 播放列表
    'panel.playList.title': string; // 播放列表
    'panel.searchLrc.inputPlaceholder': string; // 搜索歌词输入占位符
    'panel.searchLrc.toast.settingSuccess': string; // 设置成功
    'panel.searchLrc.toast.failToSearch': string; // 设置失败

    // 面板相关 - 添加到歌单
    'panel.addToMusicSheet.title': string; // 添加到歌单
    'panel.addToMusicSheet.newMusicSheet': string; // 新建歌单
    'panel.addToMusicSheet.count': string; // 歌曲数量
    'panel.addToMusicSheet.toast.success': string; // 已添加到歌单
    'panel.addToMusicSheet.toast.fail': string; // 添加到歌单失败
    'panel.associateLrc.title': string; // 关联歌词
    'panel.associateLrc.inputPlaceholder': string; // 输入要关联歌词的歌曲ID
    'panel.associateLrc.targetExpired': string; // 地址失效
    'panel.associateLrc.toast.success': string; // 关联歌词成功
    'panel.associateLrc.toast.fail': string; // 关联歌词失败
    'panel.associateLrc.toast.unlinkSuccess': string; // 取消关联歌词成功
    'panel.createMusicSheet.title': string; // 新建歌单
    'panel.editMusicSheetInfo.title': string; // 编辑歌单信息
    'panel.editMusicSheetInfo.sheetName': string; // 歌单名
    'panel.editMusicSheetInfo.toast.updateSuccess': string; // 更新歌单信息成功
    'panel.editMusicSheetInfo.toast.updateFail': string; // 保存失败

    // 面板相关 - 图片查看器
    'panel.imageViewer.saveImage': string; // 保存图片
    'panel.imageViewer.saveImageSuccess': string; // 图片已保存
    'panel.imageViewer.saveImageFail': string; // 保存图片失败

    // 面板相关 - 颜色选择器
    'panel.colorPicker.title': string; // 选择颜色
    'panel.createMusicSheet.inputLabel': string; // 输入框
    'panel.createMusicSheet.fail': string;
    'panel.importMusicSheet.title': string; // 导入歌单
    'panel.importMusicSheet.placeholder': string; // 输入目标歌单
    'panel.importMusicSheet.importing': string; // 正在导入中
    'panel.importMusicSheet.prepareImport': string; // 准备导入
    'panel.importMusicSheet.foundSongs': string; // 发现歌曲
    'panel.importMusicSheet.invalidLink': string; // 链接有误或目标歌单为空

    // 面板相关 - 音乐项歌词选项
    'panel.musicItemLyricOptions.author': string; // 作者
    'panel.musicItemLyricOptions.album': string; // 专辑
    'panel.musicItemLyricOptions.toggleDesktopLyric': string; // 桌面歌词开关
    'panel.musicItemLyricOptions.enableDesktopLyric': string; // 开启
    'panel.musicItemLyricOptions.disableDesktopLyric': string; // 关闭
    'panel.musicItemLyricOptions.desktopLyricEnabled': string; // 已开启桌面歌词
    'panel.musicItemLyricOptions.desktopLyricDisabled': string; // 已关闭桌面歌词
    'panel.musicItemLyricOptions.uploadLocalLyric': string; // 上传本地歌词
    'panel.musicItemLyricOptions.uploadLocalLyricTranslation': string; // 上传本地歌词翻译
    'panel.musicItemLyricOptions.deleteLocalLyric': string; // 删除本地歌词
    'panel.musicItemLyricOptions.settingFail': string; // 设置失败
    'panel.musicItemLyricOptions.deleteFail': string; // 删除失败

    // 面板相关 - 音乐项选项
    'panel.musicItemOptions.author': string; // 作者
    'panel.musicItemOptions.album': string; // 专辑
    'panel.musicItemOptions.downloaded': string; // 已下载
    'panel.musicItemOptions.readComment': string; // 查看评论
    'panel.musicItemOptions.deleteLocalDownload': string; // 删除本地下载
    'panel.musicItemOptions.deleteLocalDownloadConfirm': string; // 删除本地下载确认
    'panel.musicItemOptions.associatedLyric': string; // 已关联歌词
    'panel.musicItemOptions.associateLyric': string; // 关联歌词
    'panel.musicItemOptions.unassociateLyric': string; // 解除关联歌词
    'panel.musicItemOptions.unassociateLyricSuccess': string; // 已解除关联歌词
    'panel.musicItemOptions.timingClose': string; // 定时关闭
    'panel.musicItemOptions.clearPluginCache': string; // 清除插件缓存
    'panel.musicItemOptions.cacheCleared': string; // 缓存已清除
    'panel.musicItemOptions.deleteFailed': string; // 删除失败

    // 面板相关 - 音质设置
    'panel.musicQuality.title': string; // 设置音质

    // 面板相关 - 搜索歌词
    'panel.searchLrc.unnamed': string; // 未命名
    'panel.searchLrc.notSupported': string; // 搜索歌词

    // 面板相关 - 字体大小设置
    'panel.desktopLyricStyle.title': string; // 桌面歌词样式
    'panel.desktopLyricStyle.color': string; // 歌词颜色
    'panel.desktopLyricStyle.fontSize': string; // 歌词字号
    'panel.desktopLyricStyle.opacity': string; // 卡片透明度
    'panel.desktopLyricStyle.hint': string; // 桌面歌词样式提示
    'panel.desktopLyricStyle.dual': string; // 双行
    'panel.desktopLyricStyle.dualHint': string; // 单排/双排说明
    'panel.desktopLyricStyle.groupDisplay': string;
    'panel.desktopLyricStyle.enabled': string;
    'panel.desktopLyricStyle.modeDesktop': string;
    'panel.desktopLyricStyle.modeDesktopHint': string;
    'panel.desktopLyricStyle.modeStatusBar': string;
    'panel.desktopLyricStyle.modeStatusBarHint': string;
    'panel.desktopLyricStyle.groupPosition': string;
    'panel.desktopLyricStyle.position.top': string;
    'panel.desktopLyricStyle.position.middle': string;
    'panel.desktopLyricStyle.position.bottom': string;
    'panel.desktopLyricStyle.positionFine': string;
    'panel.desktopLyricStyle.locked': string;
    'panel.desktopLyricStyle.lockedHint': string;
    'panel.desktopLyricStyle.lockedAlwaysOn': string;
    'panel.desktopLyricStyle.groupAppearance': string;
    'panel.setFontSize.title': string; // 设置字体大小
    'panel.setFontSize.small': string; // 小
    'panel.setFontSize.standard': string; // 标准
    'panel.setFontSize.large': string; // 大
    'panel.setFontSize.extraLarge': string; // 超大

    // 面板相关 - 歌词偏移设置
    'panel.setLyricOffset.title': string; // 设置歌词进度
    'panel.setLyricOffset.normal': string; // 正常
    'panel.setLyricOffset.delay': string; // 延后
    'panel.setLyricOffset.advance': string; // 提前
    'panel.setLyricOffset.reset': string; // 重置

    // 面板相关 - 简单输入
    'panel.simpleInput.inputLabel': string; // 输入框

    // 面板相关 - 定时关闭
    'panel.timingClose.countdown': string; // 关闭倒计时
    'panel.timingClose.customize': string; // 自定义
    'panel.timingClose.cancelScheduleClose': string; // 取消定时关闭
    'panel.timingClose.closeAfterPlay': string; // 播放完歌曲再关闭
    'panel.timingClose.awaitingEnd': string; // 等待当前歌曲结束后关闭
    'panel.equalizer.title': string; // 均衡器
    'panel.equalizer.unavailable': string; // 设备不支持
    'panel.equalizer.custom': string; // 自定义
    'panel.equalizer.reset': string; // 重置
    'basicSettings.equalizer': string; // 均衡器
    'basicSettings.appWidget': string;
    'basicSettings.car': string;
    'basicSettings.car.showLyric': string;
    'basicSettings.car.showLyricHint': string;
    'musicComment.count': string;
    'backupAndResume.resumeModeHint': string;
    'backupAndResume.parseFailure.corrupt': string;
    'backupAndResume.parseFailure.notBackup': string;
    'backupAndResume.parseFailure.tooLarge': string;
    'backupAndResume.parseFailure.invalidUrl': string;
    'backupAndResume.exceedsInterop': string;
    'restoreResult.title': string;
    'restoreResult.success': string;
    'restoreResult.partial': string;
    'restoreResult.failed': string;
    'restoreResult.done': string;
    'restoreResult.localIgnored': string;
    'restoreResult.section.musicSheets': string;
    'restoreResult.section.starredPlaylists': string;
    'restoreResult.section.plugins': string;
    'restoreResult.section.mediaMeta': string;
    'restoreResult.section.settings': string;
    'restoreResult.status.absent': string;
    'restoreResult.status.notSelected': string;
    'restoreResult.status.failed': string;
    'restoreResult.count.musicSheets': string;
    'restoreResult.count.starred': string;
    'restoreResult.count.plugins': string;
    'restoreResult.count.mediaMeta': string;
    'restoreResult.count.settings': string;
    'panel.importMusicSheet.autoTitle': string;
    'panel.importMusicSheet.autoHint': string;
    'panel.importMusicSheet.autoPlaceholder': string;
    'panel.importMusicSheet.pickPlatform': string;
    'panel.importMusicSheet.emptyInput': string; // 空输入提示
    'toast.openUrlFail': string;
    'toast.noTranslation': string;
    'home.genreBlindBox': string;
    'home.genreBlindBox.subtitle': string;
    'home.genreBlindBox.switch': string;
    'musicDetail.noLyricHint': string;
    'musicDetail.viewLyric': string;
    'common.unknownArtist': string;
    'musicSheetPage.batchEdit': string;
    'playList.headerTitle': string;
    'fileSelector.selectedCount': string;
    'panel.setUserVariables.title': string;
    'musicTimeline.duration.zero': string;
    'musicTimeline.duration.lessThanMinute': string;
    'musicTimeline.duration.minutes': string;
    'musicTimeline.duration.hours': string;
    'musicTimeline.duration.hoursOnly': string;
    'musicTimeline.duration.tenThousand': string;
    'common.more': string;
    'lyricEditor.title': string;
    'lyricEditor.save': string;
    'lyricEditor.saving': string;
    'lyricEditor.saved': string;
    'lyricEditor.saveFailed': string;
    'lyricEditor.reset': string;
    'lyricEditor.resetConfirm': string;
    'lyricEditor.resetDone': string;
    'lyricEditor.tabOriginal': string;
    'lyricEditor.tabTranslation': string;
    'lyricEditor.placeholderOriginal': string;
    'lyricEditor.placeholderTranslation': string;
    'lyricEditor.lineCount': string;
    'lyricEditor.originCustom': string;
    'lyricEditor.poster': string;
    'lyricEditor.tabTimeline': string;
    'lyricEditor.timelineEmpty': string;
    'lyricEditor.seekToLine': string;
    'lyricEditor.blankLine': string;
    'lyricEditor.alignToPosition': string;
    'lyricEditor.align': string;
    'lyricEditor.remove': string;
    'lyricEditor.originAssociated': string;
    'lyricEditor.originPlugin': string;
    'lyricEditor.noSong': string;
    'panel.musicItemLyricOptions.editLyric': string;
    'sharePoster.title': string;
    'sharePoster.share': string;
    'sharePoster.save': string;
    'sharePoster.saved': string;
    'sharePoster.pickLyric': string;
    'sharePoster.lyricMax': string;
    'sharePoster.failed': string;
    'sharePoster.shareUnavailable': string;
    'sharePoster.noCover': string;
    'sharePoster.slogan': string;
    'sharePoster.sheetCount': string;
    'sharePoster.sheetType': string;
    'playlistEditor.title': string;
    'playlistEditor.unstar': string;
    'playlistEditor.delete': string;
    'playlistEditor.confirm': string;
    'playlistEditor.unstarred': string;
    'playlistEditor.deleted': string;
    'playlistEditor.partialFailed': string;
    'playlistEditor.empty': string;
    'playlistEditor.selectedCount': string;
    'playlistEditor.songCount': string;
    'playlistEditor.export': string;
    'playlistEditor.exportHint': string;
    'localMusic.autoScan': string;
    'localMusic.scanStarted': string;
    'basicSettings.legacyPurge': string;
    'basicSettings.legacyPurgeContent': string;
    'basicSettings.legacyPurgeDownloadWarn': string;
    'basicSettings.legacyPurgeDone': string;
    'basicSettings.legacyPurgeNotMigrated': string;
    'basicSettings.legacyPurgeEmptyCore': string;
    'localMusic.migrating': string;
    'localMusic.migratePending': string;
    'localMusic.scanPermissionDenied': string;
    'localMusic.deleteNoPermission': string;
    'localMusic.deleteNotFound': string;
    'localMusic.deleteIoFailed': string;
    'localMusic.deleteFailed': string;
    'basicSettings.localLibrary': string;
    'basicSettings.scanRange': string;
    'basicSettings.scanRange.all': string;
    'basicSettings.scanRange.custom': string;
    'basicSettings.scanRange.customPick': string;
    'basicSettings.excludedDirs': string;
    'basicSettings.excludedDirs.count': string;
    'basicSettings.excludedDirs.none': string;
    'basicSettings.excludedDirs.add': string;
    'basicSettings.excludedDirs.clear': string;
    'basicSettings.includeDownloadDir': string;
    'basicSettings.minDuration': string;
    'basicSettings.minDuration.none': string;
    'basicSettings.minDuration.value': string;
    'basicSettings.autoScan': string;
    'panel.musicItemOptions.sharePoster': string;
    'panel.musicItemOptions.shareSong': string;
    'panel.musicItemOptions.playMv': string;
    'musicComment.hot': string;
    'basicSettings.appWidget.background': string;
    'basicSettings.appWidget.system': string;
    'basicSettings.appWidget.cover': string;
    'basicSettings.appWidget.hint': string;
    'panel.timingClose.extend': string; // 延长 10 分钟
    'panel.timingClose.extendLimit': string; // 已达最长定时
    'dialog.setScheduleCloseTime.hint': string; // 最长 12 小时

    // 面板相关 - 播放速度
    'panel.playRate.title': string; // 播放速度

    // 面板相关 - 歌单标签
    'panel.sheetTags.title': string; // 歌单类别

    'player.a11y.previous': string; // 上一首
    'player.a11y.next': string; // 下一首
    'player.a11y.play': string; // 播放
    'player.a11y.pause': string; // 暂停
    'player.a11y.loading': string; // 正在加载歌曲
    'player.a11y.like': string; // 喜欢
    'player.a11y.unlike': string; // 取消喜欢
    'player.a11y.more': string; // 更多
    'player.a11y.loopMode': string; // 循环模式
    'player.a11y.playList': string; // 播放列表
    'player.a11y.comment': string; // 评论

    // 我的页
    'mine.title': string; // 我的
    'mine.menu': string; // 菜单
    'mine.timelineEntry': string; // 音乐时光机，查看听歌统计
    'mine.quickFavorite': string; // 喜欢
    'mine.quickRecent': string; // 最近
    'mine.quickLocal': string; // 本地
    'mine.musicWord': string; // 音乐
    'mine.timelineWord': string; // 时光机
    'mine.timelineHint': string; // 每一次播放，都留在这里
    'mine.statListen': string; // 累计收听
    'mine.statPlay': string; // 累计播放
    'mine.statTracks': string; // 听过的歌
    'mine.playTimes': string; // {count} 次
    'mine.trackCount': string; // {count} 首
    'mine.viewStats': string; // 查看听歌统计 ›
    'mine.newSheet': string; // 新建歌单
    'mine.importSheet': string; // 导入歌单
    'mine.untitledSheet': string;
    'common.untitledAlbum': string; // 未命名歌单
    'mine.emptyMine': string; // 点右上角的「+」新建一个歌单
    'mine.emptyStarred': string; // 在插件歌单页点收藏，歌单会出现在这里
    'mine.starredArtist': string; // 收藏的歌单
    'mine.viewAllStarred': string; // 查看全部收藏 ›

    // 音乐时光机
    'timeline.title': string; // 音乐时光机
    'timeline.subtitle': string; // 这些数字，是你听过的每一天
    'timeline.shareA11y': string; // 复制我的听歌名片
    'timeline.personaSection': string; // 你的音乐人格
    'timeline.rangeAll': string;
    'timeline.rangeWeek': string;
    'timeline.rangeMonth': string;
    'timeline.statListen': string; // 累计收听
    'timeline.statPlayCount': string; // 播放次数
    'timeline.statTracks': string; // 听过的歌
    'timeline.streakSection': string; // 连续听歌
    'timeline.dayUnit': string; // {count} 天
    'timeline.badges': string; // 成就徽章
    'timeline.badgesUnlocked': string; // {done} / {total} 已点亮
    'timeline.trend': string; // 最近 7 天
    'timeline.trendUnit': string; // 单位：分钟
    'timeline.insights': string; // 关于你的趣事
    'timeline.timeDistribution': string; // 听歌时间
    'timeline.favoriteBucket': string; // 最爱在{label}听
    'timeline.collectLater': string; // 等你慢慢积累
    'timeline.songRanking': string; // 单曲排行
    'timeline.byCount': string; // 按次数
    'timeline.byDuration': string; // 按时长
    'timeline.unknownArtist': string; // 未知歌手
    'timeline.playCount': string; // {count} 次
    'timeline.emptyRank': string; // 听几首歌，这里就会生成你的排行榜
    'timeline.taste': string; // 你的音乐口味
    'timeline.keywords': string; // 关键词
    'timeline.keywordsHint': string; // 多听几首，就能看出你的关键词
    'timeline.genres': string; // 风格偏好
    'timeline.genresHint': string; // 继续听歌，慢慢认识你的口味
    'timeline.privacy': string; // 所有数据仅保存在你的设备上，不会上传
    'memory.moodRefresh': string;
    'memory.moodOnlyOne': string;
    'memory.moodPlayAll': string;
    'memory.moodStartOne': string;
    'memory.makeSheet': string;
    'memory.sheetTitle': string;
    'memory.sheetCreated': string;
    'memory.sheetEmpty': string;
    'memory.sheetFail': string;
    'memory.todayTitle': string; // 今天，一起听了 {minutes} 分钟
    'memory.todayEmpty': string; // 今天还没开始，我一直在这儿等你
    'memory.todayDetail': string; // {count} 次播放 · 第 {days} 天相伴
    'memory.careLate': string; // 夜深了，音量调小一点，别吵到明天
    'memory.careLong': string; // 今天听得有点久，起来走两步，我等你回来
    'memory.careStreak': string; // 已经第 {days} 天，你还来，我都记得
    'memory.careFirst': string; // 第一天，慢慢来，歌单还很长
    'memory.careDefault': string; // 今天想听点什么？我陪你
    'memory.memories': string; // 翻一张回忆
    'memory.memoriesHint': string; // 点一下，可以再听一次那天的歌
    'memory.memoryEmpty': string; // 明天这里会出现今天的你
    'memory.memoryDaysAgo': string; // {days} 天前
    'memory.memoryMinutes': string; // 听了 {minutes} 分钟
    'memory.memoryTop': string; // 最常听是《{song}》
    'memory.memoryReplay': string; // 再听一次
    'memory.memoryPlayed': string; // 正在播放《{song}》
    'memory.moods': string; // 挑一种心情
    'memory.moodsHint': string; // 从你听过的歌里挑，不猜你的口味
    'memory.mood.revisit': string; // 陪我久一点的
    'memory.mood.revisitDesc': string; // 你花时间最多的十首
    'memory.mood.loop': string; // 循环到饱的
    'memory.mood.loopDesc': string; // 播放次数最高的十首
    'memory.mood.fresh': string; // 好久没听的
    'memory.mood.freshDesc': string; // 上次听已经是很久以前
    'memory.moodStart': string; // 已帮你排好这组歌
    'memory.moodEmpty': string; // 多听几首，这里就有得挑了
    'memory.milestone': string; // 下一枚徽章
    'memory.milestoneRemain': string; // 还差 {value} {unit}
    'memory.milestoneNone': string; // 徽章都点亮了，厉害
    'memory.unit.plays': string; // 次播放
    'memory.unit.songs': string; // 首歌
    'memory.unit.days': string; // 天
    'memory.unit.minutes': string; // 分钟
    'memory.unit.genres': string; // 种曲风
    'memory.todayLabel': string; // 今天
    'memory.todayTogether': string; // 相伴的日子
    'timeline.badgeUnlocked': string; // ✓ 已解锁
    'timeline.badgeLocked': string; // 尚未解锁
    'timeline.badgeTileA11y': string; // {name}徽章，{state}
    'timeline.badgeStateOn': string; // 已点亮
    'timeline.badgeStateOff': string; // 未点亮
    'timeline.badgeDialogHint': string; // {desc}（点击此处关闭）
    'timeline.shareCopied': string; // 复制后提示
    'timeline.bucket.late': string; // 凌晨
    'timeline.bucket.morning': string; // 清晨
    'timeline.bucket.am': string; // 上午
    'timeline.bucket.noon': string; // 午间
    'timeline.bucket.pm': string; // 下午
    'timeline.bucket.night': string; // 夜晚

    // 音乐洞察（数据层返回 key + 参数）
    'persona.unknownSong': string; // 未知歌名兜底
    'persona.title.explorer': string; // 音乐探索者
    'persona.desc.explorer': string; // 刚刚启程，每一次播放都是新大陆的发现。继续听，慢慢认识自己。
    'persona.title.thinker': string; // 深夜思考者
    'persona.desc.thinker': string; // 你在 {hour} 点听歌最多。夜深人静时，音乐是你最忠实的听众。
    'persona.title.looper': string; // 单曲循环家
    'persona.desc.looper': string; // 「{song}」被你循环了 {count} 次。认定一首就听到底，是纯粹的浪漫。
    'persona.title.waker': string; // 清晨唤醒师
    'persona.desc.waker': string; // 你是少见的早起听歌人，用旋律为每个清晨开机。
    'persona.title.monk': string; // 音乐修行者
    'persona.desc.monk': string; // 累计 {minutes} 分钟的陪伴，音乐早已成为你生活的一部分。
    'persona.title.curator': string; // 品味收藏家
    'persona.desc.curator': string; // 听过 {unique} 首不同的歌，你的歌单是一座小小的音乐博物馆。
    'persona.title.drifter': string; // 随性聆听家
    'persona.desc.drifter': string; // 你不设限、不挑时段，让音乐自然流过日常。这样的随性，也很动人。
    'badge.first.name': string; // 第一声
    'badge.first.desc': string; // 完成第一次播放
    'badge.hour.name': string; // 沉浸时刻
    'badge.hour.desc': string; // 累计收听满 3 小时
    'badge.tenhour.name': string; // 长情相伴
    'badge.tenhour.desc': string; // 累计收听满 30 小时
    'badge.collector.name': string; // 集曲达人
    'badge.collector.desc': string; // 听过 120 首不同的歌
    'badge.loop.name': string; // 循环之王
    'badge.loop.desc': string; // 单曲播放满 40 次
    'badge.streak7.name': string; // 半月之约
    'badge.streak7.desc': string; // 连续 14 天听歌
    'badge.nightowl.name': string; // 夜猫子
    'badge.nightowl.desc': string; // 凌晨听歌满 30 次
    'badge.earlybird.name': string; // 早起鸟
    'badge.earlybird.desc': string; // {hour} 点是你的黄金时段（需累计播放 30 次）
    'badge.taste.name': string; // 风格初现
    'badge.taste.desc': string; // 覆盖 3 个以上不同曲风
    'badge.hundred.name': string; // 百曲历练
    'badge.hundred.desc': string; // 播放满 300 次
    'insight.peak.title': string; // 黄金听歌时段
    'insight.peak.desc': string; // {count} 次播放都发生在这里
    'insight.loop.title': string; // 你的循环之王
    'insight.loop.desc': string; // 被播放了 {count} 次，是真爱没错了
    'insight.longest.title': string; // 陪伴最久的一首
    'insight.longest.desc': string; // 累计听了 {minutes} 分钟
    'insight.streak.title': string; // 最长连续记录
    'insight.streak.desc.strong': string; // 这份坚持，值得一个赞
    'insight.streak.desc.weak': string; // 再来几天就能点亮连续徽章
    'insight.avg.title': string; // 单次专注时长
    'insight.avg.desc': string; // 每次按下播放，你平均听这么久
    'insight.days.title': string; // 音乐陪伴日
    'insight.days.desc': string; // 有音乐走过的日子，都算数
    'timeline.hourPoint': string; // {hour} 点
    'timeline.minuteUnit': string; // {count} 分钟
    'timeline.week.sun': string; // 日
    'timeline.week.mon': string; // 一
    'timeline.week.tue': string; // 二
    'timeline.week.wed': string; // 三
    'timeline.week.thu': string; // 四
    'timeline.week.fri': string; // 五
    'timeline.week.sat': string; // 六
    'timeline.share.line1': string; // 我是「{title}」{emoji}
    'timeline.share.line2': string; // 已聆听 {minutes} 分钟、{count} 次播放
    'timeline.share.line3': string; // 最爱的单曲是《{song}》
    'timeline.share.sign': string; // —— 我的音乐时光机

    // 首页与精选榜单
    'home.refreshing': string; // 正在刷新音乐数据…
    'home.noSourceTitle': string;
    'home.noSourceDesc': string;
    'home.installSource': string;
    'home.treasureTitle': string; // 宝藏歌单 · 为你推荐
    'home.allWithArrow': string; // 全部 ›
    'home.recommendNoPlugin': string; // 安装音乐源插件后，这里会展示推荐的歌单
    'home.recommendLoading': string; // 正在加载推荐歌单…
    'home.recommendEmpty': string; // 暂无推荐歌单，下拉刷新重试
    'home.rankTitle': string;
    'home.albumTitle': string;
    'home.mvTitle': string; // 音乐排行 · 独属于你
    'home.rankItemFallback': string; // 排行榜
    'home.rankNoPlugin': string; // 安装音乐源插件后，这里会展示热门排行榜
    'home.rankLoading': string; // 正在加载排行榜…
    'home.rankEmpty': string; // 暂无排行榜，下拉刷新重试
    'featured.alias.trending': string; // 一路狂飙
    'featured.alias.new': string; // 今日尝鲜
    'featured.alias.hot': string; // 大家都在听
    'featured.fullTitle': string; // 完整榜单
    'featured.daily': string; // 每日更新
    'featured.more': string; // 完整榜单 ›
    'featured.viewA11y': string; // 查看{title}
    'featured.rankingLoading': string; // 正在挑选好歌…
    'featured.empty': string; // 暂无歌曲

    // 歌词设置与插件提示
    'plugin.unknownError': string; // 未知错误
    'plugin.itemFallback': string; // 插件
    'plugin.failFallback': string; // 失败
    'plugin.installFailed': string; // 插件安装失败：\n{reasons}
    'plugin.listLine': string; // {name}：{message}

    'about.version': string;
    'about.title': string;
    'about.upstreamTitle': string; // 上游项目
    'about.upstreamBody': string; // 上游说明
    'about.intro': string;
    'about.licensePrefix': string;
    'about.licenseName': string;
    'about.licenseSuffix': string;
    'about.licenseItem1': string;
    'about.licenseItem2': string;
    'about.licenseItem3': string;
    'about.pluginPrefix': string;
    'about.pluginBold': string;
    'about.pluginSuffix': string;
    'about.noContent': string;

    'banner.subtitle.dawn': string;
    'banner.subtitle.morning': string;
    'banner.subtitle.noon': string;
    'banner.subtitle.afternoon': string;
    'banner.subtitle.dusk': string;
    'banner.subtitle.night': string;
    'banner.title': string;
    'banner.cta': string;
    'banner.picking': string;
    'banner.empty': string;
    'banner.unknownArtist': string;
    'banner.a11y': string;

    'error.loading': string;
    'error.deviceInfo': string;
    'error.appVersion': string;
    'error.systemVersion': string;
    'error.deviceModel': string;
    'error.title': string;
    'errorLog.title': string;
    'sessionLog.hint': string;
    'sessionLog.export': string;
    'sessionLog.exported': string;
    'sessionLog.exportFailed': string;
    'sessionLog.copied': string;
    'sessionLog.clear': string;
    'sessionLog.copy': string;
    'sessionLog.copyFailed': string;
    'sessionLog.empty': string;
    'sessionLog.tag.app': string;
    'sessionLog.tag.player': string;
    'sessionLog.tag.playlist': string;
    'sessionLog.tag.config': string;
    'sessionLog.tag.ui': string;
    'sessionLog.tag.error': string;
    'errorLog.empty': string;
    'errorLog.clear': string;
    'errorLog.clearConfirm': string;
    'errorLog.copy': string;
    'errorLog.copied': string;
    'errorLog.source.render': string;
    'errorLog.source.uncaught': string;
    'errorLog.source.localData': string;
    'errorLog.repeat': string;
    'error.details': string;
    'error.unknown': string;
    'error.componentStack': string;
    'error.feedback': string;
    'feedback.playback.sourceUnavailable': string;
    'feedback.playback.sourceSkipped': string;
    'feedback.playback.hint.network': string;
    'feedback.playback.hint.copyright': string;
    'feedback.playback.hint.vipOnly': string;
    'feedback.playback.hint.notFound': string;
    'feedback.playback.hint.region': string;
    'settingGroup.play': string;
    'settingGroup.source': string;
    'settingGroup.appearance': string;
    'settingGroup.diagnostics': string;
    'settingGroup.about': string;
    'feedback.playback.hint.login': string;
    'feedback.playback.hint.source': string;
    'feedback.playback.hint.plugin': string;
    'feedback.playback.hint.app': string;
    'feedback.loadFailed': string; // 加载失败
    'feedback.playback.invalidItem': string; // 无法播放此歌曲
    'markdown.clickToShowImage': string; // 点击查看图片
    'playbackNotification.favorite': string; // 收藏
    'playbackNotification.unfavorite': string; // 取消收藏
    'playbackNotification.showLyricCard': string; // 开启桌面歌词卡
    'playbackNotification.hideLyricCard': string; // 关闭桌面歌词卡
    'playbackNotification.unlockLyricCard': string; // 解锁桌面歌词卡
    'floatingLyricOverlay.textColor': string; // 颜色
    'floatingLyricOverlay.fontSize': string; // 字号
    'floatingLyricOverlay.lockedHint': string; // 锁定提示
    'floatingLyricOverlay.a11y.openApp': string; // 无障碍：打开应用
    'floatingLyricOverlay.a11y.close': string; // 无障碍：关闭悬浮歌词
    'floatingLyricOverlay.a11y.lock': string; // 无障碍：锁定歌词卡
    'floatingLyricOverlay.a11y.settings': string; // 无障碍：悬浮歌词设置
    'floatingLyricOverlay.a11y.play': string; // 无障碍：播放
    'floatingLyricOverlay.a11y.pause': string; // 无障碍：暂停
    'floatingLyricOverlay.a11y.previous': string; // 无障碍：上一首
    'floatingLyricOverlay.a11y.next': string; // 无障碍：下一首
    'floatingLyricOverlay.a11y.fontSmaller': string; // 无障碍：减小字号
    'floatingLyricOverlay.a11y.fontLarger': string; // 无障碍：增大字号
    'floatingLyricPermissionDialog.title': string; // 悬浮窗权限弹窗标题
    'floatingLyricPermissionDialog.message': string; // 悬浮窗权限弹窗说明
    'floatingLyricPermissionDialog.confirm': string; // 去设置
    'floatingLyricPermissionDialog.backgroundHint': string; // 后台重试提示
    'floatingLyricPermissionDialog.openSettingsFailed': string; // 打开设置失败
    'localMusic.openFileFailed': string; // 无法打开这个文件
    'error.issuesLabel': string;
    'error.issuesLocal': string; // 反馈日志说明
    'error.issuesHint': string;
    'nav.discover': string;
    'nav.search': string;
    'nav.refresh': string;
    'nav.greeting.late': string;
    'nav.greeting.morning': string;
    'nav.greeting.noon': string;
    'nav.greeting.afternoon': string;
    'nav.greeting.evening': string;
    'musicBar.loading': string;
    'musicBar.retryFailed': string;
    'musicBar.playPause': string;
    'musicBar.playlist': string;
    'musicList.locateCurrent': string; // 定位到正在播放
    'surprise.title': string;
    'surprise.sub': string;
    'surprise.playAll': string;
    'surprise.refresh': string;
    'surprise.noPlugin': string;
    'surprise.empty': string;
    'surprise.a11ySong': string;
    'platform.netease': string;
    'platform.qq': string;
    'platform.kugou': string;
    'platform.kuwo': string;
    'platform.migu': string;
    'platform.bilibili': string;
    'topList.refreshing': string;
    'source.collapseA11y': string;
    'source.expandA11y': string;
    'source.unknown': string;
    'source.current': string;

    'common.back': string;
    'app.exitConfirm': string;
    'onboarding.title': string;
    'onboarding.subtitle': string;
    'onboarding.storage.title': string;
    'onboarding.storage.desc': string;
    'onboarding.notification.title': string;
    'onboarding.notification.desc': string;
    'onboarding.battery.title': string;
    'onboarding.battery.desc': string;
    'onboarding.overlay.title': string;
    'onboarding.overlay.desc': string;
    'onboarding.granted': string;
    'onboarding.grantedShort': string;
    'onboarding.enable': string;
    'onboarding.enableAll': string;
    'onboarding.enableMissing': string;
    'onboarding.later': string;
    'onboarding.note': string;
    'gate.later': string;
    'gate.battery.title': string;
    'gate.battery.desc': string;
    'gate.battery.action': string;
    'gate.notification.title': string;
    'gate.notification.desc': string;
    'gate.notification.action': string;
    'gate.plugin.title': string;
    'gate.plugin.desc': string;
    'gate.plugin.action': string;
    'gate.storage.title': string;
    'gate.storage.desc': string;
    'gate.storage.action': string;
    'gate.overlay.title': string;
    'gate.overlay.desc': string;
    'gate.overlay.action': string;
    'gate.cellular.title': string;
    'gate.cellular.desc': string;
    'gate.cellular.action': string;
    'player.sourceFrom': string;
    'player.sourceSwapped': string;
    'player.nowPlaying': string;
    'player.a11y.collapse': string;
    'player.a11y.quality': string;
    'player.a11y.coverToggle': string;
    'search.timeout': string;
    'search.empty': string;
    'search.fail': string;

    'desktopLyric.noCurrentSong': string;

    'sheet.title': string;
    'sheet.count': string;
    'sheet.noSongs': string;
    'sheet.expandDesc': string;
    'sheet.collapseDesc': string;
    'sheet.expand': string;
    'sheet.collapse': string;
    'sheet.untitled': string;
    'mv.loading': string;
    'mv.error': string;
    'mv.retry': string;
    'mv.otherVersions': string;
    'mv.notFound': string;
    'mv.comments': string;
    'mv.hideComments': string;
    'mv.hudVolume': string;
    'mv.hudBrightness': string;
    'mv.hudSpeed': string;
    'mv.notFoundHint': string;
    'mv.fullscreen': string;
    'mv.exitFullscreen': string;
    'mv.commentsUnsupported': string;
    'newAlbum.empty': string;
    'posterLyric.title': string;
    'posterLyric.confirm': string;
    'posterLyric.selected': string;
    'posterLyric.max': string;
    'posterLyric.empty': string;
    'posterImage.title': string;
    'posterImage.loading': string;
    'posterImage.empty': string;
    'posterImage.needSong': string;
    'posterImage.kind.photo': string;
    'posterImage.kind.avatar': string;
    'posterImage.kind.album': string;
    'poster2.layout': string;
    'poster2.vertical': string;
    'poster2.horizontal': string;
    'poster2.background': string;
    'poster2.clear': string;
    'poster2.bgOpacity': string;
    'poster2.nextImage': string;
    'poster2.pickImage': string;
    'poster2.pickLyric': string;
    'poster2.font': string;
    'poster2.fontSystem': string;
    'poster2.fontSerif': string;
    'poster2.fontMono': string;
    'poster2.fontSize': string;
    'poster2.textOpacity': string;
    'poster2.effect': string;
    'poster2.effect.none': string;
    'poster2.effect.shadow': string;
    'poster2.effect.outline': string;
    'poster2.effect.glow': string;
    'poster2.mask': string;
    'mySheets.title': string;
    'mySheets.empty': string;
    'starredSheets.title': string;
    'starredSheets.empty': string;
    'tab.discover': string;
    'tab.mine': string;
    'tab.openPlayer': string;
    'common.unknownArtist': string;
    'common.unknownAlbum': string;
    'common.local': string;
    'repeat.queue': string;
    'repeat.single': string;
    'repeat.shuffle': string;

    'pluginSetting.subscribe.add': string;
    'pluginSetting.subscribe.urlPlaceholder': string;

    'recommendSheet.refreshing': string;

    // 曲风
    'genre.guofeng': string; // 国风
    'genre.pop': string; // 流行
    'genre.rock': string; // 摇滚
    'genre.folk': string; // 民谣
    'genre.electronic': string; // 电子
    'genre.rap': string; // 说唱
    'genre.jazz': string; // 爵士
    'genre.classical': string; // 古典
    'genre.light': string; // 轻音乐
    'genre.rnb': string; // R&B
    'genre.acg': string; // 二次元
    'genre.healing': string; // 治愈
    'genre.country': string; // 乡村
    'genre.latin': string; // 拉丁
    'genre.world': string; // 世界音乐
    'genre.indie': string; // 独立音乐
    'genre.motivational': string; // 励志
    'genre.melancholy': string; // 伤感
    'genre.sweet': string; // 甜蜜
    'genre.desc.guofeng': string; // 国风 DNA 动了，单曲循环到上头
    'genre.desc.pop': string; // 流行的味道，越听越上头
    'genre.desc.rock': string; // 音量调大，让摇滚点燃此刻
    'genre.desc.folk': string; // 一把吉他一首歌，慢时光
    'genre.desc.electronic': string; // 节拍上头，电子让我满血复活
    'genre.desc.rap': string; // 节奏在线，说唱专场安排上
    'genre.desc.jazz': string; // 微醺时刻，交给爵士
    'genre.desc.classical': string; // 安静下来，听一首古典
    'genre.desc.light': string; // 纯音乐与轻音乐，给耳朵放个假
    'genre.desc.rnb': string; // 丝滑转音，R&B 刚刚好
    'genre.desc.healing': string; // 累了就听点治愈的歌
    'genre.desc.acg': string; // 二次元的快乐，ACG 懂
    'genre.desc.country': string; // 推开窗，听一阵乡村的风
    'genre.desc.latin': string; // 跟着拉丁节奏摇摆起来
    'genre.desc.world': string; // 足不出户，听见世界

    // 播放模式相关
    'repeatMode.SHUFFLE': string; // 随机播放
    'repeatMode.QUEUE': string; // 列表循环
    'repeatMode.SINGLE': string; // 单曲循环

    // 酷狗概念版扩展包
    'kugouLite.title': string;
    'privacy.title': string;
    'privacy.storedTitle': string;
    'privacy.itemLogin': string;
    'privacy.itemLoginOn': string;
    'privacy.itemLoginOff': string;
    'privacy.itemPlaylist': string;
    'privacy.itemPlaylistDesc': string;
    'privacy.itemLog': string;
    'privacy.itemLogDesc': string;
    'privacy.neverStored': string;
    'privacy.permissionTitle': string;
    'privacy.permissionBody': string;
    'privacy.clearTitle': string;
    'privacy.clearLogin': string;
    'privacy.clearLoginHint': string;
    'privacy.clearAll': string;
    'privacy.clearAllHint': string;
    'privacy.clearHint': string;
    'privacy.cleared': string;

    'human.title': string;
    'human.hint': string;
    'human.pass': string;
    'human.fail': string;
    'human.cancel': string;

    'legal.title': string;
    'legal.subtitle': string;
    'legal.sectionDataTitle': string;
    'legal.sectionData': string;
    'legal.sectionPermissionTitle': string;
    'legal.sectionPermission': string;
    'legal.sectionSensitiveTitle': string;
    'legal.sectionSensitive': string;
    'legal.sectionSourceTitle': string;
    'legal.sectionSource': string;
    'legal.sectionRiskTitle': string;
    'legal.sectionRisk': string;
    'legal.notice': string;
    'legal.agreeCheck': string;
    'legal.refuse': string;
    'legal.agree': string;

    'kugouLite.wxTitle': string;
    'kugouLite.wxStart': string;
    'kugouLite.wxRefresh': string;
    'kugouLite.wxScan': string;
    'kugouLite.wxConfirm': string;
    'kugouLite.wxExpired': string;
    'kugouLite.expiredHint': string;
    'kugouLite.expiringHint': string;
    'kugouLite.notLoggedIn': string;
    'kugouLite.loggedIn': string;
    'kugouLite.badgeOk': string;
    'kugouLite.badgeIdle': string;
    'kugouLite.vipLine': string;
    'kugouLite.vipUnknown': string;
    'kugouLite.lastCheckIn': string;
    'kugouLite.checkIn': string;
    'kugouLite.checkInDone': string;
    'kugouLite.checkInFail': string;
    'kugouLite.logout': string;
    'kugouLite.logoutDone': string;
    'kugouLite.qrTitle': string;
    'kugouLite.qrStart': string;
    'kugouLite.qrRefresh': string;
    'kugouLite.qrScan': string;
    'kugouLite.qrConfirm': string;
    'kugouLite.qrExpired': string;
    'kugouLite.cancel': string;
    'kugouLite.smsTitle': string;
    'kugouLite.mobilePlaceholder': string;
    'kugouLite.codePlaceholder': string;
    'kugouLite.sendCode': string;
    'kugouLite.resend': string;
    'kugouLite.resendIn': string;
    'kugouLite.smsLogin': string;
    'kugouLite.loginSuccess': string;
    'kugouLite.selfCheckFail': string;
    'kugouLite.mobileInvalid': string;
    'kugouLite.codeEmpty': string;
    'kugouLite.codeSent': string;
    'kugouLite.footer': string;
    'kugouExt.title': string;
    'kugouExt.name': string;
    'kugouExt.desc': string;
    'kugouExt.install': string;
    'kugouExt.reinstall': string;
    'kugouExt.uninstall': string;
    'kugouExt.installed': string;
    'kugouExt.notInstalled': string;
    'kugouExt.account': string;
    'kugouExt.accountDesc': string;
    'setting.extensions': string;
    'setting.kugouAccount': string;
}

// 语言接口定义
export interface ILanguage {
    locale: string; // 语言代码
    name: string; // 语言名称
    languageData: ILanguageData; // 语言数据
}
