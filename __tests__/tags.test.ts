import { parseTags } from '@/utils/tags';

describe('etiket kuralları (sunucudaki TagNormalizer ile aynı)', () => {
  test('# atılır, küçük harf, tekrarlar elenir', () => {
    expect(parseTags('#OOTD #ootd, Sokak  #İstanbul')).toEqual(['ootd', 'sokak', 'istanbul']);
  });
  test('özel karakterler temizlenir, 30 karaktere kısaltılır', () => {
    expect(parseTags('#yaz!!! #a-b')).toEqual(['yaz', 'ab']);
    expect(parseTags('#' + 'x'.repeat(40))[0]).toHaveLength(30);
  });
  test('boş girdi', () => {
    expect(parseTags('  , # ')).toEqual([]);
  });
});
