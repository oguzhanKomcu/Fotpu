import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { AppColors } from '@/theme/colors';

/**
 * Fotpu logosu — "odak katmanları": üç daire sağ üstte tek noktada teğet.
 * Büyük daire ana renk, ortanca açık ana renk, küçük nokta kehribar (odak/puan).
 * Android uygulama ikonu (res/drawable/ic_launcher_*) aynı geometriden üretildi; değiştirirsen ikisini birlikte güncelle.
 */
export const FotpuMark: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <Svg width={size} height={size} viewBox="16 20 60 60">
    <Circle cx={46} cy={50} r={30} fill={AppColors.primary} />
    <Circle cx={54.5} cy={41.5} r={18} fill={AppColors.primaryLight} />
    <Circle cx={61.6} cy={34.4} r={8} fill={AppColors.accent} />
  </Svg>
);

/** Yuvarlatılmış kare zeminli ikon (açılış ekranı gibi büyük kullanımlar için). */
export const FotpuAppIcon: React.FC<{ size?: number }> = ({ size = 96 }) => (
  <Svg width={size} height={size} viewBox="0 0 96 96">
    <Rect width={96} height={96} rx={22} fill={AppColors.background} />
    <Circle cx={46} cy={50} r={30} fill={AppColors.primary} />
    <Circle cx={54.5} cy={41.5} r={18} fill={AppColors.primaryLight} />
    <Circle cx={61.6} cy={34.4} r={8} fill={AppColors.accent} />
  </Svg>
);

/** Simge + "fotpu" yazısı. Yazı boyutu simgeye göre ölçeklenir. */
export const FotpuLogo: React.FC<{ size?: number; color?: string }> = ({
  size = 26,
  color = AppColors.ink,
}) => (
  <View style={styles.row}>
    <FotpuMark size={size} />
    <Text style={[styles.word, { fontSize: size * 0.92, color, marginLeft: size * 0.3 }]}>fotpu</Text>
  </View>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  word: { fontWeight: '700', letterSpacing: -0.6, includeFontPadding: false },
});
