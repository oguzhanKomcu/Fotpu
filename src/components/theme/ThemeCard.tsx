import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { WeeklyThemeDto } from '@/types/post';
import { themeTitle, themeDesc } from '@/utils/themes';
import { formatRemaining } from '@/utils/countdown';
import { appLocale } from '@/utils/timeAgo';
import { HashIcon, ClockIcon, ChevronRightIcon } from '@/components/common/Icons';

/**
 * Haftanın teması kartı (sıralama ekranının üstünde). Koyu zemin: sıralamanın açık kartlarından ayrışsın,
 * "bu hafta bir yarışma var" ilk bakışta görülsün. Dokununca tema sayfası açılır.
 */
export const ThemeCard: React.FC<{
  theme: WeeklyThemeDto;
  now: number;
  onPress: () => void;
  t: (k: any, o?: any) => string;
}> = ({ theme, now, onPress, t }) => {
  const remaining = new Date(theme.endsAt).getTime() - now;
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.label}>
          <HashIcon size={12} color="#F2C14E" strokeWidth={2.6} />
          <Text style={styles.labelText}>{t('themes.badge').toLocaleUpperCase(appLocale())}</Text>
        </View>
        <ChevronRightIcon size={18} color="rgba(255,255,255,0.7)" />
      </View>
      <Text style={styles.title}>{themeTitle(t, theme.key, theme.tag)}</Text>
      {themeDesc(t, theme.key) ? (
        <Text style={styles.desc} numberOfLines={2}>
          {themeDesc(t, theme.key)}
        </Text>
      ) : null}
      <View style={styles.metaRow}>
        <View style={styles.tagPill}>
          <Text style={styles.tagText}>#{theme.tag}</Text>
        </View>
        <View style={styles.meta}>
          <ClockIcon size={13} color="rgba(255,255,255,0.75)" />
          <Text style={styles.metaText}>{formatRemaining(remaining, t)}</Text>
        </View>
        <Text style={styles.metaText}>· {t('themes.entries', { count: theme.entryCount })}</Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: '#15181D', borderRadius: 20, padding: 16, marginBottom: 14 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  labelText: { color: '#F2C14E', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginTop: 8, letterSpacing: -0.3 },
  desc: { color: 'rgba(255,255,255,0.72)', fontSize: 13, lineHeight: 18, marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  tagPill: { backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tagText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '600' },
});
