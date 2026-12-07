/**
 * 相册选图 → 上游系统文件选择器（expo-document-picker，限 image/*）
 *
 * 旧代码用 react-native-image-picker 的 launchImageLibrary，只取第一张的 uri。
 * 上游没装 image-picker，但 documentPicker 能选图片并复制到 cache，语义等价。
 * 保留旧返回结构（{ assets: [{ uri }] } / didCancel），调用处无需改。
 */
import { pickFile } from '@/infra/documentPicker';

export interface ImagePickerResponse {
    didCancel?: boolean;
    errorCode?: string;
    assets?: { uri: string; fileName?: string }[];
}

export async function launchImageLibrary(_options?: { mediaType?: 'photo' }): Promise<ImagePickerResponse> {
    const picked = await pickFile({ types: ['image/*'] });
    if (!picked) {
        return { didCancel: true };
    }
    return { assets: [{ uri: picked.uri, fileName: picked.name }] };
}
