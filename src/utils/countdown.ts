/** "5 sa 12 dk" / "3 gün 4 sa" — bir dönemin bitmesine kalan süre (sıralama ve haftalık tema ortak). */
export const formatRemaining = (ms: number, t: (k: any, o?: any) => string): string => {
  if (ms <= 0) return t('leaderboard.resettingNow');
  const totalMin = Math.floor(ms / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return t('leaderboard.daysHours', { d: days, h: hours });
  if (hours > 0) return t('leaderboard.hoursMins', { h: hours, m: mins });
  return t('leaderboard.mins', { m: Math.max(1, mins) });
};
