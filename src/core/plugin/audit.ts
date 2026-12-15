/**
 * 插件协议体检（安装后、账号页打开时都会用）
 *
 * 真机上的错案：插件写了 `loginQrCreate` 却漏了 `loginQrPoll`，App 侧只看到
 * 「这个插件没有登录能力」，用户以为没装插件；也有的插件声明了 MV 却只实现了一半，
 * 点进去直接白屏。协议是「声明即启用」，那声明与实现不符就该在安装那一步说出来，
 * 而不是等用户点到某个按钮才发现。
 *
 * 这里只做**检查**，不做拦截：能装的照装，缺口以可读文案随安装结果一起返回。
 */

export interface IProtocolIssue {
    /** 机器可读的缺口标识（日志/埋点用） */
    code:
        | "login-qr-incomplete"
        | "login-wx-incomplete"
        | "mv-incomplete"
        | "rank-incomplete"
        | "playlist-tags-incomplete"
        | "no-play"
        | "no-search";
    /** 给用户看的一句话 */
    message: string;
}

/**
 * 能力存在性：优先看插件声明的 supportedMethods。
 * methods 上的扩展包装器**恒存在**（未实现时返 null），所以 typeof 只能当兜底，
 * 否则「装了什么插件都显示有登录」和「装了插件却说没登录」两种错会轮流出现。
 */
const has = (
    methods: Record<string, unknown> | undefined,
    name: string,
    supported?: ReadonlySet<string>,
): boolean =>
    supported ? supported.has(name) : typeof methods?.[name] === "function";

/** 登录四方法成对检查：只有创建没有轮询，扫码永远等不到结果 */
export function auditLogin(
    methods: Record<string, unknown> | undefined,
    supported?: ReadonlySet<string>,
): IProtocolIssue[] {
    const issues: IProtocolIssue[] = [];
    const qrCreate = has(methods, "loginQrCreate", supported);
    const qrPoll = has(methods, "loginQrPoll", supported);
    if (qrCreate !== qrPoll) {
        issues.push({
            code: "login-qr-incomplete",
            message: qrCreate
                ? "扫码登录不完整：有 loginQrCreate 但缺 loginQrPoll，扫码后无法确认登录"
                : "扫码登录不完整：有 loginQrPoll 但缺 loginQrCreate，取不到二维码",
        });
    }
    const wxCreate = has(methods, "loginWxCreate", supported);
    const wxPoll = has(methods, "loginWxPoll", supported);
    const wxLogin = has(methods, "loginByWx", supported);
    if ((wxCreate || wxPoll) && !(wxCreate && wxPoll && wxLogin)) {
        issues.push({
            code: "login-wx-incomplete",
            message: "微信登录不完整：loginWxCreate / loginWxPoll / loginByWx 必须三者齐全",
        });
    }
    return issues;
}

/**
 * 全量体检：返回按严重度排序的缺口。
 * `supportedMethods` 只用来判断「声明了没有」，具体名字仍按方法表查。
 */
export function auditPluginMethods(
    methods: Record<string, unknown> | undefined,
    supported?: ReadonlySet<string>,
): IProtocolIssue[] {
    const issues: IProtocolIssue[] = [...auditLogin(methods, supported)];

    // MV：只有列表没有取址 → 列表点进去必然播不了
    const mvList = has(methods, "getMusicMVs", supported);
    const mvUrl = has(methods, "getVideoUrl", supported);
    if (mvList !== mvUrl) {
        issues.push({
            code: "mv-incomplete",
            message: mvList
                ? "MV 不完整：有 getMusicMVs 但缺 getVideoUrl，MV 列表点进去没有播放地址"
                : "MV 不完整：有 getVideoUrl 但缺 getMusicMVs，界面上不会出现 MV 入口",
        });
    }

    // 榜单 / 推荐歌单：分组与详情成对
    const rankList = has(methods, "getTopLists", supported);
    const rankDetail = has(methods, "getTopListDetail", supported);
    if (rankList !== rankDetail) {
        issues.push({
            code: "rank-incomplete",
            message: rankList
                ? "榜单不完整：有 getTopLists 但缺 getTopListDetail，榜单点进去是空列表"
                : "榜单不完整：有 getTopListDetail 但缺 getTopLists，首页不会出现榜单入口",
        });
    }
    const tagList =
        has(methods, "getRecommendPlaylistTags", supported) ||
        has(methods, "getRecommendSheetTags", supported);
    const byTag =
        has(methods, "getRecommendPlaylistsByTag", supported) ||
        has(methods, "getRecommendSheetsByTag", supported);
    if (tagList !== byTag) {
        issues.push({
            code: "playlist-tags-incomplete",
            message: tagList
                ? "推荐歌单不完整：有标签接口但缺按标签取歌单，标签页会空"
                : "推荐歌单不完整：有按标签取歌单但缺标签接口，入口不会出现",
        });
    }

    // 最小的两条：不声明也提醒，否则这个源装进来只能看不能放
    if (!has(methods, "getMediaSource", supported)) {
        issues.push({
            code: "no-play",
            message: "这个插件没有 getMediaSource：只能浏览，不能作为播放源",
        });
    }
    if (!has(methods, "search", supported)) {
        issues.push({
            code: "no-search",
            message: "这个插件没有 search：搜索页不会出现它",
        });
    }
    return issues;
}

/** 安装结果里怎么展示：最多三条，避免 Toast 过长 */
export function protocolIssueText(issues: IProtocolIssue[]): string {
    const list = issues.slice(0, 3).map(issue => issue.message);
    const more = issues.length > 3 ? `（另有 ${issues.length - 3} 项）` : "";
    return list.join("；") + more;
}
