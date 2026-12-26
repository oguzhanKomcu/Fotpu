import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  RefreshControl,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/types/navigation';
import { useTranslation } from '@/store/languageStore';
import { useAuthStore } from '@/store/authStore';
import { postService } from '@/services/api/postService';
import { FotpuImage } from '@/components/common/FotpuImage';
import { LeaderboardEntryDto, WeeklyThemeDto } from '@/types/post';
import { mapPostDto } from '@/store/outfitStore';
import { ExtendedPostDto } from '@/services/mock/testData';
import { THEME_ENTRIES_PAGE_SIZE } from './ThemeFeedScreen';
import { AppColors } from '@/theme/colors';
import { themeTitle, themeDesc } from '@/utils/themes';
import { formatRemaining } from '@/utils/countdown';
import { ChevronLeftIcon, ClockIcon, HashIcon, MedalIcon, StarIcon, CheckIcon, PlayIcon } from '@/components/common/Icons';

const MEDAL = ['#E9B93C', '#A8B0BA', '#C98A55'];
const GRID_GAP = 4;
const CELL = (Dimensions.get('window').width - 32 - GRID_GAP * 2) / 3;

/**
 * Haftalık tema sayfası: tema, katılım, bu haftanın sıralaması ve geçen haftanın kazananı.
 * Katılmak = hafta bitmeden gönderiye temanın etiketini eklemek ("Temaya katıl" paylaşımı etiketle açar).
 */
export const WeeklyThemeScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isFocused = useIsFocused();
  const me = useAuthStore((s) => s.user);

  const [theme, setTheme] = useState<WeeklyThemeDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [entries, setEntries] = useState<ExtendedPostDto[]>([]);
  const requestRef = useRef(0);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    const id = ++requestRef.current;
    mode === 'refresh' ? setRefreshing(true) : setLoading(true);
    setError(false);
    try {
      const res = await postService.getCurrentTheme();
      if (id === requestRef.current) setTheme(res);
      // Tüm katılımlar (puansızlar dahil, en yeni önce): sıralamaya giremeyen yeni gönderiler de görünsün ve puan alabilsin
      try {
        const feed = await postService.getFeed(1, THEME_ENTRIES_PAGE_SIZE, { tag: res.tag, since: res.weekStart });
        if (id === requestRef.current) setEntries((feed.value?.items ?? []).map((dto) => mapPostDto(dto)));
      } catch {
        // Sıralama yine gösterilir
      }
    } catch {
      if (id === requestRef.current) setError(true);
    } finally {
      if (id === requestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Paylaşımdan dönünce de tazelenir (yeni katılım hemen görünsün)
  useEffect(() => {
    if (isFocused) load();
  }, [isFocused, load]);

  useEffect(() => {
    if (!isFocused) return;
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [isFocused]);
  const endsAt = theme ? new Date(theme.endsAt).getTime() : 0;
  useEffect(() => {
    if (theme && isFocused && now >= endsAt) load();
  }, [now, endsAt, theme, isFocused, load]);

  const openPost = (e: LeaderboardEntryDto) =>
    navigation.navigate('OutfitDetail', {
      outfitId: e.post.id,
      initialOutfit: { ...(e.post as any), userRating: e.post.myRating ?? undefined },
    });

  const openEntry = (postId: string) =>
    theme && navigation.navigate('ThemeFeed', { tag: theme.tag, since: theme.weekStart, initialPostId: postId });

  const join = () => theme && navigation.navigate('UploadOutfit', { initialTag: theme.tag });
  const last = theme?.lastWeek;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={AppColors.background} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12} style={styles.back}>
          <ChevronLeftIcon />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('themes.badge')}</Text>
        <View style={styles.back} />
      </View>

      {loading && !theme ? (
        <ActivityIndicator style={styles.loader} color={AppColors.primary} />
      ) : error && !theme ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{t('themes.loadError')}</Text>
          <TouchableOpacity onPress={() => load()} style={styles.darkBtn}>
            <Text style={styles.darkBtnText}>{t('upload.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : theme ? (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load('refresh')} tintColor={AppColors.primary} />}
        >
          {/* Tema */}
          <View style={styles.hero}>
            <View style={styles.heroLabel}>
              <HashIcon size={12} color="#F2C14E" strokeWidth={2.6} />
              <Text style={styles.heroLabelText}>#{theme.tag}</Text>
            </View>
            <Text style={styles.heroTitle}>{themeTitle(t, theme.key, theme.tag)}</Text>
            {themeDesc(t, theme.key) ? <Text style={styles.heroDesc}>{themeDesc(t, theme.key)}</Text> : null}
            <View style={styles.heroMeta}>
              <View style={styles.metaItem}>
                <ClockIcon size={14} color="rgba(255,255,255,0.8)" />
                <Text style={styles.metaText}>{t('themes.endsIn', { time: formatRemaining(endsAt - now, t) })}</Text>
              </View>
              <Text style={styles.metaText}>· {t('themes.entries', { count: theme.entryCount })}</Text>
            </View>
            {theme.myEntryCount > 0 ? (
              <View style={styles.joined}>
                <CheckIcon size={14} color="#7BE0C3" strokeWidth={3} />
                <Text style={styles.joinedText}>{t('themes.joined', { count: theme.myEntryCount })}</Text>
              </View>
            ) : null}
            <View style={styles.heroActions}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate('ThemeFeed', { tag: theme.tag, since: theme.weekStart })}
                disabled={entries.length === 0}
                style={[styles.entriesBtn, entries.length === 0 && styles.entriesBtnDisabled]}
              >
                <Text style={styles.entriesBtnText}>{t('themes.seeEntries')}</Text>
              </TouchableOpacity>
              <TouchableOpacity activeOpacity={0.9} onPress={join} style={[styles.joinBtn, styles.heroActionBtn]}>
                <Text style={styles.joinBtnText}>{t('themes.join')}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Geçen haftanın kazananı */}
          {last ? (
            last.winnerPostId ? (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate('OutfitDetail', { outfitId: last.winnerPostId! })}
                style={styles.winner}
              >
                <FotpuImage uri={last.winnerThumbnailUrl || ''} style={styles.winnerThumb} />
                <View style={styles.winnerBody}>
                  <View style={styles.winnerLabel}>
                    <MedalIcon size={16} />
                    <Text style={styles.winnerLabelText}>{t('themes.lastWinner')}</Text>
                  </View>
                  <Text style={styles.winnerUser} numberOfLines={1}>
                    @{last.winnerUsername || '—'}
                  </Text>
                  <Text style={styles.winnerTheme} numberOfLines={1}>
                    {themeTitle(t, last.key, last.tag)} · #{last.tag}
                  </Text>
                  <View style={styles.scoreLine}>
                    <StarIcon size={13} color="#E9B93C" />
                    <Text style={styles.winnerScore}>{last.winnerAverage.toFixed(1)}</Text>
                    <Text style={styles.winnerVotes}>· {t('leaderboard.votes', { count: last.winnerVotes })}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ) : (
              <View style={styles.noWinner}>
                <MedalIcon size={16} color={AppColors.textSubtle} filled={false} />
                <Text style={styles.noWinnerText}>{t('themes.noWinner', { tag: last.tag })}</Text>
              </View>
            )
          ) : null}

          {/* Bu haftanın sıralaması */}
          <Text style={styles.sectionTitle}>{t('themes.rankingTitle')}</Text>
          {theme.entries.length === 0 ? (
            <Text style={styles.emptyHint}>{t('themes.noEntries')}</Text>
          ) : (
            theme.entries.map((e) => {
              const mine = e.post.userId === me?.id;
              const medal = MEDAL[e.rank - 1];
              return (
                <TouchableOpacity key={e.post.id} activeOpacity={0.85} onPress={() => openPost(e)} style={[styles.row, mine && styles.rowMine]}>
                  {medal ? (
                    <View style={[styles.rankBadge, { backgroundColor: medal }]}>
                      <Text style={styles.rankBadgeText}>{e.rank}</Text>
                    </View>
                  ) : (
                    <Text style={styles.rowRank}>{e.rank}</Text>
                  )}
                  <FotpuImage uri={e.post.thumbnailUrl || e.post.mediaUrl} placeholderColor={e.post.placeholderColor} style={styles.rowThumb} />
                  <View style={styles.rowBody}>
                    <Text style={styles.rowUser} numberOfLines={1}>
                      @{e.post.username || '—'}{mine ? `  · ${t('leaderboard.you')}` : ''}
                    </Text>
                    <Text style={styles.rowCaption} numberOfLines={1}>{e.post.description}</Text>
                  </View>
                  <View style={styles.rowScore}>
                    <View style={styles.scoreLine}>
                      <StarIcon size={14} color="#E9B93C" />
                      <Text style={styles.rowAvg}>{e.post.averageRating.toFixed(1)}</Text>
                    </View>
                    <Text style={styles.rowVotes}>{t('leaderboard.votes', { count: e.post.totalVotes })}</Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}

          {/* Tüm katılımlar: dokununca akış gibi açılır */}
          <Text style={styles.sectionTitle}>
            {t('themes.allEntries')}
            {entries.length > 0 ? <Text style={styles.sectionCount}>  {entries.length}</Text> : null}
          </Text>
          {entries.length === 0 ? (
            <Text style={styles.emptyHint}>{t('themes.allEntriesEmpty')}</Text>
          ) : (
            <View style={styles.grid}>
              {entries.map((p) => {
                const rated = (p.totalVotes ?? 0) > 0;
                return (
                  <TouchableOpacity key={p.id} activeOpacity={0.85} onPress={() => openEntry(p.id)} style={styles.cell}>
                    <FotpuImage
                      uri={p.isVideo ? p.thumbnailUrl : p.thumbnailUrl || p.mediaUrl}
                      placeholderColor={p.placeholderColor}
                      style={styles.cellImage}
                    />
                    {p.isVideo ? (
                      <View style={styles.cellVideo}>
                        <PlayIcon size={10} />
                      </View>
                    ) : null}
                    {rated ? (
                      <View style={styles.cellScore}>
                        <StarIcon size={10} color="#FFFFFF" />
                        <Text style={styles.cellScoreText}>{(p.averageRating || 0).toFixed(1)}</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <Text style={styles.footnote}>{t('themes.howItWorks', { tag: theme.tag, min: theme.minVotes })}</Text>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: AppColors.background },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: AppColors.ink },
  loader: { marginTop: 60 },
  content: { padding: 16, paddingBottom: 32 },

  hero: { backgroundColor: '#15181D', borderRadius: 22, padding: 18 },
  heroLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroLabelText: { color: '#F2C14E', fontSize: 13, fontWeight: '800' },
  heroTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', marginTop: 6, letterSpacing: -0.5 },
  heroDesc: { color: 'rgba(255,255,255,0.75)', fontSize: 14, lineHeight: 20, marginTop: 6 },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '600' },
  joined: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  joinedText: { color: '#7BE0C3', fontSize: 13, fontWeight: '700' },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  heroActionBtn: { flex: 1, marginTop: 0 },
  entriesBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  entriesBtnDisabled: { opacity: 0.45 },
  entriesBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  joinBtn: { marginTop: 14, backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  joinBtnText: { color: '#15181D', fontSize: 15, fontWeight: '800' },

  winner: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
    backgroundColor: '#FBF4E0',
    borderRadius: 18,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F0DFAE',
  },
  winnerThumb: { width: 72, height: 90, borderRadius: 12 },
  winnerBody: { flex: 1, justifyContent: 'center' },
  winnerLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  winnerLabelText: { fontSize: 12, fontWeight: '800', color: '#9A6B00' },
  winnerUser: { fontSize: 16, fontWeight: '800', color: AppColors.ink, marginTop: 4 },
  winnerTheme: { fontSize: 12, color: AppColors.textMuted, marginTop: 1 },
  winnerScore: { fontSize: 14, fontWeight: '800', color: AppColors.ink },
  winnerVotes: { fontSize: 12, color: AppColors.textMuted },
  noWinner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: AppColors.surfaceMuted },
  noWinnerText: { flex: 1, fontSize: 13, color: AppColors.textMuted },

  sectionTitle: { fontSize: 17, fontWeight: '800', color: AppColors.ink, marginTop: 20, marginBottom: 10 },
  emptyHint: { fontSize: 13, color: AppColors.textMuted, lineHeight: 19 },
  sectionCount: { fontSize: 15, fontWeight: '700', color: AppColors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  cell: { width: CELL, height: CELL * 1.25, borderRadius: 12, overflow: 'hidden', backgroundColor: '#EFEEF5' },
  cellImage: { width: CELL, height: CELL * 1.25 },
  cellVideo: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(20,22,26,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellScore: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(20,22,26,0.6)',
  },
  cellScoreText: { fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' },
  scoreLine: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: AppColors.surface,
    borderRadius: 16,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  rowMine: { borderColor: AppColors.primary, backgroundColor: AppColors.primarySoft },
  rowRank: { width: 26, textAlign: 'center', fontSize: 16, fontWeight: '800', color: AppColors.textMuted },
  rankBadge: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rankBadgeText: { color: '#FFFFFF', fontWeight: '900', fontSize: 13 },
  rowThumb: { width: 48, height: 60, borderRadius: 10 },
  rowBody: { flex: 1 },
  rowUser: { fontSize: 14, fontWeight: '800', color: AppColors.ink },
  rowCaption: { fontSize: 12, color: AppColors.textMuted, marginTop: 2 },
  rowScore: { alignItems: 'flex-end' },
  rowAvg: { fontSize: 15, fontWeight: '800', color: AppColors.ink },
  rowVotes: { fontSize: 11, color: AppColors.textMuted },
  footnote: { fontSize: 11, color: AppColors.textSubtle, textAlign: 'center', marginTop: 14, lineHeight: 16 },

  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: AppColors.ink, textAlign: 'center' },
  darkBtn: { marginTop: 10, backgroundColor: AppColors.ink, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 12 },
  darkBtnText: { color: '#FFFFFF', fontWeight: '800' },
});
