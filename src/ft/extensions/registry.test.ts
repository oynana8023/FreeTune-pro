import axios from 'axios';

import {
    gitHubRepoToRaw,
    resolveRepoManifest,
    resolveRepoManifestUrl,
} from './registry';

describe('gitHubRepoToRaw（仓库地址 → owner/repo/branch）', () => {
    it('裸仓库地址默认 main', () => {
        expect(
            gitHubRepoToRaw('https://github.com/oynana8023/FreeTune-pro'),
        ).toEqual({
            owner: 'oynana8023',
            repo: 'FreeTune-pro',
            branch: 'main',
        });
    });

    it('带 /tree/<branch> 的地址按分支解析（音源在 sources 分支，必须认它）', () => {
        expect(
            gitHubRepoToRaw(
                'https://github.com/oynana8023/FreeTune-pro/tree/sources',
            ),
        ).toEqual({
            owner: 'oynana8023',
            repo: 'FreeTune-pro',
            branch: 'sources',
        });
    });

    it('剥离 www. 前缀与尾部斜杠后正常解析', () => {
        expect(
            gitHubRepoToRaw('https://www.github.com/oynana8023/FreeTune-pro/'),
        ).toEqual({
            owner: 'oynana8023',
            repo: 'FreeTune-pro',
            branch: 'main',
        });
    });

    it('raw.githubusercontent.com 地址取第 4 段作分支', () => {
        expect(
            gitHubRepoToRaw(
                'https://raw.githubusercontent.com/oynana8023/FreeTune-pro/sources/plugins/manifest.json',
            ),
        ).toEqual({
            owner: 'oynana8023',
            repo: 'FreeTune-pro',
            branch: 'sources',
        });
    });

    it('不认得的域名返回 null（避免把网页当地址硬解析）', () => {
        expect(gitHubRepoToRaw('https://gitee.com/o/r')).toBeNull();
        expect(gitHubRepoToRaw('https://example.com/o/r/tree/main')).toBeNull();
    });
});

describe('resolveRepoManifest（订阅清单解析）', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('从 /tree/<branch> 读 plugins/manifest.json，并把 file 展开成该分支下的镜像地址组', async () => {
        const manifest = {
            schema: 2,
            packages: [
                {
                    platform: 'xf-netease',
                    name: '网易云音源',
                    version: '1.0.0',
                    file: 'netease/netease-source.js',
                    desc: 'x',
                    abilities: ['播放'],
                },
            ],
        };
        // 只让直连 raw 那一路上报，其余镜像一律失败：模拟"只有一路通"的真实情况
        const calls: string[] = [];
        jest.spyOn(axios, 'get').mockImplementation((url: string) => {
            calls.push(String(url));
            if (String(url).includes('raw.githubusercontent.com')) {
                return Promise.resolve({
                    status: 200,
                    data: JSON.stringify(manifest),
                });
            }
            return Promise.reject(new Error('Network Error'));
        });

        const list = await resolveRepoManifest(
            'https://github.com/oynana8023/FreeTune-pro/tree/sources',
        );

        expect(calls[0]).toBe(
            'https://raw.githubusercontent.com/oynana8023/FreeTune-pro/sources/plugins/manifest.json',
        );
        expect(list).toHaveLength(1);
        expect(list[0]?.urls?.[0]).toBe(
            'https://raw.githubusercontent.com/oynana8023/FreeTune-pro/sources/plugins/netease/netease-source.js',
        );
        // 同一文件的镜像组要一起带上，下载时才能国内可用
        expect(
            list[0]?.urls?.some(u =>
                u.startsWith('https://cdn.jsdelivr.net/gh/'),
            ),
        ).toBe(true);
    });

    it('只要镜像通（直连不通）也认这个仓库：订阅地址归一成功', async () => {
        jest.spyOn(axios, 'get').mockImplementation((url: string) => {
            if (String(url).startsWith('https://gh-proxy.com/')) {
                return Promise.resolve({
                    status: 200,
                    data: JSON.stringify({
                        packages: [
                            { platform: 'kugou-lite', version: '3.4.1' },
                        ],
                    }),
                });
            }
            return Promise.reject(new Error('Network Error'));
        });

        const resolved = await resolveRepoManifestUrl(
            'https://github.com/oynana8023/FreeTune-pro/tree/sources',
        );

        expect(resolved).toBe(
            'https://raw.githubusercontent.com/oynana8023/FreeTune-pro/sources/plugins/manifest.json',
        );
    });

    it('裸仓库地址（不带 /tree/branch）默认也试 sources 分支', async () => {
        const calls: string[] = [];
        jest.spyOn(axios, 'get').mockImplementation((url: string) => {
            const u = String(url);
            calls.push(u);
            // main 分支清单不存在（直连 /main/ 与镜像 @main 都拒），sources 分支才有
            if (u.includes('/main/') || u.includes('@main')) {
                return Promise.reject(new Error('Network Error'));
            }
            return Promise.resolve({
                status: 200,
                data: JSON.stringify({
                    packages: [{ platform: 'kugou-lite', version: '3.4.1' }],
                }),
            });
        });

        const resolved = await resolveRepoManifestUrl(
            'https://github.com/oynana8023/FreeTune-pro',
        );

        expect(resolved).toBe(
            'https://raw.githubusercontent.com/oynana8023/FreeTune-pro/sources/plugins/manifest.json',
        );
        expect(
            calls.some(u => u.includes('/sources/plugins/manifest.json')),
        ).toBe(true);
    });
});
