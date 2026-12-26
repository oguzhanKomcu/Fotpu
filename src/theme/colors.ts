/**
 * Fotpu paleti — "Canlı mor · Mercan"
 *
 * Hedef: genç, yaratıcı ve cinsiyet çağrışımı taşımayan bir arayüz; fotoğraflar rol çalınmadan öne çıkar.
 * - Zemin hafif soğuk kırık beyaz, metin mürekkep siyahı (60-30-10: renk sadece vurgularda).
 * - Ana renk canlı mor: buton, seçili sekme, logo. Beyaz yazıyla kontrast 5.3:1 (WCAG AA).
 * - Vurgu mercan: puan/yıldız ve öne çıkan anlar. Beyaz üstünde 3.2:1 — ikon ve büyük yazı için.
 */
export const AppColors = {
  primary: '#6C4CF5',
  primaryDark: '#5236D6',
  primaryLight: '#8F75FF',
  primarySoft: '#EFEBFF',

  accent: '#F4603F',
  accentSoft: '#FFEDE7',

  ink: '#14161A',
  inkSoft: '#3A3F47',
  textMuted: '#6B7280',
  textSubtle: '#9AA0A6',
  onPrimary: '#FFFFFF',

  background: '#F7F7FB',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEEF5',
  border: '#E7E5EF',

  danger: '#D64545',
  success: '#1F9D6B',
  warning: '#E8A33D',
  like: '#E4572E',
} as const;

/** Geriye dönük uyumluluk: eski anahtarlar yeni paletle eşlenir. */
export const FotpuColors = {
  primary: AppColors.primary,
  primaryLight: AppColors.primaryLight,
  primaryDark: AppColors.primaryDark,
  coral: AppColors.accent,

  pastelCream: '#FFFDF5',
  pastelPeach: '#F1E4D3',
  pastelLavender: AppColors.primarySoft,
  pastelPink: '#F3E9DC',
  pastelMint: '#DDF1EA',
  pastelSky: '#E3EEF3',

  backgroundLight: AppColors.background,
  backgroundLightAlt: AppColors.surfaceMuted,
  backgroundDark: '#121417',
  backgroundDarkAlt: '#1A1D21',
  backgroundDarkDeep: '#0D0F11',

  cardLight: AppColors.surface,
  cardDark: '#22262B',
  cardOverlayLight: 'rgba(255, 255, 255, 0.85)',
  cardOverlayDark: 'rgba(18, 20, 23, 0.85)',

  textDark: AppColors.ink,
  textCharcoal: AppColors.inkSoft,
  textMuted: AppColors.textMuted,
  textSubtle: AppColors.textSubtle,
  textLight: '#E3E3E3',
  textWhite: '#FFFFFF',

  starGold: AppColors.accent,
  starActive: AppColors.accent,
  likeHeart: AppColors.like,
  success: AppColors.success,
  warning: AppColors.warning,
  error: AppColors.danger,

  borderLight: AppColors.border,
  borderDark: '#374151',
} as const;

export type ColorKeys = keyof typeof FotpuColors;
