/**
 * 剪贴板：包 expo-clipboard，保留旧 `@react-native-clipboard/clipboard`
 * 的默认导出形态（Clipboard.setString / getString），调用处无需改。
 */
import * as ExpoClipboard from 'expo-clipboard';

const Clipboard = {
    setString(text: string): void {
        void ExpoClipboard.setStringAsync(text);
    },
    async getString(): Promise<string> {
        return ExpoClipboard.getStringAsync();
    },
};

export default Clipboard;
