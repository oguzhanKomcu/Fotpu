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
import { StarIcon, LockIcon, BookmarkIcon, CameraIcon, MedalIcon } from '@/components/common/Icons';
import { ThemeResultDto } from '@/types/post';
import { useOutfitStore } from '@/store/outfitStore';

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
            username: otherProfile?.username || item.username || 'FotpuStyle',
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      {/* Top Header */}
      <View style={styles.header}>
        {!isMe ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <Path
                d="M19 12H5M12 19l-7-7 7-7"
                stroke="#14161A"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>
        ) : (
          <View style={styles.placeholderBox} />
        )}

        <Text style={styles.headerTitle}>
          {isMe ? t('profile.title') : `@${activeUser?.username || 'Profil'}`}
        </Text>

        {isMe ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => navigation.navigate('Settings')}
            style={styles.settingsBtn}
          >
            <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 15a3 3 0 100-6 3 3 0 000 6z"
                stroke="#333333"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Path
                d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"
                stroke="#333333"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>
        ) : (
          <View style={styles.placeholderBox} />
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        style={styles.scrollContainer}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={['#0F8B7E']}
            tintColor="#0F8B7E"
          />
        }
      >
        {/* Profile Card Header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatarWrapper}>
            <FotpuImage
              uri={activeUser?.profilePictureUrl}
              style={styles.avatarImage}
            />
          </View>

          <Text style={styles.usernameText}>
            @{activeUser?.username || 'stylemaven'}
          </Text>

          {activeUser?.fullName ? (
            <Text style={styles.fullNameText}>{activeUser.fullName}</Text>
          ) : null}

          {/* Followers / Following */}
          <View style={styles.statsRow}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() =>
                navigation.navigate('FollowList', {
                  initialTab: 'followers',
                  userId: activeUser?.id,
                  username: activeUser?.username || undefined,
                })
              }
              style={styles.statBox}
            >
              <Text style={styles.statNumber}>
                {activeUser?.followersCount ?? 0}
              </Text>
              <Text style={styles.statLabel}>{t('profile.followers')}</Text>
            </TouchableOpacity>
            <View style={styles.statDivider} />
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() =>
                navigation.navigate('FollowList', {
                  initialTab: 'following',
                  userId: activeUser?.id,
                  username: activeUser?.username || undefined,
                })
              }
              style={styles.statBox}
            >
              <Text style={styles.statNumber}>
                {activeUser?.followingCount ?? 0}
              </Text>
              <Text style={styles.statLabel}>{t('profile.following')}</Text>
            </TouchableOpacity>
          </View>

          {/* Style Score Badge */}
          <View style={styles.scoreBadge}>
            <View style={styles.scoreStar}>
              <StarIcon size={14} color="#D99A06" />
            </View>
            <Text style={styles.scoreText}>
              {t('profile.totalStyleScore')}: {(activeUser?.userScore ?? 0).toLocaleString()}
            </Text>
          </View>

          {badges.length > 0 ? (
            <View style={styles.badgesBox}>
              <Text style={styles.badgesTitle}>{t('themes.badgesTitle')} · {badges.length}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgesRow}>
                {badges.map((b) => (
                  <TouchableOpacity
                    key={b.weekStart}
                    activeOpacity={0.85}
                    disabled={!b.winnerPostId}
                    onPress={() => b.winnerPostId && navigation.navigate('OutfitDetail', { outfitId: b.winnerPostId })}
                    style={styles.badgeChip}
                  >
                    <MedalIcon size={18} />
                    <Text style={styles.badgeChipText}>{t('themes.badgeWinner', { tag: b.tag })}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Edit Profile / Follow Action Button */}
          {isMe ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => navigation.navigate('Settings')}
              style={styles.editProfileBtn}
            >
              <Text style={styles.editProfileBtnText}>
                {t('profile.editProfile')}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleToggleFollow}
              disabled={isFollowLoading}
              style={[
                styles.followActionBtn,
                isFollowing ? styles.followingActionBtn : styles.followActiveActionBtn,
              ]}
            >
              {isFollowLoading ? (
                <ActivityIndicator size="small" color={isFollowing ? '#0F8B7E' : '#FFFFFF'} />
              ) : (
                <Text
                  style={[
                    styles.followActionBtnText,
                    isFollowing ? styles.followingActionBtnText : styles.followActiveActionBtnText,
                  ]}
                >
                  {isFollowing ? 'Takip Ediliyor' : 'Takip Et'}
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>

        {/* Section Header: Outfits */}
        {isMe ? (
          <View>
            <View style={styles.gridTabs}>
              {(['posts', 'saved'] as const).map((key) => {
                const active = gridTab === key;
                return (
                  <TouchableOpacity
                    key={key}
                    activeOpacity={0.8}
                    onPress={() => setGridTab(key)}
                    style={[styles.gridTabBtn, active && styles.gridTabBtnActive]}
                  >
                    <Svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                      {key === 'posts' ? (
                        <Path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" stroke={active ? '#0F8B7E' : '#9CA3AF'} strokeWidth="2" strokeLinejoin="round" />
                      ) : (
                        <Path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" stroke={active ? '#0F8B7E' : '#9CA3AF'} strokeWidth="2" strokeLinejoin="round" />
                      )}
                    </Svg>
                    <Text style={[styles.gridTabText, active && styles.gridTabTextActive]}>
                      {key === 'posts' ? `${t('profile.postsTab')} · ${myPosts.length}` : t('profile.savedTab')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {showSaved ? (
              <View style={styles.savedHintRow}>
                <LockIcon size={12} color="#6B7280" />
                <Text style={styles.savedHint}>{t('profile.savedPrivateHint')}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('profile.postsTab')}</Text>
            <Text style={styles.postCountBadge}>{activePosts.length}</Text>
          </View>
        )}

        {/* 2-Column Outfit Grid */}
        <View style={styles.gridContainer}>
          {activePosts.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIcon}>
                {showSaved ? <BookmarkIcon size={40} color="#B8BCC4" strokeWidth={1.6} /> : <CameraIcon size={40} color="#B8BCC4" strokeWidth={1.6} />}
              </View>
              <Text style={styles.emptyText}>
                {showSaved
                  ? (isSavedLoading ? t('common.loading') : t('profile.noSavedYet'))
                  : t('profile.noOutfitsYet')}
              </Text>
            </View>
          ) : (
            activePosts.map((item) => (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('OutfitDetail', { outfitId: item.id, initialOutfit: item })}
                style={styles.gridItem}
              >
                <View style={styles.gridImageWrapper}>
                  <FotpuImage
                    uri={item.mediaUrl || item.thumbnailUrl}
                    style={styles.gridImage}
                  />
                </View>
                <View style={styles.gridMeta}>
                  <Text numberOfLines={1} style={styles.gridItemTitle}>
                    {item.description || 'Gönderi'}
                  </Text>
                  <View style={styles.gridRatingRow}>
                    <View style={styles.gridRatingStar}>
                      <StarIcon size={11} color="#E8A33D" />
                    </View>
                    <Text style={styles.gridRatingText}>
                      {item.totalVotes && item.totalVotes > 0
                        ? `${(item.averageRating || 0).toFixed(1)} / 10 (${item.totalVotes})`
                        : t('discover.firstToRate')}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followActionBtn: {
    marginTop: 18,
    paddingVertical: 10,
    paddingHorizontal: 36,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followActiveActionBtn: {
    backgroundColor: '#0F8B7E',
  },
  followingActionBtn: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  followActionBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  followActiveActionBtnText: {
    color: '#FFFFFF',
  },
  followingActionBtnText: {
    color: '#4B5563',
  },
  header: {
    height: 56,
    flexDirection: 'row',

    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    backgroundColor: '#FFFFFF',
  },
  placeholderBox: {
    width: 38,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#14161A',
  },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E3F2EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContainer: {
    flex: 1,
    backgroundColor: '#F7F6F3',
  },
  profileHeader: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  avatarWrapper: {
    width: 100,
    height: 100,
    borderRadius: 50,
    overflow: 'hidden',
    backgroundColor: '#F0F0F0',
    borderWidth: 3,
    borderColor: '#0F8B7E',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  usernameText: {
    fontSize: 20,
    fontWeight: '900',
    color: '#14161A',
    marginTop: 10,
  },
  fullNameText: {
    fontSize: 14,
    color: '#777777',
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    marginTop: 14,
  },
  statBox: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 18,
    fontWeight: '900',
    color: '#14161A',
  },
  statLabel: {
    fontSize: 12,
    color: '#888888',
    marginTop: 1,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E5E7EB',
  },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 14,
  },
  scoreStar: {
    marginRight: 5,
  },
  scoreText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400E',
  },
  badgesBox: {
    alignSelf: 'stretch',
    marginTop: 14,
  },
  badgesTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 8,
  },
  badgesRow: {
    gap: 8,
    paddingHorizontal: 16,
    flexGrow: 1,
    justifyContent: 'center',
  },
  badgeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FBF4E0',
    borderWidth: 1,
    borderColor: '#F0DFAE',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  badgeChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#7A5200',
  },
  editProfileBtn: {
    width: '100%',
    maxWidth: 280,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  editProfileBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#333333',
  },
  gridTabs: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F0F0F0',
    marginTop: 12,
  },
  gridTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  gridTabBtnActive: {
    borderBottomColor: '#0F8B7E',
  },
  gridTabText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  gridTabTextActive: {
    color: '#0F8B7E',
  },
  savedHint: {
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
  },
  savedHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 10,
    backgroundColor: '#F7F6F3',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 6,
    backgroundColor: '#F7F6F3',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#14161A',
  },
  postCountBadge: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F8B7E',
    backgroundColor: '#E3F2EF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    padding: 16,
  },
  emptyContainer: {
    width: '100%',
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIcon: {
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#888888',
    fontWeight: '600',
  },
  gridItem: {
    width: '48%',
    marginBottom: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#F0F0F0',
  },
  gridImageWrapper: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: '#F3F4F6',
  },
  gridImage: {
    width: '100%',
    height: '100%',
  },
  gridMeta: {
    padding: 8,
  },
  gridItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#14161A',
  },
  gridRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  gridRatingStar: {
    marginRight: 3,
  },
  gridRatingText: {
    fontSize: 11,
    color: '#666666',
    fontWeight: '600',
  },
});
