import { localDateKey } from "@ft/core/playStats";
import {
    computeCareLine,
    computeMemories,
    computeTodayMoment,
    memoryTrack,
    pickMoodTracks,
} from "@ft/utils/musicMemory";

import type { IPlayStatsData } from "@ft/core/playStats";

const DAY = 24 * 60 * 60 * 1000;

function emptyStats(): IPlayStatsData {
    return {
        totalListenMs: 0,
        totalPlayCount: 0,
        uniqueTrackCount: 0,
        playedTrackKeys: [],
        entries: [],
        hourCounts: new Array(24).fill(0),
        dailyStats: {},
        firstPlayedAt: 0,
        lastPlayedAt: 0,
    };
}

function dayKey(offset: number): string {
    return localDateKey(Date.now() - offset * DAY);
}

function entry(
    title: string,
    overrides: Partial<IPlayStatsData["entries"][number]> = {},
): IPlayStatsData["entries"][number] {
    return {
        key: `kugou-lite@${title}`,
        platform: "kugou-lite",
        id: title,
        title,
        artist: "歌手",
        playCount: 1,
        listenMs: 60_000,
        lastPlayedAt: Date.now(),
        ...overrides,
    };
}

describe("computeTodayMoment", () => {
    it("只统计今天，并把相伴天数算成有记录的天数", () => {
        const stats = emptyStats();
        stats.dailyStats[dayKey(0)] = { listenMs: 90_000, playCount: 2 } as any;
        stats.dailyStats[dayKey(1)] = { listenMs: 3_600_000, playCount: 1 } as any;
        const today = computeTodayMoment(stats);
        expect(today.minutes).toBe(1);
        expect(today.playCount).toBe(2);
        expect(today.daysTogether).toBe(2);
        expect(today.startedToday).toBe(true);
    });

    it("今天没有记录时不算开始过", () => {
        const stats = emptyStats();
        stats.dailyStats[dayKey(2)] = { listenMs: 60_000, playCount: 1 } as any;
        expect(computeTodayMoment(stats).startedToday).toBe(false);
    });
});

describe("computeMemories", () => {
    it("排除今天，按距今从近到远，并带上那天最常听的歌", () => {
        const stats = emptyStats();
        stats.dailyStats[dayKey(0)] = { listenMs: 60_000, playCount: 1 } as any;
        stats.dailyStats[dayKey(1)] = {
            listenMs: 600_000,
            playCount: 3,
            topKey: "kugou-lite@过火",
            topTitle: "过火",
            topArtist: "张信哲",
            topCount: 2,
        } as any;
        stats.dailyStats[dayKey(5)] = { listenMs: 120_000, playCount: 1 } as any;
        const list = computeMemories(stats);
        expect(list.map(item => item.daysAgo)).toEqual([1, 5]);
        expect(list[0]?.topTitle).toBe("过火");
        expect(list[0]?.minutes).toBe(10);
    });

    it("没有历史时返回空数组", () => {
        expect(computeMemories(emptyStats())).toEqual([]);
    });
});

describe("computeCareLine", () => {
    const today = { minutes: 0, playCount: 0, daysTogether: 1, startedToday: false };

    it("深夜优先提醒音量", () => {
        const at = new Date();
        at.setHours(1, 0, 0, 0);
        expect(computeCareLine(emptyStats(), 0, today, at.getTime()).key).toBe(
            "memory.careLate",
        );
    });

    it("连续 3 天以上会被记住", () => {
        const at = new Date();
        at.setHours(15, 0, 0, 0);
        expect(computeCareLine(emptyStats(), 4, today, at.getTime()).key).toBe(
            "memory.careStreak",
        );
    });

    it("第一天且还没听，给一句慢慢来", () => {
        const at = new Date();
        at.setHours(15, 0, 0, 0);
        expect(computeCareLine(emptyStats(), 0, today, at.getTime()).key).toBe(
            "memory.careFirst",
        );
    });
});

describe("pickMoodTracks", () => {
    const stats = emptyStats();
    stats.entries = [
        entry("久听", { listenMs: 500_000, playCount: 2, lastPlayedAt: Date.now() }),
        entry("多放", { listenMs: 100_000, playCount: 30, lastPlayedAt: Date.now() }),
        entry("很久没听", {
            listenMs: 60_000,
            playCount: 1,
            lastPlayedAt: Date.now() - 30 * DAY,
        }),
    ];

    it("revisit 按陪伴时长倒序", () => {
        expect(pickMoodTracks(stats, "revisit")[0]?.title).toBe("久听");
    });

    it("loop 按播放次数倒序", () => {
        expect(pickMoodTracks(stats, "loop")[0]?.title).toBe("多放");
    });

    it("fresh 把最久没听的排前面", () => {
        expect(pickMoodTracks(stats, "fresh")[0]?.title).toBe("很久没听");
    });

    it("没有听歌记录时返回空数组，让 UI 给空态而不是假数据", () => {
        expect(pickMoodTracks(emptyStats(), "revisit")).toEqual([]);
    });
});

describe("memoryTrack", () => {
    it("从 platform@id 还原可播放曲目", () => {
        const track = memoryTrack({
            dateKey: "2026-12-10",
            daysAgo: 6,
            minutes: 10,
            playCount: 2,
            topKey: "netease@123",
            topTitle: "冬天的秘密",
            topArtist: "周传雄",
            topCount: 2,
        });
        expect(track?.platform).toBe("netease");
        expect(track?.id).toBe("123");
        expect(track?.title).toBe("冬天的秘密");
    });

    it("旧数据没有 topKey 时不伪装成能播", () => {
        expect(
            memoryTrack({
                dateKey: "2026-12-10",
                daysAgo: 6,
                minutes: 10,
                playCount: 2,
                topCount: 0,
            }),
        ).toBeNull();
    });
});
