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
import { StarIcon, LockIcon, BookmarkIcon, CameraIcon, MedalIcon, PlayIcon, ChevronLeftIcon } from '@/components/common/Icons';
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
    username: route.params?.username || 'user',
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
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      {/* Üst çubuk: kullanıcı adı solda (Instagram/Threads gibi), ayarlar sağda */}
      <View style={styles.header}>
        {!isMe ? (
          <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.goBack()} style={styles.iconBtn} hitSlop={8}>
            <ChevronLeftIcon size={26} color="#14161A" />
          </TouchableOpacity>
        ) : null}
        <Text style={[styles.headerTitle, !isMe && styles.headerTitleWithBack]} numberOfLines={1}>
          {activeUser?.username || ''}
        </Text>
        {isMe ? (
          <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.navigate('Settings')} style={styles.iconBtn} hitSlop={8}>
            <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <Path d="M4 7h16M4 12h16M4 17h16" stroke="#14161A" strokeWidth="2" strokeLinecap="round" />
            </Svg>
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        style={styles.scrollContainer}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} colors={['#6C4CF5']} tintColor="#6C4CF5" />
        }
      >
        <View style={styles.profileHeader}>
          {/* Avatar + sayılar */}
          <View style={styles.topRow}>
            <View style={styles.avatarRing}>
              <View style={styles.avatarInner}>
                <FotpuImage uri={activeUser?.profilePictureUrl} style={styles.avatarImage} />
              </View>
            </View>
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statNumber}>{formatCount(postCount)}</Text>
                <Text style={styles.statLabel}>{t('profile.postsStat')}</Text>
              </View>
              <TouchableOpacity activeOpacity={0.6} onPress={() => openFollowList('followers')} style={styles.statBox}>
                <Text style={styles.statNumber}>{formatCount(activeUser?.followersCount ?? 0)}</Text>
                <Text style={styles.statLabel}>{t('profile.followers')}</Text>
              </TouchableOpacity>
              <TouchableOpacity activeOpacity={0.6} onPress={() => openFollowList('following')} style={styles.statBox}>
                <Text style={styles.statNumber}>{formatCount(activeUser?.followingCount ?? 0)}</Text>
                <Text style={styles.statLabel}>{t('profile.following')}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* İsim + puan */}
          {activeUser?.fullName ? <Text style={styles.fullNameText}>{activeUser.fullName}</Text> : null}
          {score > 0 || badges.length > 0 ? (
          <View style={styles.scoreRow}>
            {score > 0 ? (
              <>
                <StarIcon size={13} color="#F4603F" />
                <Text style={styles.scoreText}>
                  <Text style={styles.scoreValue}>{score.toFixed(1)}</Text> {t('profile.pointsLabel')}
                </Text>
              </>
            ) : null}
            {badges.length > 0 ? (
              <>
                {score > 0 ? <View style={styles.dot} /> : null}
                <MedalIcon size={14} />
                <Text style={styles.scoreText}>
                  <Text style={styles.scoreValue}>{badges.length}</Text> {t('profile.badgesLabel')}
                </Text>
              </>
            ) : null}
          </View>
          ) : null}

          {/* Eylemler */}
          <View style={styles.actionsRow}>
            {isMe ? (
              <TouchableOpacity activeOpacity={0.75} onPress={() => navigation.navigate('Settings')} style={[styles.actionBtn, styles.actionBtnMuted]}>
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
            <TouchableOpacity activeOpacity={0.75} onPress={handleShareProfile} style={[styles.actionBtn, styles.actionBtnMuted]}>
              <Text style={styles.actionBtnMutedText}>{t('profile.shareProfile')}</Text>
            </TouchableOpacity>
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
        </View>

        {/* Sekmeler: sadece ikon, altı çizili */}
        {isMe ? (
          <View style={styles.gridTabs}>
            {(['posts', 'saved'] as const).map((key) => {
              const active = gridTab === key;
              const color = active ? '#14161A' : '#A3A7AF';
              return (
                <TouchableOpacity
                  key={key}
                  activeOpacity={0.8}
                  onPress={() => setGridTab(key)}
                  style={[styles.gridTabBtn, active && styles.gridTabBtnActive]}
                  accessibilityLabel={key === 'posts' ? t('profile.postsTab') : t('profile.savedTab')}
                >
                  {key === 'posts' ? (
                    <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                      <Path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
                    </Svg>
                  ) : (
                    <BookmarkIcon size={22} color={color} strokeWidth={1.8} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (
          <View style={styles.gridTabs}>
            <View style={[styles.gridTabBtn, styles.gridTabBtnActive]}>
              <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <Path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18" stroke="#14161A" strokeWidth="1.8" strokeLinejoin="round" />
              </Svg>
            </View>
          </View>
        )}
        {showSaved ? (
          <View style={styles.savedHintRow}>
            <LockIcon size={12} color="#6B7280" />
            <Text style={styles.savedHint}>{t('profile.savedPrivateHint')}</Text>
          </View>
        ) : null}

        {/* 3 sütunlu kare ızgara */}
        {activePosts.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              {showSaved ? (
                <BookmarkIcon size={30} color="#14161A" strokeWidth={1.6} />
              ) : (
                <CameraIcon size={30} color="#14161A" strokeWidth={1.6} />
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
                      <PlayIcon size={12} />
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
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}B`;
  return n.toLocaleString('tr-TR');
};

const GRID_GAP = 2;
const CELL = (SCREEN_WIDTH - GRID_GAP * 2) / 3;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
  },
  headerTitle: { flex: 1, fontSize: 22, fontWeight: '800', color: '#14161A', letterSpacing: -0.4 },
  headerTitleWithBack: { fontSize: 18, fontWeight: '700', marginLeft: 4 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  scrollContainer: { flex: 1 },

  profileHeader: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  avatarRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    padding: 3,
    backgroundColor: '#6C4CF5',
  },
  avatarInner: {
    flex: 1,
    borderRadius: 43,
    padding: 3,
    backgroundColor: '#FFFFFF',
  },
  avatarImage: { width: '100%', height: '100%', borderRadius: 40 },
  statsRow: { flex: 1, flexDirection: 'row', justifyContent: 'space-around', marginLeft: 12 },
  statBox: { alignItems: 'center', minWidth: 64, paddingVertical: 4 },
  statNumber: { fontSize: 18, fontWeight: '800', color: '#14161A', fontVariant: ['tabular-nums'] },
  statLabel: { marginTop: 2, fontSize: 13, color: '#5B6069' },

  fullNameText: { marginTop: 12, fontSize: 15, fontWeight: '700', color: '#14161A' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 5 },
  scoreText: { fontSize: 13.5, color: '#5B6069' },
  scoreValue: { fontWeight: '700', color: '#14161A' },
  dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#B8BCC4', marginHorizontal: 4 },

  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  actionBtn: { flex: 1, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actionBtnMuted: { backgroundColor: '#EFEEF5' },
  actionBtnMutedText: { fontSize: 14, fontWeight: '700', color: '#14161A' },
  actionBtnPrimary: { backgroundColor: '#6C4CF5' },
  actionBtnPrimaryText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },

  badgesRow: { gap: 8, paddingTop: 14 },
  badgeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E7E5EF',
  },
  badgeChipText: { fontSize: 12.5, fontWeight: '600', color: '#14161A' },

  gridTabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DCDAE5' },
  gridTabBtn: {
    flex: 1,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: 'transparent',
  },
  gridTabBtnActive: { borderBottomColor: '#14161A' },
  savedHintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10 },
  savedHint: { fontSize: 12, color: '#6B7280' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, paddingTop: GRID_GAP },
  gridCell: { width: CELL, height: CELL * 1.25, backgroundColor: '#EFEEF5' },
  gridImage: { width: '100%', height: '100%' },
  cellVideo: { position: 'absolute', top: 8, right: 8 },
  cellScore: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(20,22,26,0.55)',
  },
  cellScoreText: { fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' },

  emptyContainer: { alignItems: 'center', paddingTop: 48, paddingBottom: 64, paddingHorizontal: 32 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    borderColor: '#14161A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 15, color: '#5B6069', textAlign: 'center', lineHeight: 21 },
  emptyCta: { marginTop: 16, paddingHorizontal: 18, height: 38, borderRadius: 10, backgroundColor: '#6C4CF5', justifyContent: 'center' },
  emptyCtaText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
});
