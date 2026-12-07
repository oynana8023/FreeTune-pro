module.exports = {
    // babel-preset-expo 内含 @react-native/babel-preset（expo 模块 + 虚拟入口需要）
    presets: ['babel-preset-expo'],
    plugins: [
        // 路径别名（与 tsconfig paths 严格对齐）
        //   @/*    → src/*       上游骨架
        //   @ft/*  → src/ft/*    我们的表层（FreeTune 自有代码）
        [
            'module-resolver',
            {
                alias: {
                    '^@ft/(.+)': './src/ft/\\1',
                    '^@/(.+)': './src/\\1',
                },
            },
        ],
        // worklets 插件必须放最后
        'react-native-worklets/plugin',
    ],
};
