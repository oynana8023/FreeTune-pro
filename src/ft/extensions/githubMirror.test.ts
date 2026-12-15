import axios from "axios";

import { fetchTextAny, githubMirrorCandidates, parseGithubFileUrl } from "./githubMirror";

describe('parseGithubFileUrl（各种 GitHub 文件地址归一）', () => {
    it('直连 raw 地址', () => {
        expect(
            parseGithubFileUrl(
                'https://raw.githubusercontent.com/o/r/sources/plugins/manifest.json',
            ),
        ).toEqual({
            owner: 'o',
            repo: 'r',
            branch: 'sources',
            file: 'plugins/manifest.json',
        });
    });

    it('jsDelivr gh 形式', () => {
        expect(
            parseGithubFileUrl('https://cdn.jsdelivr.net/gh/o/r@sources/plugins/kugou-lite.js'),
        ).toEqual({
            owner: 'o',
            repo: 'r',
            branch: 'sources',
            file: 'plugins/kugou-lite.js',
        });
    });

    it('反代包裹形式', () => {
        expect(
            parseGithubFileUrl(
                'https://gh-proxy.com/https://raw.githubusercontent.com/o/r/main/a.js',
            ),
        ).toEqual({ owner: 'o', repo: 'r', branch: 'main', file: 'a.js' });
    });

    it('非 GitHub 地址不解析（gitee / 自建站原样直连）', () => {
        expect(parseGithubFileUrl('https://gitee.com/o/r/raw/master/a.js')).toBeNull();
        expect(parseGithubFileUrl('https://example.com/a.js')).toBeNull();
    });
});

describe('githubMirrorCandidates（一个地址 → 镜像组）', () => {
    it('包含直连、两个反代、三个 jsDelivr 节点', () => {
        const list = githubMirrorCandidates(
            'https://raw.githubusercontent.com/o/r/sources/plugins/manifest.json',
        );
        expect(list[0]).toBe(
            'https://raw.githubusercontent.com/o/r/sources/plugins/manifest.json',
        );
        expect(list).toContain(
            'https://gh-proxy.com/https://raw.githubusercontent.com/o/r/sources/plugins/manifest.json',
        );
        expect(list).toContain('https://cdn.jsdelivr.net/gh/o/r@sources/plugins/manifest.json');
        expect(list).toHaveLength(6);
    });

    it('带版本号时给 jsDelivr 加缓存键（分支内容会变，需按版本区分）', () => {
        const list = githubMirrorCandidates(
            'https://raw.githubusercontent.com/o/r/sources/plugins/kugou-lite.js',
            '3.4.1',
        );
        const jsd = list.find(u => u.startsWith('https://cdn.jsdelivr.net/'));
        expect(jsd).toContain('?v=3.4.1');
    });

    it('非 GitHub 地址原样返回，不掺镜像', () => {
        expect(githubMirrorCandidates('https://gitee.com/o/r/raw/master/a.js')).toEqual([
            'https://gitee.com/o/r/raw/master/a.js',
        ]);
    });
});

describe('fetchTextAny（并发竞速，优先非缓存路）', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('jsDelivr 先回但内容可能过期；非缓存路稍晚到也优先采纳', async () => {
        jest.spyOn(axios, 'get').mockImplementation((url: string) => {
            if (String(url).includes('jsdelivr')) {
                return Promise.resolve({ status: 200, data: 'stale' });
            }
            return new Promise(resolve => setTimeout(() => resolve({ status: 200, data: 'fresh' }), 20));
        });

        const hit = await fetchTextAny(
            ['https://cdn.jsdelivr.net/gh/o/r@s/a.js', 'https://raw.githubusercontent.com/o/r/s/a.js'],
            500,
            200,
        );
        expect(hit?.text).toBe('fresh');
        expect(hit?.url).toContain('raw.githubusercontent.com');
    });

    it('只有缓存路可用时，宽限结束后仍返回它（不让用户卡死）', async () => {
        jest.spyOn(axios, 'get').mockImplementation((url: string) => {
            if (String(url).includes('jsdelivr')) {
                return Promise.resolve({ status: 200, data: 'ok' });
            }
            return Promise.reject(new Error('Network Error'));
        });

        const hit = await fetchTextAny(
            ['https://cdn.jsdelivr.net/gh/o/r@s/a.js', 'https://raw.githubusercontent.com/o/r/s/a.js'],
            500,
            60,
        );
        expect(hit?.text).toBe('ok');
    });

    it('全部失败返回 null，交给上层报可读错误', async () => {
        jest.spyOn(axios, 'get').mockRejectedValue(new Error('Network Error'));
        const hit = await fetchTextAny(['https://raw.githubusercontent.com/o/r/s/a.js'], 300, 60);
        expect(hit).toBeNull();
    });
});
