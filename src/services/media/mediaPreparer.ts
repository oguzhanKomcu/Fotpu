import { Image as ImageCompressor, Video as VideoCompressor, createVideoThumbnail, getVideoMetaData } from 'react-native-compressor';
import { RULES } from '@/constants/rules';
import { PickedMedia, isVideoMedia, resolveMimeType, validatePickedMedia, MediaErrorKey } from './mediaRules';

export interface PreparedMedia {
  uri: string;
  type: string;
  fileName: string;
  isVideo: boolean;
  posterUri?: string;
  width?: number;
  height?: number;
  duration?: number;
}

export class MediaPrepareError extends Error {
  constructor(public readonly key: MediaErrorKey) {
    super(key);
  }
}

const ensureFileUri = (p: string) => (p.startsWith('file://') || p.startsWith('content://') ? p : `file://${p}`);

/**
 * Yüklemeden önce medyayı hazırlar — yüklemenin hızlı olmasının asıl sebebi bu adım:
 *  - Resim: 2048px'e küçültülür, JPEG %85 (12MP ~4MB foto -> ~400KB). Sunucu ayrıca WebP'ye çevirir.
 *  - Video: WhatsApp benzeri otomatik sıkıştırma (1080p 60sn ~120MB -> ~15MB) + kapak görseli.
 * Yerel modül yoksa/başarısız olursa orijinal dosyayla devam edilir (sunucu yine doğrular).
 */
export const prepareMediaForUpload = async (
  picked: PickedMedia,
  onProgress?: (fraction: number) => void
): Promise<PreparedMedia> => {
  const initialError = validatePickedMedia(picked, 'picked');
  if (initialError) throw new MediaPrepareError(initialError);

  if (isVideoMedia(picked)) {
    let uri = picked.uri;
    try {
      uri = ensureFileUri(await VideoCompressor.compress(picked.uri, { compressionMethod: 'auto' }, (p) => onProgress?.(p)));
    } catch (e) {
      console.log('[MediaPreparer] Video sıkıştırılamadı, orijinal kullanılacak', e);
    }

    let meta: { duration?: number; width?: number; height?: number; size?: number } = {};
    try {
      meta = await getVideoMetaData(uri);
    } catch {
      meta = { duration: picked.duration, width: picked.width, height: picked.height, size: picked.fileSize };
    }

    const finalError = validatePickedMedia(
      { uri, type: 'video/mp4', duration: meta.duration ?? picked.duration, fileSize: meta.size },
      'prepared'
    );
    if (finalError) throw new MediaPrepareError(finalError);

    let posterUri: string | undefined;
    try {
      posterUri = ensureFileUri((await createVideoThumbnail(uri)).path);
    } catch {
      posterUri = undefined; // sunucu ffmpeg ile üretir
    }

    return {
      uri,
      type: 'video/mp4',
      fileName: `outfit_${Date.now()}.mp4`,
      isVideo: true,
      posterUri,
      width: meta.width,
      height: meta.height,
      duration: meta.duration,
    };
  }

  // Resim
  let uri = picked.uri;
  try {
    uri = ensureFileUri(
      await ImageCompressor.compress(picked.uri, {
        compressionMethod: 'manual',
        maxWidth: RULES.media.uploadMaxEdge,
        maxHeight: RULES.media.uploadMaxEdge,
        quality: RULES.media.uploadJpegQuality,
        output: 'jpg',
      })
    );
  } catch (e) {
    console.log('[MediaPreparer] Resim sıkıştırılamadı, orijinal kullanılacak', e);
  }
  onProgress?.(1);

  return {
    uri,
    type: uri === picked.uri ? resolveMimeType(picked) || 'image/jpeg' : 'image/jpeg',
    fileName: `outfit_${Date.now()}.jpg`,
    isVideo: false,
    width: picked.width,
    height: picked.height,
  };
};
