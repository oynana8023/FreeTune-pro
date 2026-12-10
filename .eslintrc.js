module.exports = {
    root: true,
    extends: '@react-native',
    plugins: ['import'],
    // 生成文件（如 icons.generated.ts）只受 tsc/depcruise 约束，不进 eslint
    // src/ft/lib 是 vendored 第三方源码（react-native-vdebug 等），按原仓库风格写，不受本仓库 import 规则约束
    ignorePatterns: ['*.generated.ts', 'src/ft/lib/**'],
    rules: {
        // `void promise` 是「显式丢弃 promise」的标准写法（lint 规则默认只禁作为表达式的 void，语句级放行）
        'no-void': ['warn', { allowAsStatement: true }],
        // 渲染期定义的函数当 prop 传（导航 render-prop、ListEmptyComponent 等）是合法用法，
        // 只在「真的在 render 里声明组件类型」时才告警
        'react/no-unstable-nested-components': ['warn', { allowAsProps: true }],
        /**
         * 内联样式：静态值必须进 StyleSheet，只有「渲染期才算得出的值」（色板颜色、rpx/vw 尺寸、
         * composition 参数）才允许内联，并在该行注明原因。规则保持开启，用来拦住新增的静态内联样式。
         */
        'react-native/no-inline-styles': 'warn',
        // import 分组排序：内置 → 第三方 → @/ 内部 → 相对，组间空行 + 组内字母序
        'import/order': [
            'error',
            {
                groups: [
                    'builtin',
                    'external',
                    'internal',
                    'parent',
                    'sibling',
                    'index',
                    'type',
                ],
                pathGroups: [{ pattern: '@/**', group: 'internal' }],
                pathGroupsExcludedImportTypes: ['type'],
                'newlines-between': 'always',
                alphabetize: { order: 'asc', caseInsensitive: true },
            },
        ],
        // 同源重复 import 合并（value import 与 import type 拆两条不算重复）
        'import/no-duplicates': 'error',
        // 禁冗余路径段（./../ 归一化、多余 /index），补 no-restricted-imports 的归一化盲区
        'import/no-useless-path-segments': ['error', { noUselessIndex: true }],
        // 禁止 ../../ 及更深的相对路径，跨模块一律走 @/ 别名
        'no-restricted-imports': [
            'error',
            {
                patterns: [
                    {
                        group: ['../../**'],
                        message:
                            '禁止深层相对路径（../../ 及更深），跨模块请用 @/ 别名',
                    },
                ],
            },
        ],
    },
    overrides: [
        {
            // Node 构建脚本（ESM）：允许 import.meta / 顶层 import
            files: ['scripts/**/*.mjs'],
            env: { node: true, es2022: true },
            parserOptions: { sourceType: 'module', ecmaVersion: 2022 },
        },
    ],
};
