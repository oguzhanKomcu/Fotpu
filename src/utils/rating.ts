import { RULES } from '@/constants/rules';

/**
 * Backend ortalamayı doğrudan 1.0–10.0 ölçeğinde döner.
 * Eski sürümlerden kalan 0–1 normalize değerler için geriye dönük uyumluluk korunur.
 */
export const normalizeRating = (rating?: number | null): number => {
  if (!rating || rating <= 0) return 0;
  if (rating < 1.0) {
    return Math.min(10, +(rating * 10).toFixed(1));
  }
  return +Math.min(10, rating).toFixed(1);
};

/** Puanı 0.5'lik adıma yuvarlar ve 1–10 aralığına sıkıştırır. */
export const snapScore = (raw: number): number => {
  const { min, max, step } = RULES.ratings;
  const snapped = Math.round(raw / step) * step;
  return Math.min(max, Math.max(min, +snapped.toFixed(1)));
};

export const isValidScore = (score: number): boolean => {
  const { min, max, step } = RULES.ratings;
  return score >= min && score <= max && Math.abs(score / step - Math.round(score / step)) < 1e-9;
};

export type RatingTier = {
  key: 'miss' | 'meh' | 'good' | 'great' | 'iconic';
  /** i18n anahtarı: rating.tiers.<key> */
  labelKey: string;
  emoji: string;
  color: string;
};

/** Puan aralığına göre etiket, emoji ve renk — puanlama ekranındaki canlı geri bildirim için. */
export const getRatingTier = (score: number): RatingTier => {
  if (score >= 9.5) return { key: 'iconic', labelKey: 'rating.tiers.iconic', emoji: '👑', color: '#E0A526' };
  if (score >= 8) return { key: 'great', labelKey: 'rating.tiers.great', emoji: '🔥', color: '#E4572E' };
  if (score >= 6) return { key: 'good', labelKey: 'rating.tiers.good', emoji: '✨', color: '#0F8B7E' };
  if (score >= 4) return { key: 'meh', labelKey: 'rating.tiers.meh', emoji: '🙂', color: '#5B7083' };
  return { key: 'miss', labelKey: 'rating.tiers.miss', emoji: '🫤', color: '#8A8F98' };
};

/**
 * Yeni ortalamayı istemcide hesaplar (sunucu cevabı gelene kadar iyimser gösterim).
 * previous: kullanıcının önceki puanı (yoksa undefined)
 */
export const optimisticAverage = (
  currentAvg: number,
  currentVotes: number,
  newScore: number,
  previous?: number
): { average: number; votes: number } => {
  if (previous !== undefined && currentVotes > 0) {
    const avg = (currentAvg * currentVotes - previous + newScore) / currentVotes;
    return { average: +avg.toFixed(1), votes: currentVotes };
  }
  const votes = currentVotes + 1;
  return { average: +((currentAvg * currentVotes + newScore) / votes).toFixed(1), votes };
};

/**
 * Calculates total style score from a list of user posts.
 * Multiplies each post's rating by the number of votes and sums them up.
 */
export const calculateTotalStyleScore = (
  posts: Array<{ averageRating?: number | null; totalVotes?: number | null }>
): number => {
  if (!Array.isArray(posts) || posts.length === 0) return 0;
  return posts.reduce((sum, p) => {
    const votes = p.totalVotes || 0;
    if (votes <= 0) return sum;
    const score = normalizeRating(p.averageRating);
    return sum + Math.round(score * votes);
  }, 0);
};
