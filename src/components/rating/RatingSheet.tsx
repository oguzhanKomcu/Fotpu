import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  StyleSheet,
  PanResponder,
  Animated,
  TouchableOpacity,
  ActivityIndicator,
  LayoutChangeEvent,
  Easing,
} from 'react-native';
import { useTranslation } from '@/store/languageStore';
import { getRatingTier, snapScore, normalizeRating } from '@/utils/rating';
import { RULES } from '@/constants/rules';
import { AppColors } from '@/theme/colors';
import { ratingService } from '@/services/api/ratingService';
import { RatingSummary } from '@/types/rating';
import { FotpuImage } from '../common/FotpuImage';

export interface RatingSheetPost {
  id: string;
  averageRating?: number | null;
  totalVotes?: number | null;
  userRating?: number | null;
  isOwner?: boolean;
  thumbnailUrl?: string | null;
  mediaUrl?: string | null;
  placeholderColor?: string | null;
  isVideo?: boolean;
}

interface RatingSheetProps {
  visible: boolean;
  post: RatingSheetPost | null;
  onSubmit: (score: number) => Promise<void> | void;
  onRemove?: () => Promise<void> | void;
  onClose: () => void;
}

const MIN = RULES.ratings.min;
const MAX = RULES.ratings.max;
const QUICK = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Kombin puanlama ekranı.
 *
 * Akış: (1) kullanıcı puanını seçer → (2) gönderir → (3) topluluk ortalaması ve 1–10 dağılımı açılır.
 * Topluluk sonucu oy vermeden GÖSTERİLMEZ: insanlar ortalamaya bakıp ona göre puan vermesin (sürü etkisi).
 * Kurallar sunucuyla aynı: 1–10 arası, 0.5 adım, kullanıcı başına tek oy (güncellenebilir/geri çekilebilir),
 * kendi kombinine puan yok.
 */
export const RatingSheet: React.FC<RatingSheetProps> = ({ visible, post, onSubmit, onRemove, onClose }) => {
  const { t } = useTranslation();
  // Bu oturumda verilen puan (prop'taki post anlık görüntü olduğu için ayrıca tutulur)
  const [submittedScore, setSubmittedScore] = useState<number | null>(null);
  const savedScore = submittedScore ?? post?.userRating ?? null;
  const hasVoted = savedScore != null;
  const [score, setScore] = useState<number>(post?.userRating ?? 7);
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState<RatingSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [revealed, setRevealed] = useState(hasVoted);
  const [trackWidth, setTrackWidth] = useState(0);

  const sheetY = useRef(new Animated.Value(400)).current;
  const scoreScale = useRef(new Animated.Value(1)).current;
  const reveal = useRef(new Animated.Value(hasVoted ? 1 : 0)).current;
  const lastSnapped = useRef(score);

  const tier = getRatingTier(score);

  // Açılışta durumu sıfırla
  useEffect(() => {
    if (!visible || !post) return;
    const initial = post.userRating ?? 7;
    setScore(initial);
    lastSnapped.current = initial;
    setRevealed(post.userRating != null);
    reveal.setValue(post.userRating != null ? 1 : 0);
    setSummary(null);
    setSubmittedScore(null);
    sheetY.setValue(400);
    Animated.spring(sheetY, { toValue: 0, useNativeDriver: true, bounciness: 4, speed: 14 }).start();
    if (post.userRating != null) loadSummary(post.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, post?.id]);

  const loadSummary = async (postId: string) => {
    if (!UUID_RE.test(postId)) return;
    setSummaryLoading(true);
    try {
      setSummary(await ratingService.getSummary(postId));
    } catch {
      setSummary(null);
    } finally {
      setSummaryLoading(false);
    }
  };

  const pulse = () => {
    scoreScale.setValue(1.12);
    Animated.spring(scoreScale, { toValue: 1, useNativeDriver: true, bounciness: 12, speed: 24 }).start();
  };

  const updateFromX = (x: number) => {
    if (trackWidth <= 0) return;
    const ratio = Math.min(1, Math.max(0, x / trackWidth));
    const next = snapScore(MIN + ratio * (MAX - MIN));
    if (next !== lastSnapped.current) {
      lastSnapped.current = next;
      setScore(next);
      // Seviye değiştiğinde küçük bir "zıplama" hissi
      if (getRatingTier(next).key !== getRatingTier(score).key) pulse();
    }
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => updateFromX(e.nativeEvent.locationX),
        onPanResponderMove: (e) => updateFromX(e.nativeEvent.locationX),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trackWidth, score]
  );

  const handleSubmit = async () => {
    if (!post || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(score);
      setSubmittedScore(score);
      setRevealed(true);
      Animated.timing(reveal, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      await loadSummary(post.id);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async () => {
    if (!post || !onRemove) return;
    setSubmitting(true);
    try {
      await onRemove();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  if (!post) return null;

  const fill = (score - MIN) / (MAX - MIN);
  const average = summary?.averageRating ?? normalizeRating(post.averageRating) ?? 0;
  const votes = summary?.totalVotes ?? post.totalVotes ?? 0;
  const distribution = summary?.distribution ?? [];
  const maxBucket = Math.max(1, ...distribution);
  const avgTier = getRatingTier(average || 0);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <Animated.View style={[styles.sheet, { transform: [{ translateY: sheetY }] }]}>
        <View style={styles.grabber} />

        <View style={styles.headerRow}>
          <FotpuImage
            uri={post.thumbnailUrl || (post.isVideo ? null : post.mediaUrl)}
            placeholderColor={post.placeholderColor}
            style={styles.thumb}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{t('rating.title')}</Text>
            <Text style={styles.subtitle}>{t('rating.subtitle')}</Text>
          </View>
        </View>

        {/* Büyük puan + seviye */}
        <View style={styles.scoreBlock}>
          <Animated.Text style={[styles.scoreText, { color: tier.color, transform: [{ scale: scoreScale }] }]}>
            {score.toFixed(1)}
          </Animated.Text>
          <View style={[styles.tierBadge, { backgroundColor: tier.color + '1A' }]}>
            <Text style={styles.tierEmoji}>{tier.emoji}</Text>
            <Text style={[styles.tierLabel, { color: tier.color }]}>{t(tier.labelKey as any)}</Text>
          </View>
        </View>

        {/* Kaydırıcı (0.5 adım) */}
        <View
          style={styles.trackHit}
          onLayout={(e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width)}
          {...pan.panHandlers}
        >
          <View style={styles.track} pointerEvents="none">
            <View style={[styles.trackFill, { width: `${fill * 100}%`, backgroundColor: tier.color }]} />
            {QUICK.map((n) => (
              <View key={n} style={[styles.tick, { left: `${((n - MIN) / (MAX - MIN)) * 100}%` }, n <= score && styles.tickOn]} />
            ))}
          </View>
          <View
            pointerEvents="none"
            style={[styles.knob, { left: trackWidth * fill - 14, borderColor: tier.color }]}
          />
        </View>

        {/* Hızlı seçim */}
        <View style={styles.quickRow}>
          {QUICK.map((n) => {
            const on = Math.floor(score) === n;
            return (
              <TouchableOpacity
                key={n}
                onPress={() => {
                  lastSnapped.current = n;
                  setScore(n);
                  pulse();
                }}
                style={[styles.quick, on && { backgroundColor: tier.color }]}
              >
                <Text style={[styles.quickText, on && styles.quickTextOn]}>{n}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleSubmit}
          disabled={submitting || score === savedScore}
          style={[styles.submit, { backgroundColor: AppColors.ink }, (submitting || score === savedScore) && styles.submitDisabled]}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.submitText}>{hasVoted ? t('rating.update') : t('rating.submit')}</Text>
          )}
        </TouchableOpacity>

        {/* Topluluk sonucu: sadece oy verdikten sonra */}
        {revealed ? (
          <Animated.View
            style={[
              styles.community,
              { opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] },
            ]}
          >
            <View style={styles.communityHeader}>
              <Text style={styles.communityLabel}>{t('rating.community')}</Text>
              <Text style={styles.communityVotes}>{t('rating.votes', { count: votes })}</Text>
            </View>
            <View style={styles.communityScoreRow}>
              <Text style={[styles.communityScore, { color: avgTier.color }]}>{average ? average.toFixed(1) : '–'}</Text>
              <Text style={styles.communityTier}>
                {avgTier.emoji} {t(avgTier.labelKey as any)}
              </Text>
            </View>
            {summaryLoading ? (
              <ActivityIndicator color={AppColors.primary} style={{ marginTop: 8 }} />
            ) : distribution.length === 10 ? (
              <View style={styles.histogram}>
                {distribution.map((count, i) => {
                  const bucket = i + 1;
                  const mine = summary?.myScore != null && Math.floor(summary.myScore) === bucket;
                  return (
                    <View key={bucket} style={styles.barCol}>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.bar,
                            {
                              height: `${Math.max(4, (count / maxBucket) * 100)}%`,
                              backgroundColor: mine ? getRatingTier(bucket).color : AppColors.border,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.barLabel, mine && { color: AppColors.ink, fontWeight: '800' }]}>{bucket}</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
            {hasVoted && onRemove ? (
              <TouchableOpacity onPress={handleRemove} disabled={submitting} style={styles.removeBtn}>
                <Text style={styles.removeText}>{t('rating.remove')}</Text>
              </TouchableOpacity>
            ) : null}
          </Animated.View>
        ) : (
          <Text style={styles.hint}>{votes > 0 ? t('rating.revealHint') : t('rating.noVotesYet')}</Text>
        )}
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(20,22,26,0.45)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: AppColors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingBottom: 32,
    paddingTop: 10,
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: AppColors.border, marginBottom: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 48, height: 60, borderRadius: 10 },
  title: { fontSize: 18, fontWeight: '800', color: AppColors.ink },
  subtitle: { fontSize: 13, color: AppColors.textMuted, marginTop: 2 },
  scoreBlock: { alignItems: 'center', marginTop: 18, marginBottom: 10 },
  scoreText: { fontSize: 64, fontWeight: '900', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  tierBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  tierEmoji: { fontSize: 16 },
  tierLabel: { fontSize: 14, fontWeight: '800' },
  trackHit: { height: 44, justifyContent: 'center', marginTop: 8 },
  track: { height: 10, borderRadius: 5, backgroundColor: AppColors.surfaceMuted, overflow: 'visible' },
  trackFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 5 },
  tick: { position: 'absolute', top: 3, width: 4, height: 4, marginLeft: -2, borderRadius: 2, backgroundColor: AppColors.textSubtle },
  tickOn: { backgroundColor: 'rgba(255,255,255,0.85)' },
  knob: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  quickRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  quick: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: AppColors.surfaceMuted },
  quickText: { fontSize: 13, fontWeight: '800', color: AppColors.inkSoft },
  quickTextOn: { color: '#FFFFFF' },
  submit: { marginTop: 20, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  submitDisabled: { opacity: 0.45 },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  hint: { textAlign: 'center', color: AppColors.textMuted, fontSize: 13, marginTop: 14 },
  community: { marginTop: 18, padding: 16, borderRadius: 18, backgroundColor: AppColors.background },
  communityHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  communityLabel: { fontSize: 13, fontWeight: '800', color: AppColors.inkSoft },
  communityVotes: { fontSize: 13, color: AppColors.textMuted },
  communityScoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 4 },
  communityScore: { fontSize: 34, fontWeight: '900' },
  communityTier: { fontSize: 14, fontWeight: '700', color: AppColors.inkSoft },
  histogram: { flexDirection: 'row', height: 72, marginTop: 10, gap: 6 },
  barCol: { flex: 1, alignItems: 'center' },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 4 },
  barLabel: { fontSize: 10, color: AppColors.textMuted, marginTop: 4 },
  removeBtn: { alignSelf: 'center', marginTop: 12, paddingVertical: 4 },
  removeText: { color: AppColors.danger, fontSize: 13, fontWeight: '700' },
});
