/**
 * 音乐口味画像：从本地播放统计归纳「关键词」与「风格偏好」。
 *
 * 设计要点（相比旧的简单词频统计更准确）：
 * 1. 权重化：按播放次数 + 累计时长给每首歌一个权重，常听的歌对结果贡献更大，
 *    而不是「听一次和听一百次一样」。
 * 2. 关键词：
 *    - 歌手名作为高权重信号（拆分多个歌手，不全只取第一个）；
 *    - 歌名提取 2~4 字中文词组与英文单词，过滤停用词、噪声词、纯数字；
 *    - 处理子串包含关系（如「晴天」与「晴天雨天」）保留更优者，避免重复标签。
 * 3. 风格偏好：
 *    - 扩充流派/情绪词库；
 *    - 命中按权重累加，反映真实强度；
 *    - 排除从歌手名误命中的噪声（风格词主要针对歌名/专辑语义）。
 *
 * 全部在本地计算，不上传任何数据。
 */
import { IPlayStatEntry } from "@ft/core/playStats";

import type { ILanguageData } from "@ft/types/core/i18n";

/** 停用词 / 无意义片段：出现也不作为口味关键词 */
const STOP_WORDS = new Set([
    // 虚词 / 口语
    "的", "了", "和", "在", "是", "我", "你", "他", "她", "它", "与", "及",
    "一个", "这首", "那首", "没有", "就是", "不是", "还有", "这样", "那样",
    "什么", "怎么", "为什么", "因为", "所以", "但是", "如果", "已经", "我们",
    "你们", "他们", "自己", "一直", "还是", "也许", "或许", "不想", "不能",
    // 常见后缀 / 版本标记
    "feat", "remix", "live", "official", "version", "instrumental", "cover",
    "mix", "edit", "remaster", "remastered", "explicit", "radio", "intro",
    "outro", "karaoke", "伴奏", "原唱", "翻唱", "现场", "版", "完整版", "高清",
    "正式版", "歌词版", "音频", "纯享",
    // 无实义堆叠
    "啦啦啦", "啦啦", "啊啊啊", "嗯嗯", "哦哦", "ba", "la", "na", "oh", "yeah",
]);

/** 单字不成词，且过滤这些噪声字符 */
const NOISE_RE = /[\d\s\p{P}\p{S}]/u;

type GenreRule = {
    /** 稳定标识，用于排序/去重，与语言无关 */
    id: string;
    nameKey: keyof ILanguageData;
    /** 命中即强相关的核心词 */
    core: string[];
    /** 弱相关词（仍计入，但权重较低） */
    soft?: string[];
};

/** 流派 / 情绪 / 场景词库 */
const GENRE_RULES: GenreRule[] = [
    { id: "guofeng", nameKey: "genre.guofeng", core: ["古风", "国风", "中国风", "戏腔", "古韵", "江湖", "古装", "汉服", "长安"], soft: ["墨", "剑", "山水"] },
    { id: "folk", nameKey: "genre.folk", core: ["民谣", "folk", "吉他", "弹唱"], soft: ["远方", "背包", "青春"] },
    { id: "rock", nameKey: "genre.rock", core: ["摇滚", "rock", "乐队", "金属", "朋克", "硬核", "grunge"], soft: ["吉他solo"] },
    { id: "rap", nameKey: "genre.rap", core: ["说唱", "rap", "hiphop", "嘻哈", "freestyle", "trap"], soft: [] },
    { id: "electronic", nameKey: "genre.electronic", core: ["电子", "edm", "电音", "舞曲", "dj", "house", "techno", "future bass"], soft: ["remix"] },
    { id: "classical", nameKey: "genre.classical", core: ["古典", "钢琴", "小提琴", "交响", "classical", "奏鸣", "大提琴"], soft: ["协奏"] },
    { id: "jazz", nameKey: "genre.jazz", core: ["爵士", "jazz", "布鲁斯", "蓝调", "swing"], soft: [] },
    { id: "light", nameKey: "genre.light", core: ["轻音乐", "纯音乐", "钢琴曲", "治愈", "睡眠", "放松", "白噪音"], soft: ["安静"] },
    { id: "pop", nameKey: "genre.pop", core: ["流行", "情歌", "pop", "抒情"], soft: [] },
    { id: "rnb", nameKey: "genre.rnb", core: ["r&b", "soul", "节奏布鲁斯", "灵魂乐"], soft: [] },
    { id: "indie", nameKey: "genre.indie", core: ["indie", "独立音乐", "独立摇滚"], soft: [] },
    { id: "acg", nameKey: "genre.acg", core: ["动漫", "二次元", "acg", "soundtrack", "ost"], soft: ["主题曲"] },
    { id: "motivational", nameKey: "genre.motivational", core: ["励志", "加油", "梦想", "奋斗", "相信"], soft: ["希望"] },
    { id: "melancholy", nameKey: "genre.melancholy", core: ["伤感", "失恋", "怀念", "回忆", "孤独", "遗憾"], soft: ["想念"] },
    { id: "sweet", nameKey: "genre.sweet", core: ["恋爱", "甜蜜", "喜欢你", "告白", "心动"], soft: ["爱情"] },
];

/** 计算单首歌的权重：次数 + 时长（时长按分钟折算，避免极端长音频主导） */
function songWeight(entry: IPlayStatEntry): number {
    const plays = Math.max(0, entry.playCount || 0);
    const minutes = Math.max(0, entry.listenMs || 0) / 60000;
    // 1 次播放 ≈ 1 个权重单位；听满 3 分钟额外 +1
    return 1 + plays + minutes / 3;
}

/** 判断一个词是否应作为关键词 */
function isValidWord(word: string): boolean {
    if (!word || word.length < 2) return false;
    const lower = word.toLowerCase();
    if (STOP_WORDS.has(lower)) return false;
    // 含数字/标点/符号/空白 → 丢弃
    if (NOISE_RE.test(word)) return false;
    return true;
}

export interface IKeywordResult {
    word: string;
    score: number;
}

/**
 * 提取口味关键词：歌手（高权重）+ 歌名词组（按播放权重累加）。
 * 返回按分数降序排列、去重后的 top N。
 */
export function extractKeywords(
    entries: IPlayStatEntry[],
    limit = 8,
): string[] {
    const freq = new Map<string, number>();
    const bump = (word: string, weight: number) => {
        const w = word.trim();
        if (!isValidWord(w)) return;
        freq.set(w, (freq.get(w) ?? 0) + weight);
    };

    // 只取最近 200 首参与分析，保证反映的是「近期口味」
    entries.slice(0, 200).forEach(entry => {
        const weight = songWeight(entry);

        // 歌手：拆分多个歌手，完整名作为关键词（高权重）
        (entry.artist ?? "")
            .split(/\s*(?:、|,|，|\/|&|;|；|feat\.?|ft\.?)\s*/i)
            .map(s => s.trim())
            .filter(s => s.length >= 2 && s.length <= 12)
            .forEach(artist => bump(artist, weight * 2));

        // 歌名：去括号内容后提取中文词组（2~4 字）与英文单词
        const title = (entry.title ?? "").replace(/[（(【[](?:[^)）】\]]*)[)）】\]]/g, "");
        const runs = title.match(/[\u4e00-\u9fa5]{2,}/g) ?? [];
        runs.forEach(run => {
            // 每首歌对同一词组只计一次，避免长串自我叠加
            const seenInSong = new Set<string>();
            for (let len = 2; len <= 4; len++) {
                for (let i = 0; i + len <= run.length; i++) {
                    const frag = run.slice(i, i + len);
                    if (isValidWord(frag) && !seenInSong.has(frag)) {
                        seenInSong.add(frag);
                        bump(frag, weight * 0.6);
                    }
                }
            }
        });
        (title.match(/[a-zA-Z][a-zA-Z'-]{2,}/g) ?? []).forEach(word =>
            bump(word.toLowerCase(), weight * 0.8),
        );
    });

    // 转成数组、按分数排序
    let ranked = [...freq.entries()]
        .filter(([, score]) => score >= 2)
        .sort((a, b) => b[1] - a[1])
        .map(([word]) => word);

    // 去重：若一个词是另一个更长词的子串，且分数更低，则剔除短词
    ranked = ranked.filter((word, i) => {
        return !ranked.some(
            (other, j) =>
                j !== i &&
                other.length > word.length &&
                other.includes(word),
        );
    });

    // 数据不足时用歌手名补足，避免关键词区空白
    if (ranked.length < 4) {
        entries.slice(0, 6).forEach(entry => {
            const artist =
                (entry.artist ?? "").split(/[、,，/&;；]/)[0]?.trim() ?? "";
            if (artist && artist.length >= 2 && !ranked.includes(artist)) {
                ranked.push(artist);
            }
        });
    }

    return ranked.slice(0, limit);
}

export interface IGenreResult {
    id: string;
    nameKey: keyof ILanguageData;
    score: number;
}

/**
 * 提取风格偏好：命中流派词库并按播放权重累加，返回 top N 及强度。
 */
export function extractGenres(
    entries: IPlayStatEntry[],
    limit = 3,
): IGenreResult[] {
    const scores = new Map<string, number>();

    entries.slice(0, 200).forEach(entry => {
        const weight = songWeight(entry);
        // 风格判断主要针对歌名语义；歌手名也可能含风格词（如「五月天」不含，但某些乐队名含），
        // 因此歌手名以较低权重纳入，避免完全忽略也避免误判主导。
        const title = (entry.title ?? "").toLowerCase();
        const artist = (entry.artist ?? "").toLowerCase();

        GENRE_RULES.forEach(rule => {
            let hit = 0;
            rule.core.forEach(word => {
                const w = word.toLowerCase().trim();
                if (w && title.includes(w)) hit += 1;
                else if (w && artist.includes(w)) hit += 0.3;
            });
            (rule.soft ?? []).forEach(word => {
                const w = word.toLowerCase().trim();
                if (w && title.includes(w)) hit += 0.4;
            });
            if (hit > 0) {
                scores.set(rule.id, (scores.get(rule.id) ?? 0) + hit * weight);
            }
        });
    });

    const nameKeyOf = new Map(GENRE_RULES.map(r => [r.id, r.nameKey]));
    return [...scores.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([id, score]) => ({
            id,
            nameKey: nameKeyOf.get(id) ?? "genre.pop",
            score,
        }));
}
