/**
 * 版本号漂移守卫（CI 前置）
 *
 * 真机日志里出现的「版本 0.0.33」暴露了一个真 bug：package.json 从 0.0.33 起就再没改过，
 * 后面十几个提交的说明写着 0.0.34…0.0.45，但 versionName 纹丝不动——用户装的包全叫 0.0.33，
 * 日志、崩溃包、问题反馈都没法对齐版本。这里把它变成 CI 会挡住的事：
 * 只要本次提交动了 src/ plugins/ android/，package.json 的 version 就必须与上一次提交不同。
 * 单纯改文档 / 脚本不强制升版。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const read = (rev) =>
    JSON.parse(
        rev
            ? execFileSync('git', ['show', `${rev}:package.json`], {
                  encoding: 'utf8',
              })
            : readFileSync('package.json', 'utf8'),
    ).version;

let prev = null;
try {
    prev = read('HEAD~1');
} catch {
    prev = null;
}

const now = read(null);
if (prev === null) {
    console.log(`check:version 首个提交，版本 ${now}`);
    process.exit(0);
}

const changed = execFileSync(
    'git',
    ['diff', '--name-only', 'HEAD~1', 'HEAD'],
    { encoding: 'utf8' },
)
    .split('\n')
    .filter(Boolean);

const touchedCode = changed.some(
    f =>
        f.startsWith('src/') ||
        f.startsWith('plugins/') ||
        f.startsWith('android/') ||
        f.startsWith('scripts/'),
);

if (touchedCode && prev === now) {
    console.error(
        `check:version 改了代码但版本号没动（仍是 ${now}）。\n` +
            '请先在 package.json 里升 version，再提交——否则真机上所有包同名，日志/崩溃包无法对应版本。',
    );
    process.exit(1);
}

console.log(`check:version ${prev} → ${now}，通过`);
