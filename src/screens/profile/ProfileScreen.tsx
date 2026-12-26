import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  StatusBar,
  RefreshControl,
  ActivityIndicator,
  Share,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useUserStore } from '@/store/userStore';
import { useAuthStore } from '@/store/authStore';
import { useTranslation } from '@/store/languageStore';
import { i18n } from '@/localization/i18n';
import { appLocale } from '@/utils/timeAgo';
import { FotpuImage } from '@/components/common/FotpuImage';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ProfileStackParamList, RootStackParamList } from '@/types/navigation';
import { userService } from '@/services/api/userService';
import { postService } from '@/services/api/postService';
import { socialService } from '@/services/api/socialService';
import { userProfileCache } from '@/services/cache/userProfileCache';
import { UserProfileDto } from '@/types/user';
import { ExtendedPostDto } from '@/services/mock/testData';
import Svg, { Path } from 'react-native-svg';
import LinearGradient from 'react-native-linear-gradient';
import { StarIcon, LockIcon, BookmarkIcon, CameraIcon, MedalIcon, PlayIcon, ChevronLeftIcon, SendIcon, PencilIcon } from '@/components/common/Icons';
import { ThemeResultDto } from '@/types/post';
import { useOutfitStore } from '@/store/outfitStore';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<any>>();
  const route = useRoute<RouteProp<RootStackParamList, 'UserProfile'>>();
  const currentUser = useAuthStore((state) => state.user);
  const { t } = useTranslation();

  const targetUserId = route.params?.userId;
  const isMe = !targetUserId || targetUserId === currentUser?.id;

  const {
    profile: myProfile,
    userPosts: myPosts,
    activeTab,
    fetchProfile: fetchMyProfile,
    fetchUserPosts: fetchMyPosts,
    setActiveTab,
  } = useUserStore();

  const [isRefreshing, setIsRefreshing] = useState(false);

  // Other user state
  const [otherProfile, setOtherProfile] = useState<UserProfileDto | null>(() => {
    if (!targetUserId) return null;
    const cached = userProfileCache.get(targetUserId);
    if (cached) {
      return {
        id: targetUserId,
        username: cached.username,
        fullName: cached.fullName,
        profilePictureUrl: cached.userAvatarUrl,
        createdAt: '',
        isActive: true,
        followersCount: 0,
        followingCount: 0,
        userScore: 0,
      };
    }
    return null;
  });
  const [otherPosts, setOtherPosts] = useState<ExtendedPostDto[]>([]);
  const [isFollowing, setIsFollowing] = useState(false);
  const [isFollowLoading, setIsFollowLoading] = useState(false);

  const loadData = async () => {
    if (isMe) {
      await Promise.allSettled([
        fetchMyProfile(currentUser?.id),
        fetchMyPosts(currentUser?.id),
      ]);
    } else if (targetUserId) {
      // Fetch target user profile
      try {
        const prof = await userService.getUserProfile(targetUserId);
        if (prof) {
          setOtherProfile(prof);
          userProfileCache.set(targetUserId, {
            id: prof.id || targetUserId,
            username: prof.username || prof.fullName || '',
            userAvatarUrl: prof.profilePictureUrl,
          });
        }
      } catch {
        // Silently ignore
      }

      // Fetch target user posts
      try {
        const response = await postService.getFeed(1, 50);
        if (response.value?.items) {
          const matching = response.value.items.filter((i) => i.userId === targetUserId);
          const mapped: ExtendedPostDto[] = matching.map((item) => ({
            ...item,
            username: otherProfile?.username || item.username,
            userAvatarUrl: otherProfile?.profilePictureUrl || item.userAvatarUrl,
            averageRating: item.averageRating ?? 0,
            totalVotes: item.totalVotes ?? 0,
            comments: [],
            commentsCount: 0,
            topComments: [],
            isSaved: false,
            isLiked: false,
          }));
          setOtherPosts(mapped);
        }
      } catch {
        // Silently ignore
      }

      // Check following status
      if (currentUser?.id) {
        try {
          const followRes = await socialService.getFollowing(currentUser.id, 1, 100);
          if (followRes.items) {
            const f = followRes.items.some(
              (u: any) => u.userId === targetUserId || u.id === targetUserId
            );
            setIsFollowing(f);
          }
        } catch {
          // Silently ignore
        }
      }
    }
  };

  useEffect(() => {
    loadData();
  }, [targetUserId, currentUser?.id]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  };

  const handleToggleFollow = async () => {
    if (!currentUser?.id || !targetUserId || isFollowLoading) return;
    const nextState = !isFollowing;
    setIsFollowing(nextState);
    setIsFollowLoading(true);

    setOtherProfile((prev) =>
      prev
        ? {
            ...prev,
            followersCount: Math.max(
              0,
              (prev.followersCount ?? 0) + (nextState ? 1 : -1)
            ),
          }
        : prev
    );

    try {
      if (nextState) {
        await socialService.followUser({
          followerId: currentUser.id,
          followingId: targetUserId,
        });
      } else {
        await socialService.unfollowUser({
          followerId: currentUser.id,
          followingId: targetUserId,
        });
      }
    } catch {
      // Revert on failure
      setIsFollowing(!nextState);
      setOtherProfile((prev) =>
        prev
          ? {
              ...prev,
              followersCount: Math.max(
                0,
                (prev.followersCount ?? 0) + (nextState ? -1 : 1)
              ),
            }
          : prev
      );
    } finally {
      setIsFollowLoading(false);
    }
  };

  const activeUser = isMe ? (myProfile || currentUser) : (otherProfile || {
    id: targetUserId || '',
    username: route.params?.username || '',
    fullName: null,
    profilePictureUrl: null,
    createdAt: '',
    isActive: true,
    followersCount: 0,
    followingCount: 0,
    userScore: 0,
  });

  // Haftalık tema rozetleri (kazanılan haftalar); herkes görebilir
  const [badges, setBadges] = useState<ThemeResultDto[]>([]);
  const badgeUserId = activeUser?.id;
  useEffect(() => {
    if (!badgeUserId) return;
    let alive = true;
    postService.getThemeBadges(badgeUserId).then((b) => alive && setBadges(b)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [badgeUserId]);

  // Kaydedilenler sekmesi sadece kendi profilinde var; liste sunucuda kullanıcıya özel, başkası göremez.
  const [gridTab, setGridTab] = useState<'posts' | 'saved'>('posts');
  const savedItems = useOutfitStore((st) => st.savedItems);
  const isSavedLoading = useOutfitStore((st) => st.isSavedLoading);
  const fetchSaved = useOutfitStore((st) => st.fetchSaved);
  useEffect(() => {
    if (isMe && gridTab === 'saved') fetchSaved();
  }, [isMe, gridTab, fetchSaved]);
  const showSaved = isMe && gridTab === 'saved';
  const activePosts = showSaved ? savedItems : isMe ? myPosts : otherPosts;

  const postCount = isMe ? myPosts.length : otherPosts.length;
  const score = activeUser?.userScore ?? 0;
  const ratersCount = activeUser?.ratersCount ?? 0;
  const profileLink = `https://fotpu.app/profile/${activeUser?.username || ''}`;
  const openFollowList = (initialTab: 'followers' | 'following') =>
    navigation.navigate('FollowList', {
      initialTab,
      userId: activeUser?.id,
      username: activeUser?.username || undefined,
    });
  const handleShareProfile = () => {
    Share.share({ message: profileLink }).catch(() => undefined);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F3EFFF" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={styles.scrollContainer}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} colors={['#6C4CF5']} tintColor="#6C4CF5" />
        }
      >
        {/* Yumuşak mor zemin; avatar ortada, zeminin altına taşar */}
        <LinearGradient colors={['#F3EFFF', '#FFFFFF']} style={styles.hero}>
          <View style={styles.topBar}>
            {!isMe ? (
              <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.goBack()} style={styles.roundBtn} hitSlop={8}>
                <ChevronLeftIcon size={22} color="#14161A" />
              </TouchableOpacity>
            ) : (
              <View style={styles.roundBtnPlaceholder} />
            )}
            <View style={styles.topBarRight}>
              <TouchableOpacity activeOpacity={0.7} onPress={handleShareProfile} style={styles.roundBtn} hitSlop={8} accessibilityLabel={t('profile.shareProfile')}>
                <SendIcon size={18} color="#14161A" />
              </TouchableOpacity>
              {isMe ? (
                <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.navigate('Settings')} style={styles.roundBtn} hitSlop={8} accessibilityLabel={t('settings.title')}>
                  <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <Path d="M4 7h16M4 12h16M4 17h16" stroke="#14161A" strokeWidth="2" strokeLinecap="round" />
                  </Svg>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <View style={styles.avatarRing}>
            <View style={styles.avatarInner}>
              <FotpuImage uri={activeUser?.profilePictureUrl} style={styles.avatarImage} />
            </View>
          </View>
        </LinearGradient>

        <View style={styles.identity}>
          <Text style={styles.nameText} numberOfLines={1}>
            {activeUser?.fullName || activeUser?.username || ''}
          </Text>
          {activeUser?.username ? <Text style={styles.usernameText}>@{activeUser.username}</Text> : null}
          {activeUser?.bio ? (
            <Text style={styles.bioText} numberOfLines={3}>
              {activeUser.bio}
            </Text>
          ) : null}
        </View>

        {/* Puan kartı: ortalama puan en önde, altında kaç kişinin puanladığı ve sayılar */}
        <View style={styles.scoreCard}>
          {score > 0 ? (
            <>
              <View style={styles.scoreMain}>
                <StarIcon size={26} color="#F4603F" />
                <Text style={styles.scoreBig}>{score.toFixed(1)}</Text>
              </View>
              <Text style={styles.scoreCaption}>
                {t('profile.scoreTitle')}
                {ratersCount > 0 ? (
                  <Text style={styles.scoreCaptionStrong}>
                    {'  ·  '}
                    {t('profile.ratersCount', { count: formatCount(ratersCount) })}
                  </Text>
                ) : null}
              </Text>
            </>
          ) : (
            <View style={styles.noScore}>
              <StarIcon size={18} color="#C9BFFB" />
              <Text style={styles.noScoreText}>{t('profile.noRatingsYet')}</Text>
            </View>
          )}

          <View style={styles.scoreDivider} />

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>{formatCount(postCount)}</Text>
              <Text style={styles.statLabel}>{t('profile.postsStat')}</Text>
            </View>
            <View style={styles.statSep} />
            <TouchableOpacity activeOpacity={0.6} onPress={() => openFollowList('followers')} style={styles.statBox}>
              <Text style={styles.statNumber}>{formatCount(activeUser?.followersCount ?? 0)}</Text>
              <Text style={styles.statLabel}>{t('profile.followers')}</Text>
            </TouchableOpacity>
            <View style={styles.statSep} />
            <TouchableOpacity activeOpacity={0.6} onPress={() => openFollowList('following')} style={styles.statBox}>
              <Text style={styles.statNumber}>{formatCount(activeUser?.followingCount ?? 0)}</Text>
              <Text style={styles.statLabel}>{t('profile.following')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Haftalık tema rozetleri */}
        {badges.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgesRow}>
            {badges.map((b) => (
              <TouchableOpacity
                key={b.weekStart}
                activeOpacity={0.85}
                disabled={!b.winnerPostId}
                onPress={() => b.winnerPostId && navigation.navigate('OutfitDetail', { outfitId: b.winnerPostId })}
                style={styles.badgeChip}
              >
                <MedalIcon size={16} />
                <Text style={styles.badgeChipText}>{t('themes.badgeWinner', { tag: b.tag })}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}

        {/* Eylem */}
        <View style={styles.actionsRow}>
          {isMe ? (
            <TouchableOpacity activeOpacity={0.75} onPress={() => navigation.navigate('EditProfile')} style={[styles.actionBtn, styles.actionBtnMuted]}>
              <PencilIcon size={14} color="#14161A" />
              <Text style={styles.actionBtnMutedText}>{t('profile.editProfile')}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleToggleFollow}
              disabled={isFollowLoading}
              style={[styles.actionBtn, isFollowing ? styles.actionBtnMuted : styles.actionBtnPrimary]}
            >
              {isFollowLoading ? (
                <ActivityIndicator size="small" color={isFollowing ? '#14161A' : '#FFFFFF'} />
              ) : (
                <Text style={isFollowing ? styles.actionBtnMutedText : styles.actionBtnPrimaryText}>
                  {isFollowing ? t('common.following') : t('common.follow')}
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>

        {/* Sekmeler: hap şeklinde, yazılı */}
        {isMe ? (
          <View style={styles.segment}>
            {(['posts', 'saved'] as const).map((key) => {
              const active = gridTab === key;
              return (
                <TouchableOpacity
                  key={key}
                  activeOpacity={0.8}
                  onPress={() => setGridTab(key)}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {key === 'posts' ? t('profile.postsTab') : t('profile.savedTab')}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (
          <Text style={styles.sectionTitle}>{t('profile.postsTab')}</Text>
        )}
        {showSaved ? (
          <View style={styles.savedHintRow}>
            <LockIcon size={12} color="#6B7280" />
            <Text style={styles.savedHint}>{t('profile.savedPrivateHint')}</Text>
          </View>
        ) : null}

        {activePosts.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              {showSaved ? (
                <BookmarkIcon size={28} color="#6C4CF5" strokeWidth={1.8} />
              ) : (
                <CameraIcon size={28} color="#6C4CF5" strokeWidth={1.8} />
              )}
            </View>
            <Text style={styles.emptyTitle}>
              {showSaved
                ? isSavedLoading
                  ? t('common.loading')
                  : t('profile.noSavedYet')
                : t('profile.noOutfitsYet')}
            </Text>
            {isMe && !showSaved ? (
              <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('UploadOutfit')} style={styles.emptyCta}>
                <Text style={styles.emptyCtaText}>{t('profile.firstPostCta')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <View style={styles.grid}>
            {activePosts.map((item) => {
              const thumb = item.isVideo ? item.thumbnailUrl : item.mediaUrl || item.thumbnailUrl;
              const rated = (item.totalVotes ?? 0) > 0;
              return (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('OutfitDetail', { outfitId: item.id, initialOutfit: item })}
                  style={styles.gridCell}
                >
                  <FotpuImage uri={thumb} placeholderColor={item.placeholderColor} style={styles.gridImage} />
                  {item.isVideo ? (
                    <View style={styles.cellVideo}>
                      <PlayIcon size={10} />
                    </View>
                  ) : null}
                  {rated ? (
                    <View style={styles.cellScore}>
                      <StarIcon size={10} color="#FFFFFF" />
                      <Text style={styles.cellScoreText}>{(item.averageRating || 0).toFixed(1)}</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const formatCount = (n: number): string => {
  if (n >= 1_000_000) return i18n.t('common.millions', { count: (n / 1_000_000).toFixed(1).replace(/\.0$/, '') });
  if (n >= 10_000) return i18n.t('common.thousands', { count: (n / 1_000).toFixed(1).replace(/\.0$/, '') });
  return n.toLocaleString(appLocale());
};

const GRID_PAD = 12;
const GRID_GAP = 4;
const CELL = (SCREEN_WIDTH - GRID_PAD * 2 - GRID_GAP * 2) / 3;
const AVATAR = 112;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContainer: { flex: 1 },

  hero: { alignItems: 'center', paddingBottom: 4 },
  topBar: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  topBarRight: { flexDirection: 'row', gap: 8 },
  roundBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundBtnPlaceholder: { width: 38, height: 38 },
  avatarRing: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    padding: 3,
    backgroundColor: '#6C4CF5',
    marginTop: 4,
  },
  avatarInner: { flex: 1, borderRadius: AVATAR / 2, padding: 3, backgroundColor: '#FFFFFF' },
  avatarImage: { width: AVATAR - 12, height: AVATAR - 12, borderRadius: (AVATAR - 12) / 2 },

  identity: { alignItems: 'center', paddingHorizontal: 32, marginTop: 12 },
  nameText: { fontSize: 22, fontWeight: '800', color: '#14161A', letterSpacing: -0.3 },
  usernameText: { marginTop: 2, fontSize: 14, color: '#6B7280' },
  bioText: { marginTop: 10, fontSize: 14.5, lineHeight: 20, color: '#3A3F47', textAlign: 'center' },

  scoreCard: {
    marginHorizontal: 16,
    marginTop: 18,
    paddingTop: 16,
    borderRadius: 20,
    backgroundColor: '#F7F5FF',
    borderWidth: 1,
    borderColor: '#ECE7FF',
    alignItems: 'center',
  },
  scoreMain: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scoreBig: { fontSize: 44, lineHeight: 50, fontWeight: '800', color: '#14161A', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  scoreCaption: { marginTop: 2, fontSize: 13.5, color: '#6B7280' },
  scoreCaptionStrong: { color: '#14161A', fontWeight: '700' },
  noScore: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  noScoreText: { fontSize: 14.5, color: '#6B7280', fontWeight: '600' },
  scoreDivider: { alignSelf: 'stretch', height: 1, backgroundColor: '#ECE7FF', marginTop: 14 },
  statsRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  statBox: { flex: 1, alignItems: 'center' },
  statSep: { width: 1, height: 26, backgroundColor: '#ECE7FF' },
  statNumber: { fontSize: 17, fontWeight: '800', color: '#14161A', fontVariant: ['tabular-nums'] },
  statLabel: { marginTop: 1, fontSize: 12.5, color: '#6B7280' },

  badgesRow: { gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  badgeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFF8E6',
    borderWidth: 1,
    borderColor: '#F6E3AE',
  },
  badgeChipText: { fontSize: 12.5, fontWeight: '700', color: '#7A5A00' },

  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 14, paddingHorizontal: 16 },
  actionBtn: { flex: 1, height: 42, borderRadius: 21, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  actionBtnMuted: { backgroundColor: '#EFEEF5' },
  actionBtnMutedText: { fontSize: 14.5, fontWeight: '700', color: '#14161A' },
  actionBtnPrimary: { backgroundColor: '#6C4CF5' },
  actionBtnPrimaryText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },

  segment: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 22,
    padding: 4,
    borderRadius: 14,
    backgroundColor: '#F3F2F7',
  },
  segmentBtn: { flex: 1, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#14161A',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: { fontSize: 14, fontWeight: '600', color: '#8A8F98' },
  segmentTextActive: { color: '#14161A', fontWeight: '700' },
  sectionTitle: { marginTop: 22, marginHorizontal: 16, fontSize: 17, fontWeight: '800', color: '#14161A' },
  savedHintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 10 },
  savedHint: { fontSize: 12, color: '#6B7280' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, padding: GRID_PAD, paddingBottom: 32 },
  gridCell: { width: CELL, height: CELL * 1.25, borderRadius: 12, overflow: 'hidden', backgroundColor: '#EFEEF5' },
  gridImage: { width: CELL, height: CELL * 1.25 },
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

  emptyContainer: { alignItems: 'center', paddingTop: 40, paddingBottom: 64, paddingHorizontal: 32 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#F3EFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 15, color: '#5B6069', textAlign: 'center', lineHeight: 21 },
  emptyCta: { marginTop: 16, paddingHorizontal: 20, height: 40, borderRadius: 20, backgroundColor: '#6C4CF5', justifyContent: 'center' },
  emptyCtaText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
});
