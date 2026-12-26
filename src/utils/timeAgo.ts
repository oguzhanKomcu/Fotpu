import { i18n } from '@/localization/i18n';

/** Kısa "ne kadar önce" metni (şimdi / 5 dk / 3 sa / 2 g), uygulamanın diline göre. */
export const formatTimeAgo = (dateStr?: string | null): string => {
  if (!dateStr) return i18n.t('common.justNow');
  const diffMins = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
  if (!Number.isFinite(diffMins) || diffMins < 1) return i18n.t('common.justNow');
  if (diffMins < 60) return i18n.t('common.minutesAgo', { count: diffMins });
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return i18n.t('common.hoursAgo', { count: diffHours });
  return i18n.t('common.daysAgo', { count: Math.floor(diffHours / 24) });
};

/** Sayı ve tarih biçimlendirmesi için uygulamanın diline karşılık gelen yerel ayar. */
export const appLocale = (): string => (i18n.getLanguage() === 'tr' ? 'tr-TR' : 'en-US');
