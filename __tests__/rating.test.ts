import { normalizeRating, snapScore, isValidScore, getRatingTier, optimisticAverage } from '@/utils/rating';

describe('puanlama kuralları', () => {
  test('geçerli puanlar: 1–10 arası, 0.5 adım', () => {
    expect(isValidScore(1)).toBe(true);
    expect(isValidScore(7.5)).toBe(true);
    expect(isValidScore(10)).toBe(true);
    // sunucunun reddettiği değerler (backend testleriyle aynı)
    expect(isValidScore(0)).toBe(false);
    expect(isValidScore(0.5)).toBe(false);
    expect(isValidScore(10.5)).toBe(false);
    expect(isValidScore(7.3)).toBe(false);
    expect(isValidScore(NaN)).toBe(false);
  });

  test('kaydırıcı değeri en yakın 0.5 adıma oturur ve sınırda kalır', () => {
    expect(snapScore(7.26)).toBe(7.5);
    expect(snapScore(7.24)).toBe(7);
    expect(snapScore(0.2)).toBe(1);
    expect(snapScore(12)).toBe(10);
  });

  test('eski 0–1 ölçeği 10 üzerinden gösterilir', () => {
    expect(normalizeRating(0.85)).toBe(8.5);
    expect(normalizeRating(7.25)).toBe(7.3);
    expect(normalizeRating(null)).toBe(0);
    expect(normalizeRating(15)).toBe(10);
  });

  test('seviyeler', () => {
    expect(getRatingTier(10).key).toBe('iconic');
    expect(getRatingTier(9.5).key).toBe('iconic');
    expect(getRatingTier(8).key).toBe('great');
    expect(getRatingTier(6.5).key).toBe('good');
    expect(getRatingTier(4).key).toBe('meh');
    expect(getRatingTier(1).key).toBe('miss');
  });

  test('iyimser ortalama: yeni oy ve güncellenen oy', () => {
    expect(optimisticAverage(0, 0, 8)).toEqual({ average: 8, votes: 1 });
    expect(optimisticAverage(8, 2, 5)).toEqual({ average: 7, votes: 3 });
    // aynı kullanıcı 6 -> 9: oy sayısı değişmez
    expect(optimisticAverage(7, 2, 9, 6)).toEqual({ average: 8.5, votes: 2 });
  });
});
