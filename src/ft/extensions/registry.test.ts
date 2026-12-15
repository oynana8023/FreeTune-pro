import { gitHubRepoToRaw, resolveRepoManifest } from './registry';

describe('gitHubRepoToRaw（仓库地址 → owner/repo/branch）', () => {
    it('裸仓库地址默认 main', () => {
        expect(gitHubRepoToRaw('https://github.com/oynana8023/FreeTune-pro')).toEqual({
            owner: 'oynana8023',
            repo: 'FreeTune-pro',
            branch: 'main',
        });
    });

    it('带 /tree/<branch> 的地址按分支解析（音源在 sources 分支，必须认它）', () => {
        expect(
            gitHubRepoToRaw('https://github.com/oynana8023/FreeTune-pro/tree/sources'),
        ).toEqual({
            owner: 'oynana8023',
            repo: 'FreeTune-pro',
            branch: 'sources',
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
    const originalFetch = global.fetch;
    afterEach(() => {
        global.fetch = originalFetch;
    });

    it('从 /tree/<branch> 读 plugins/manifest.json，并把相对 file 拼成该分支下的绝对地址', async () => {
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
        const calls: string[] = [];
        global.fetch = ((url: string) => {
            calls.push(String(url));
            const body = String(url).endsWith('/plugins/manifest.json')
                ? Promise.resolve({ ok: true, text: () => Promise.resolve(JSON.stringify(manifest)) })
                : Promise.resolve({ ok: false, text: () => Promise.resolve('') });
            return body;
        }) as unknown as typeof fetch;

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
    });
});
