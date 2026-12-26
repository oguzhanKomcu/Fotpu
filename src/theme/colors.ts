/**
 * Fotpu unisex paleti — "Mürekkep · Adaçayı · Kehribar"
 *
 * Hedef: hem kadın hem erkek kullanıcıya eşit hitap eden, modayı öne çıkaran sade bir arayüz.
 * - Nötr, sıcak kırık beyaz zemin ve mürekkep siyahı metin: kombin fotoğrafları rol çalmadan öne çıkar.
 * - Ana renk derin adaçayı yeşili (teal): cinsiyet çağrışımı taşımayan, modern ve sakin.
 * - Vurgu kehribar: puan/yıldız ve öne çıkan anlar için sıcak bir kontrast.
 * Pembe/lila pastel tonlar (tek cinsiyete kayan algı) kaldırıldı.
 */
export const AppColors = {
  primary: '#0F8B7E',
  primaryDark: '#0B6B61',
  primaryLight: '#3FA99B',
  primarySoft: '#E3F2EF',

  accent: '#E8A33D',
  accentSoft: '#FBF0DC',

  ink: '#14161A',
  inkSoft: '#3A3F47',
  textMuted: '#6B7280',
  textSubtle: '#9AA0A6',
  onPrimary: '#FFFFFF',

  background: '#F7F6F3',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEDE8',
  border: '#E6E3DD',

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
