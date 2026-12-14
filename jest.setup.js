/*
 * 纯 Node 侧的单测需要 `infra/storage` 能加载：它依赖 MMKV 与 RN 文件系统两个原生模块，
 * 这里给内存实现，避免「测试本身没问题、跑起来却 TypeError: native module null」。
 * 只提供被用到的 API，用到新的再补（别一次性虚构整份接口）。
 */

/* eslint-disable @typescript-eslint/no-var-requires */

const mockStores = new Map();

jest.mock('react-native-mmkv', () => {
    const createMMKV = ({ id }) => {
        if (!mockStores.has(id)) {
            mockStores.set(id, new Map());
        }
        const data = mockStores.get(id);
        return {
            id,
            getString: key => data.get(key),
            set: (key, value) => {
                data.set(key, value);
            },
            getBoolean: key => data.get(key),
            setBoolean: (key, value) => {
                data.set(key, value);
            },
            getNumber: key => data.get(key),
            setNumber: (key, value) => {
                data.set(key, value);
            },
            contains: key => data.has(key),
            remove: key => data.delete(key),
            clearAll: () => data.clear(),
            getAllKeys: () => [...data.keys()],
            addOnValueChangedListener: () => ({ remove: () => {} }),
        };
    };
    return { createMMKV, MMKV: undefined, useMMKVObject: () => [undefined, () => {}] };
});

jest.mock('@dr.pogodin/react-native-fs', () => ({
    exists: async () => false,
    readDir: async () => [],
    mkdir: async () => {},
    readFile: async () => '',
    writeFile: async () => {},
    unlink: async () => {},
    stat: async () => ({ size: 0, isFile: () => true, isDirectory: () => false }),
    copyFile: async () => {},
    moveFile: async () => {},
    downloadFile: async () => ({ statusCode: 200 }),
    DocumentDirectoryPath: '/tmp',
    LibraryDirectoryPath: '/tmp',
    CachesDirectoryPath: '/tmp',
    TemporaryDirectoryPath: '/tmp',
}));

jest.mock('react-native-device-info', () => ({
    __esModule: true,
    default: {
        getVersion: () => '0.0.70',
        getBuildNumber: () => '1',
        getApplicationName: () => 'FreeTune',
        getBundleId: () => 'com.freetune.player',
        getPackageName: () => 'com.freetune.player',
        getSystemName: () => 'Android',
        getSystemVersion: () => '14',
        getDeviceId: () => 'test-device',
        getUniqueId: async () => 'test-device',
        getBrand: () => 'test',
        getModel: () => 'test',
        isTablet: () => false,
        isEmulatorSync: () => false,
    },
}));
