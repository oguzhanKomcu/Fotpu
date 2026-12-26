import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  RefreshControl,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ProfileStackParamList } from '@/types/navigation';
import { UserFollowDto } from '@/types/social';
import { socialService } from '@/services/api/socialService';
import { useAuthStore } from '@/store/authStore';
import { useUserStore } from '@/store/userStore';
import { useTranslation } from '@/store/languageStore';
import { FotpuImage } from '@/components/common/FotpuImage';
import Svg, { Path } from 'react-native-svg';

type FollowListRouteProp = RouteProp<ProfileStackParamList, 'FollowList'>;

export const FollowListScreen: React.FC = () => {
  const route = useRoute<FollowListRouteProp>();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { t } = useTranslation();

  const currentUser = useAuthStore((state) => state.user);
  const { profile, fetchProfile } = useUserStore();

  const initialTab = route.params?.initialTab || 'followers';
  const targetUserId = route.params?.userId || currentUser?.id || '';
  const headerUsername = route.params?.username || profile?.username || currentUser?.username || 'Profile';

  const [activeTab, setActiveTab] = useState<'followers' | 'following'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [users, setUsers] = useState<UserFollowDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [followActionLoading, setFollowActionLoading] = useState<Record<string, boolean>>({});

  const loadFollowData = useCallback(async (tab: 'followers' | 'following', showLoading = true) => {
    if (!targetUserId) return;
    if (showLoading) setIsLoading(true);

    try {
      if (tab === 'followers') {
        const res = await socialService.getFollowers(targetUserId, 1, 50);
        setUsers(res.items || []);
      } else {
        const res = await socialService.getFollowing(targetUserId, 1, 50);
        setUsers(res.items || []);
      }
    } catch (err) {
      console.log('[FollowList] Error loading users:', err);
      setUsers([]);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [targetUserId]);

  useEffect(() => {
    loadFollowData(activeTab);
  }, [activeTab, loadFollowData]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadFollowData(activeTab, false);
    if (targetUserId) {
      fetchProfile(targetUserId);
    }
  };

  const handleToggleFollow = async (targetUser: UserFollowDto) => {
    if (!currentUser?.id || targetUser.userId === currentUser.id) return;

    const isCurrentlyFollowing = Boolean(targetUser.isFollowing);
    const targetId = targetUser.userId;

    // Set optimistic state
    setUsers((prev) =>
      prev.map((u) =>
        u.userId === targetId ? { ...u, isFollowing: !isCurrentlyFollowing } : u
      )
    );

    setFollowActionLoading((prev) => ({ ...prev, [targetId]: true }));

    try {
      if (isCurrentlyFollowing) {
        await socialService.unfollowUser({
          followerId: currentUser.id,
          followingId: targetId,
        });
      } else {
        await socialService.followUser({
          followerId: currentUser.id,
          followingId: targetId,
        });
      }
      // Refresh counts in profile
      fetchProfile(currentUser.id);
    } catch (error: any) {
      console.log('[FollowList] Follow toggle error:', error.message);
      // Revert optimistic update on failure
      setUsers((prev) =>
        prev.map((u) =>
          u.userId === targetId ? { ...u, isFollowing: isCurrentlyFollowing } : u
        )
      );
    } finally {
      setFollowActionLoading((prev) => ({ ...prev, [targetId]: false }));
    }
  };

  const filteredUsers = users.filter((u) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (u.username && u.username.toLowerCase().includes(q)) ||
      (u.fullName && u.fullName.toLowerCase().includes(q))
    );
  });

  const followersCount = profile?.followersCount ?? currentUser?.followersCount ?? 0;
  const followingCount = profile?.followingCount ?? currentUser?.followingCount ?? 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <Path
              d="M15 18l-6-6 6-6"
              stroke="#111827"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>@{headerUsername}</Text>
        <View style={styles.placeholderBox} />
      </View>

      {/* Tabs */}
      <View style={styles.tabsRow}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => {
            setActiveTab('followers');
            setSearchQuery('');
          }}
          style={[styles.tabButton, activeTab === 'followers' && styles.tabButtonActive]}
        >
          <Text
            style={[styles.tabText, activeTab === 'followers' && styles.tabTextActive]}
          >
            {followersCount} {t('profile.followers')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => {
            setActiveTab('following');
            setSearchQuery('');
          }}
          style={[styles.tabButton, activeTab === 'following' && styles.tabButtonActive]}
        >
          <Text
            style={[styles.tabText, activeTab === 'following' && styles.tabTextActive]}
          >
            {followingCount} {t('profile.following')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <Svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={styles.searchIcon}>
          <Path
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            stroke="#9CA3AF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder={t('common.search')}
          placeholderTextColor="#9CA3AF"
          style={styles.searchInput}
          clearButtonMode="while-editing"
          autoCapitalize="none"
        />
      </View>

      {/* List / Loading / Empty */}
      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#6C4CF5" />
          <Text style={styles.loadingText}>{t('common.loading')}</Text>
        </View>
      ) : (
        <FlatList
          data={filteredUsers}
          keyExtractor={(item) => item.userId || `${item.username}_${Math.random()}`}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              colors={['#6C4CF5']}
              tintColor="#6C4CF5"
            />
          }
          contentContainerStyle={[
            styles.listContent,
            filteredUsers.length === 0 && styles.emptyListContent,
          ]}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Svg width="36" height="36" viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"
                    stroke="#6C4CF5"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <Path
                    d="M9 11a4 4 0 100-8 4 4 0 000 8z"
                    stroke="#6C4CF5"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <Path
                    d="M23 21v-2a4 4 0 00-3-3.87"
                    stroke="#6C4CF5"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <Path
                    d="M16 3.13a4 4 0 010 7.75"
                    stroke="#6C4CF5"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </View>
              <Text style={styles.emptyTitle}>
                {activeTab === 'followers'
                  ? 'Henüz Takipçi Yok'
                  : 'Henüz Kimseyi Takip Etmiyorsunuz'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {activeTab === 'followers'
                  ? 'Sizi takip eden kullanıcılar burada listelenecektir.'
                  : 'Beğendiğiniz profilleri takip ettiğinizde burada listelenecektir.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isMe = currentUser?.id && item.userId === currentUser.id;
            const isFollowing = Boolean(item.isFollowing);
            const isActionBusy = Boolean(followActionLoading[item.userId]);

            return (
              <View style={styles.userRow}>
                {/* Avatar */}
                <View style={styles.avatarWrap}>
                  <FotpuImage
                    uri={item.profilePictureUrl || undefined}
                    style={styles.avatar}
                  />
                </View>

                {/* Names */}
                <View style={styles.namesCol}>
                  <Text style={styles.username}>@{item.username}</Text>
                  {item.fullName ? (
                    <Text style={styles.fullName}>{item.fullName}</Text>
                  ) : null}
                </View>

                {/* Follow Button */}
                {!isMe ? (
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => handleToggleFollow(item)}
                    disabled={isActionBusy}
                    style={[
                      styles.followBtn,
                      isFollowing ? styles.followingBtn : styles.followActiveBtn,
                    ]}
                  >
                    {isActionBusy ? (
                      <ActivityIndicator
                        size="small"
                        color={isFollowing ? '#6C4CF5' : '#FFFFFF'}
                      />
                    ) : (
                      <Text
                        style={[
                          styles.followBtnText,
                          isFollowing
                            ? styles.followingBtnText
                            : styles.followActiveBtnText,
                        ]}
                      >
                        {isFollowing ? t('common.following') : t('common.follow')}
                      </Text>
                    )}
                  </TouchableOpacity>
                ) : null}
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  backBtn: {
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  placeholderBox: {
    width: 38,
  },
  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabButtonActive: {
    borderBottomColor: '#6C4CF5',
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6B7280',
  },
  tabTextActive: {
    color: '#6C4CF5',
    fontWeight: '700',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    marginHorizontal: 16,
    marginVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    height: 40,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
    paddingVertical: 0,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#6B7280',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  avatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#E5E7EB',
    marginRight: 14,
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  namesCol: {
    flex: 1,
  },
  username: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  fullName: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  followBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    minWidth: 88,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  followActiveBtn: {
    backgroundColor: '#6C4CF5',
  },
  followActiveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  followingBtn: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  followingBtnText: {
    color: '#374151',
    fontSize: 13,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#EFEBFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
});
export default FollowListScreen;
