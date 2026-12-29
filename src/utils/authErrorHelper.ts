import { i18n } from '@/localization/i18n';

/**
 * Sunucu mesajları şimdilik sadece Türkçe: uygulama başka bir dildeyse gösterilmez,
 * çağıran yer kendi çevrilmiş metnine düşer.
 */
export const serverMessage = (message?: unknown): string | undefined =>
  i18n.getLanguage() === 'tr' && typeof message === 'string' && message.trim().length > 0 ? message : undefined;

/**
 * Moderasyon hataları (uygunsuz metin ya da görsel) sabit bir kodla gelir;
 * bu sayede mesaj her dilde doğru gösterilir. Başka bir hataysa undefined.
 */
export const moderationMessage = (error: any): string | undefined => {
  const data = error?.response?.data;
  const code = data?.code ?? data?.Code;
  if (code === 'CONTENT_BLOCKED') return i18n.t('moderation.contentBlocked');
  if (code === 'MEDIA_BLOCKED') return i18n.t('moderation.mediaBlocked');
  return undefined;
};

/** Yüklenen görsel sunucunun görsel denetimine takıldıysa true (aynı dosyayı tekrar denemek anlamsız). */
export const isMediaBlocked = (error: any): boolean => {
  const data = error?.response?.data;
  return (data?.code ?? data?.Code) === 'MEDIA_BLOCKED';
};

export const getLocalizedAuthError = (error: any): string => {
  if (!error) {
    return i18n.t('auth.errors.unknownError');
  }

  const moderation = moderationMessage(error);
  if (moderation) {
    return moderation;
  }

  // Network / Connection Error
  if (
    error.message === 'Network Error' ||
    error.code === 'ECONNABORTED' ||
    (error.name === 'AxiosError' && !error.response)
  ) {
    return i18n.t('auth.errors.networkError');
  }

  const data = error.response?.data;

  // 400 Validation: backend {"StatusCode":400,"Message":...,"Errors":{"Username":["..."]}} döner;
  // alan mesajları zaten kullanıcıya gösterilecek dilde, ilkini aynen göster.
  const fieldErrors = data?.Errors || data?.errors;
  if (fieldErrors && typeof fieldErrors === 'object') {
    const first = Object.values(fieldErrors as Record<string, unknown>)
      .flat()
      .find((m): m is string => typeof m === 'string' && m.length > 0);
    if (first && serverMessage(first)) {
      return first;
    }
  }

  const status = error.response?.status || data?.statusCode || data?.StatusCode;
  const rawError =
    error.response?.data?.error ||
    error.response?.data?.detail ||
    error.response?.data?.title ||
    error.response?.data?.message ||
    error.response?.data?.Message ||
    error.message ||
    '';
  const detail = (typeof rawError === 'string' ? rawError : JSON.stringify(rawError)).toLowerCase();

  // 401 / 400 Invalid Credentials
  if (
    status === 401 ||
    detail.includes('invalid') ||
    detail.includes('credentials') ||
    detail.includes('geçersiz') ||
    detail.includes('hatalı') ||
    detail.includes('şifre') ||
    detail.includes('e-posta') ||
    detail.includes('kullanıcı') ||
    detail.includes('bulunamadı') ||
    detail.includes('not found') ||
    detail.includes('password')
  ) {
    return i18n.t('auth.errors.invalidCredentials');
  }

  // 409 / 400 Already Exists
  if (
    status === 409 ||
    detail.includes('already exists') ||
    detail.includes('already taken') ||
    detail.includes('in use') ||
    detail.includes('kullanımda') ||
    detail.includes('mevcut') ||
    detail.includes('zaten')
  ) {
    return i18n.t('auth.errors.userAlreadyExists');
  }

  // 500+ Server Error
  if (status && status >= 500) {
    return i18n.t('auth.errors.serverError');
  }

  if (typeof rawError === 'string' && rawError !== 'Error' && serverMessage(rawError)) {
    return rawError;
  }

  return i18n.t('auth.errors.unknownError');
};
