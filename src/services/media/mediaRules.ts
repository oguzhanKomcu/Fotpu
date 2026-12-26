import { RULES } from '@/constants/rules';

/** Galeriden/kameradan seçilen medya (react-native-image-picker Asset'inin ihtiyacımız olan kısmı). */
export interface PickedMedia {
  uri: string;
  type?: string;
  fileName?: string;
  fileSize?: number;
  width?: number;
  height?: number;
  /** saniye */
  duration?: number;
}

export type MediaErrorKey =
  | 'upload.errors.unsupportedType'
  | 'upload.errors.imageTooLarge'
  | 'upload.errors.videoTooLarge'
  | 'upload.errors.videoTooLong'
  | 'upload.errors.videoTooShort'
  | 'upload.errors.imageTooSmall'
  | 'upload.errors.aspectRatio';

const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/x-m4v', 'video/3gpp'];
const EXT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif',
  mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', '3gp': 'video/3gpp',
};

export const resolveMimeType = (m: Pick<PickedMedia, 'type' | 'fileName' | 'uri'>): string | undefined => {
  if (m.type) return m.type.toLowerCase();
  const name = (m.fileName || m.uri || '').toLowerCase();
  const ext = name.split('?')[0].split('.').pop() || '';
  return EXT_TYPES[ext];
};

export const isVideoMedia = (m: Pick<PickedMedia, 'type' | 'fileName' | 'uri'>) =>
  (resolveMimeType(m) || '').startsWith('video/');

/**
 * Sunucuyla AYNI kuralları yükleme başlamadan uygular. Hata yoksa null döner.
 * Not: Resim boyutu sınırı sıkıştırma SONRASI için geçerli; burada sadece ham dosyanın aşırı büyük olmasını engelliyoruz.
 */
export const validatePickedMedia = (m: PickedMedia, stage: 'picked' | 'prepared' = 'picked'): MediaErrorKey | null => {
  const mime = resolveMimeType(m);
  if (!mime || (!IMAGE_TYPES.includes(mime) && !VIDEO_TYPES.includes(mime))) return 'upload.errors.unsupportedType';

  if (VIDEO_TYPES.includes(mime)) {
    if (m.duration !== undefined) {
      if (m.duration > RULES.media.videoMaxSeconds + 0.5) return 'upload.errors.videoTooLong';
      if (m.duration < RULES.media.videoMinSeconds) return 'upload.errors.videoTooShort';
    }
    // Ham video sıkıştırılacağı için ilk aşamada 4 kat tolerans tanıyoruz
    const limit = stage === 'picked' ? RULES.media.videoMaxBytes * 4 : RULES.media.videoMaxBytes;
    if (m.fileSize && m.fileSize > limit) return 'upload.errors.videoTooLarge';
    return null;
  }

  if (m.width && m.height) {
    if (Math.min(m.width, m.height) < RULES.media.imageMinEdge) return 'upload.errors.imageTooSmall';
    const ratio = m.width / m.height;
    if (ratio < RULES.media.minAspectRatio || ratio > RULES.media.maxAspectRatio) return 'upload.errors.aspectRatio';
  }
  const limit = stage === 'picked' ? RULES.media.imageMaxBytes * 3 : RULES.media.imageMaxBytes;
  if (m.fileSize && m.fileSize > limit) return 'upload.errors.imageTooLarge';
  return null;
};

/** Karttaki medya kutusunun en/boy oranı: sunucunun verdiği boyutlara göre, uç değerler kırpılarak. */
export const feedAspectRatio = (width?: number, height?: number): number => {
  if (!width || !height) return 4 / 5;
  const r = width / height;
  // Instagram gibi: en dikey 4:5, en yatay 1.91:1 gösterilir (fazlası kırpılır)
  return Math.min(1.91, Math.max(0.8, r));
};

export const formatDuration = (seconds?: number | null): string => {
  if (!seconds || seconds <= 0) return '';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
