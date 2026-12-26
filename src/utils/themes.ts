/**
 * Haftalık tema başlık/açıklaması uygulamanın dil dosyasından gelir (themes.items.{key}).
 * Sunucu yeni bir tema eklediyse ve uygulama henüz bilmiyorsa etiketin kendisi gösterilir.
 */
export const themeTitle = (t: (k: any, o?: any) => string, key: string, tag: string): string => {
  const path = `themes.items.${key}.title`;
  const value = t(path);
  return value === path ? `#${tag}` : value;
};

export const themeDesc = (t: (k: any, o?: any) => string, key: string): string => {
  const path = `themes.items.${key}.desc`;
  const value = t(path);
  return value === path ? '' : value;
};
