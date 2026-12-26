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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/types/navigation';
import { useTranslation } from '@/store/languageStore';
import { useAuthStore } from '@/store/authStore';
import { postService } from '@/services/api/postService';
import { FotpuImage } from '@/components/common/FotpuImage';
import { LeaderboardDto, LeaderboardEntryDto, LeaderboardPeriod } from '@/types/post';
import { AppColors } from '@/theme/colors';
import { TrophyIcon, CrownIcon, ClockIcon, StarIcon, TrendingUpIcon, FlagIcon } from '@/components/common/Icons';

const MEDAL = ['#E9B93C', '#A8B0BA', '#C98A55'];

/** "5 sa 12 dk" / "3 gün 4 sa" — dönemin bitmesine kalan süre. */
const formatRemaining = (ms: number, t: (k: any, o?: any) => string): string => {
  if (ms <= 0) return t('leaderboard.resettingNow');
  const totalMin = Math.floor(ms / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return t('leaderboard.daysHours', { d: days, h: hours });
  if (hours > 0) return t('leaderboard.hoursMins', { h: hours, m: mins });
  return t('leaderboard.mins', { m: Math.max(1, mins) });
};

/**
 * Sıralama: günün / haftanın / ayın en iyi gönderileri.
 * - Dönem bitince sıfırlanır (geri sayım gösterilir), herkesin her gün yeni şansı olur.
 * - İlk üç podyumda, gerisi liste; kendi gönderin vurgulanır.
 * - Sıra ağırlıklı ortalamaya göredir (sunucu), ekranda gönderinin gerçek ortalaması ve oy sayısı görünür.
 */
export const LeaderboardScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isFocused = useIsFocused();
  const me = useAuthStore((s) => s.user);

  const [period, setPeriod] = useState<LeaderboardPeriod>(0);
  const [data, setData] = useState<LeaderboardDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(Date.now());
  const requestRef = useRef(0);

  const load = useCallback(
    async (p: LeaderboardPeriod, mode: 'initial' | 'refresh' = 'initial') => {
      const id = ++requestRef.current;
      mode === 'refresh' ? setRefreshing(true) : setLoading(true);
      setError(false);
      try {
        const res = await postService.getLeaderboard(p);
        if (id === requestRef.current) setData(res);
      } catch {
        if (id === requestRef.current) setError(true);
      } finally {
        if (id === requestRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    []
  );

  // Sekmeye her gelişte ve dönem değişince tazele (puanlar sürekli değişiyor)
  useEffect(() => {
    if (isFocused) load(period);
  }, [isFocused, period, load]);

  // Geri sayım dakikada bir; dönem bittiğinde yeni dönemi çek
  useEffect(() => {
    if (!isFocused) return;
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [isFocused]);
  const resetsAt = data ? new Date(data.resetsAt).getTime() : 0;
  useEffect(() => {
    if (data && isFocused && now >= resetsAt) load(period);
  }, [now, resetsAt, data, isFocused, period, load]);

  const entries = data?.period === period ? data.entries : [];
  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);
  const myBest = entries.find((e) => e.post.userId === me?.id);

  const openPost = (e: LeaderboardEntryDto) =>
    navigation.navigate('OutfitDetail', {
      outfitId: e.post.id,
      initialOutfit: { ...(e.post as any), userRating: e.post.myRating ?? undefined },
    });

  const periods: Array<{ key: LeaderboardPeriod; label: string }> = [
    { key: 0, label: t('leaderboard.today') },
    { key: 1, label: t('leaderboard.week') },
    { key: 2, label: t('leaderboard.month') },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={AppColors.background} />
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.titleBadge}>
            <TrophyIcon size={20} color="#B8860B" filled />
          </View>
          <Text style={styles.title}>{t('leaderboard.title')}</Text>
        </View>
        {data && data.period === period ? (
          <View style={styles.timerPill}>
            <ClockIcon size={14} color={AppColors.inkSoft} />
            <Text style={styles.timerText}>{formatRemaining(resetsAt - now, t)}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.segment}>
        {periods.map((p) => {
          const on = p.key === period;
          return (
            <TouchableOpacity
              key={p.key}
              activeOpacity={0.85}
              onPress={() => setPeriod(p.key)}
              style={[styles.segmentItem, on && styles.segmentItemOn]}
            >
              <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{p.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(period, 'refresh')} tintColor={AppColors.primary} />}
      >
        {myBest ? (
          <TouchableOpacity activeOpacity={0.85} onPress={() => openPost(myBest)} style={styles.meBanner}>
            <TrendingUpIcon size={18} color={AppColors.primaryDark} />
            <Text style={styles.meBannerText}>{t('leaderboard.youAreRank', { rank: myBest.rank })}</Text>
          </TouchableOpacity>
        ) : null}

        {loading && entries.length === 0 ? (
          <ActivityIndicator style={styles.loader} color={AppColors.primary} />
        ) : error && entries.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{t('leaderboard.loadError')}</Text>
            <TouchableOpacity onPress={() => load(period)} style={styles.emptyBtn}>
              <Text style={styles.emptyBtnText}>{t('upload.retry')}</Text>
            </TouchableOpacity>
          </View>
        ) : entries.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <FlagIcon size={30} color={AppColors.primary} />
            </View>
            <Text style={styles.emptyTitle}>{t('leaderboard.emptyTitle')}</Text>
            <Text style={styles.emptyHint}>{t('leaderboard.emptyHint', { min: data?.minVotes ?? 2 })}</Text>
            <TouchableOpacity onPress={() => navigation.navigate('UploadOutfit')} style={styles.emptyBtn}>
              <Text style={styles.emptyBtnText}>{t('leaderboard.shareCta')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Podyum: 2 - 1 - 3 */}
            <View style={styles.podium}>
              {[podium[1], podium[0], podium[2]].map((e, i) =>
                e ? (
                  <PodiumItem key={e.post.id} entry={e} first={i === 1} isMine={e.post.userId === me?.id} onPress={() => openPost(e)} t={t} />
                ) : (
                  <View key={`empty-${i}`} style={styles.podiumSlot} />
                )
              )}
            </View>

            {rest.map((e) => {
              const mine = e.post.userId === me?.id;
              return (
                <TouchableOpacity key={e.post.id} activeOpacity={0.85} onPress={() => openPost(e)} style={[styles.row, mine && styles.rowMine]}>
                  <Text style={styles.rowRank}>{e.rank}</Text>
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
            })}

            <Text style={styles.footnote}>{t('leaderboard.howItWorks', { min: data?.minVotes ?? 2 })}</Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const PodiumItem: React.FC<{
  entry: LeaderboardEntryDto;
  first: boolean;
  isMine: boolean;
  onPress: () => void;
  t: (k: any, o?: any) => string;
}> = ({ entry, first, isMine, onPress, t }) => {
  const color = MEDAL[entry.rank - 1] ?? AppColors.border;
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={[styles.podiumSlot, first && styles.podiumFirst]}>
      {first ? (
        <View style={styles.crown}>
          <CrownIcon size={26} color={MEDAL[0]} />
        </View>
      ) : null}
      <View style={[styles.podiumImgWrap, { borderColor: color }, first && styles.podiumImgFirst]}>
        <FotpuImage uri={entry.post.thumbnailUrl || entry.post.mediaUrl} placeholderColor={entry.post.placeholderColor} style={StyleSheet.absoluteFill} />
        <View style={[styles.medal, { backgroundColor: color }]}>
          <Text style={styles.medalText}>{entry.rank}</Text>
        </View>
      </View>
      <Text style={styles.podiumUser} numberOfLines={1}>
        @{entry.post.username || '—'}
      </Text>
      {isMine ? <Text style={styles.podiumMine}>{t('leaderboard.you')}</Text> : null}
      <View style={[styles.scoreLine, styles.podiumScore]}>
        <StarIcon size={15} color="#E9B93C" />
        <Text style={styles.podiumAvg}>{entry.post.averageRating.toFixed(1)}</Text>
      </View>
      <Text style={styles.podiumVotes}>{t('leaderboard.votes', { count: entry.post.totalVotes })}</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: AppColors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleBadge: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#FBF1D3', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: AppColors.ink, letterSpacing: -0.5 },
  timerPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: AppColors.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: AppColors.border },
  timerText: { fontSize: 12, fontWeight: '700', color: AppColors.inkSoft },
  segment: { flexDirection: 'row', marginHorizontal: 16, backgroundColor: AppColors.surfaceMuted, borderRadius: 14, padding: 4 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segmentItemOn: { backgroundColor: AppColors.ink },
  segmentText: { fontSize: 14, fontWeight: '700', color: AppColors.textMuted },
  segmentTextOn: { color: '#FFFFFF' },
  content: { padding: 16, paddingBottom: 32 },
  loader: { marginTop: 60 },
  meBanner: { flexDirection: 'row', gap: 8, justifyContent: 'center', backgroundColor: AppColors.primarySoft, borderRadius: 14, padding: 12, marginBottom: 12, alignItems: 'center' },
  meBannerText: { color: AppColors.primaryDark, fontWeight: '800', fontSize: 14 },

  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 4, marginBottom: 18 },
  podiumSlot: { width: '31%', alignItems: 'center' },
  podiumFirst: { marginBottom: 14 },
  crown: { marginBottom: 4 },
  scoreLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  podiumScore: { marginTop: 2 },
  podiumImgWrap: { width: '100%', aspectRatio: 4 / 5, borderRadius: 18, borderWidth: 3, overflow: 'hidden', backgroundColor: AppColors.surfaceMuted },
  podiumImgFirst: { borderWidth: 4 },
  medal: {
    position: 'absolute',
    left: 6,
    top: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalText: { color: '#FFFFFF', fontWeight: '900', fontSize: 13 },
  podiumUser: { marginTop: 8, fontSize: 13, fontWeight: '800', color: AppColors.ink, maxWidth: '100%' },
  podiumMine: { fontSize: 11, fontWeight: '800', color: AppColors.primary },
  podiumAvg: { fontSize: 15, fontWeight: '800', color: AppColors.ink },
  podiumVotes: { fontSize: 11, color: AppColors.textMuted },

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
  rowRank: { width: 24, textAlign: 'center', fontSize: 16, fontWeight: '800', color: AppColors.textMuted },
  rowThumb: { width: 48, height: 60, borderRadius: 10 },
  rowBody: { flex: 1 },
  rowUser: { fontSize: 14, fontWeight: '800', color: AppColors.ink },
  rowCaption: { fontSize: 12, color: AppColors.textMuted, marginTop: 2 },
  rowScore: { alignItems: 'flex-end' },
  rowAvg: { fontSize: 15, fontWeight: '800', color: AppColors.ink },
  rowVotes: { fontSize: 11, color: AppColors.textMuted },
  footnote: { fontSize: 11, color: AppColors.textSubtle, textAlign: 'center', marginTop: 12, lineHeight: 16 },

  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 24, gap: 8 },
  emptyIcon: { width: 64, height: 64, borderRadius: 20, backgroundColor: AppColors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: AppColors.ink, textAlign: 'center' },
  emptyHint: { fontSize: 13, color: AppColors.textMuted, textAlign: 'center', lineHeight: 19 },
  emptyBtn: { marginTop: 10, backgroundColor: AppColors.ink, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 12 },
  emptyBtnText: { color: '#FFFFFF', fontWeight: '800' },
});
