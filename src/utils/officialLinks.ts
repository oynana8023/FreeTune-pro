/**
 * 本应用自有地址：全部是编译期常量，不来自用户输入或插件
 * 「关于」页与其浮层共用，故落在叶子层而非页面私有
 */
export const officialLinks = {
    /** 代码仓库首页 */
    repository: 'https://gitee.com/star_en/free-tune-player',
    /** Issue 区：报问题的去处 */
    issues: 'https://gitee.com/star_en/free-tune-player/issues',
    /** 开源协议全文（以仓库副本为准） */
    license: 'https://gitee.com/star_en/free-tune-player/blob/main/LICENSE',
} as const;
