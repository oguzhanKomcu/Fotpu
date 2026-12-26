import { validatePickedMedia, resolveMimeType, isVideoMedia, feedAspectRatio, formatDuration } from '@/services/media/mediaRules';

const MB = 1024 * 1024;

describe('medya kuralları', () => {
  test('MIME türü uzantıdan çözülür', () => {
    expect(resolveMimeType({ uri: 'file:///a/b/IMG_1.HEIC' })).toBe('image/heic');
    expect(resolveMimeType({ uri: 'file:///clip.mov' })).toBe('video/quicktime');
    expect(isVideoMedia({ uri: 'x.mp4' })).toBe(true);
    expect(isVideoMedia({ uri: 'x.jpg', type: 'image/jpeg' })).toBe(false);
  });

  test('desteklenmeyen türler reddedilir', () => {
    expect(validatePickedMedia({ uri: 'a.gif', type: 'image/gif' })).toBe('upload.errors.unsupportedType');
    expect(validatePickedMedia({ uri: 'a.pdf' })).toBe('upload.errors.unsupportedType');
  });

  test('resim boyut ve oran kuralları', () => {
    expect(validatePickedMedia({ uri: 'a.jpg', type: 'image/jpeg', width: 1080, height: 1350, fileSize: 2 * MB })).toBeNull();
    expect(validatePickedMedia({ uri: 'a.jpg', type: 'image/jpeg', width: 200, height: 300 })).toBe('upload.errors.imageTooSmall');
    expect(validatePickedMedia({ uri: 'a.jpg', type: 'image/jpeg', width: 3000, height: 1000 })).toBe('upload.errors.aspectRatio');
    expect(validatePickedMedia({ uri: 'a.jpg', type: 'image/jpeg', width: 1000, height: 2100 })).toBe('upload.errors.aspectRatio');
    // ham dosya sıkıştırılacağı için seçimde 3 kat tolerans, hazırlık sonrası 15 MB kesin sınır
    expect(validatePickedMedia({ uri: 'a.jpg', type: 'image/jpeg', fileSize: 30 * MB })).toBeNull();
    expect(validatePickedMedia({ uri: 'a.jpg', type: 'image/jpeg', fileSize: 30 * MB }, 'prepared')).toBe('upload.errors.imageTooLarge');
  });

  test('video süre ve boyut kuralları', () => {
    expect(validatePickedMedia({ uri: 'a.mp4', type: 'video/mp4', duration: 30, fileSize: 40 * MB })).toBeNull();
    expect(validatePickedMedia({ uri: 'a.mp4', type: 'video/mp4', duration: 61 })).toBe('upload.errors.videoTooLong');
    expect(validatePickedMedia({ uri: 'a.mp4', type: 'video/mp4', duration: 0.4 })).toBe('upload.errors.videoTooShort');
    expect(validatePickedMedia({ uri: 'a.mp4', type: 'video/mp4', fileSize: 150 * MB }, 'prepared')).toBe('upload.errors.videoTooLarge');
  });

  test('kart oranı 4:5 ile 1.91:1 arasında tutulur', () => {
    expect(feedAspectRatio(1080, 1350)).toBeCloseTo(0.8);
    expect(feedAspectRatio(1080, 1920)).toBeCloseTo(0.8);
    expect(feedAspectRatio(4000, 1000)).toBeCloseTo(1.91);
    expect(feedAspectRatio(undefined, undefined)).toBeCloseTo(0.8);
  });

  test('süre biçimi', () => {
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(59.6)).toBe('1:00');
    expect(formatDuration(null)).toBe('');
  });
});
