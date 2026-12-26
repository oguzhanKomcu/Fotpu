import { RULES } from '@/constants/rules';

/**
 * Etiket kuralları (sunucudaki TagNormalizer ile aynı):
 * '#' atılır, küçük harfe çevrilir (Türkçe), sadece harf/rakam/_ kalır, tekrarlar elenir, en fazla 30 karakter.
 * Not: Limit (10 etiket) burada kesilmez; ekranda uyarı gösterilebilsin diye sayı korunur.
 */
export const parseTags = (input: string): string[] => {
  const result: string[] = [];
  for (const part of (input || '').split(/[\s,]+/)) {
    const cleaned = part
      .replace(/^#+/, '')
      .toLocaleLowerCase('tr-TR')
      .replace(/[^\p{L}\p{N}_]/gu, '')
      .slice(0, RULES.posts.tagMaxLength);
    if (cleaned && !result.includes(cleaned)) result.push(cleaned);
  }
  return result;
};
