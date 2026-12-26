import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  StyleSheet,
  StatusBar,
  BackHandler,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOutfitStore } from '@/store/outfitStore';
import { useTranslation } from '@/store/languageStore';
import { FotpuImage } from '@/components/common/FotpuImage';
import { OutfitCard } from '@/components/outfit/OutfitCard';
import { CommentsBottomSheet } from '@/components/outfit/CommentsBottomSheet';
import { RatingSheet } from '@/components/rating/RatingSheet';
import { ExtendedPostDto, MOCK_CURRENT_USER } from '@/services/mock/testData';
import { socialService } from '@/services/api/socialService';
import { useAuthStore } from '@/store/authStore';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/types/navigation';
import Svg, { Path } from 'react-native-svg';
import { Modal, ActivityIndicator } from 'react-native';
import { postService } from '@/services/api/postService';
import { HashtagDto, HashtagSort } from '@/types/post';
import { AUDIENCE, Audience } from '@/constants/rules';
import { parseTags } from '@/utils/tags';
import { StarIcon, CheckIcon } from '@/components/common/Icons';

export const DiscoverScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useTranslation();
  const currentUser = useAuthStore((s) => s.user);
  const {
    feedItems,
    refreshFeed,
    isRefreshing,
    toggleSave,
    submitRating,
    removeRating,
    addComment,
    fetchComments,
    toggleCommentLike,
    isCommentsLoading,
    fetchReplies,
    discoverIds,
    discoverTag,
    discoverAudience,
    discoverTotal,
    isDiscoverLoading,
    fetchDiscover,
    setDiscoverFilter,
  } = useOutfitStore();

  const [searchQuery, setSearchQuery] = useState('');
  // Hashtag listesi (sunucudan, gündem ya da en çok kullanılana göre sıralı)
  const [hashtags, setHashtags] = useState<HashtagDto[]>([]);
  const [tagSort, setTagSort] = useState<HashtagSort>(0);
  const [tagsLoading, setTagsLoading] = useState(false);
  const [showAllTags, setShowAllTags] = useState(false);
  const [audienceSheetOpen, setAudienceSheetOpen] = useState(false);

  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [followedUserIds, setFollowedUserIds] = useState<Set<string>>(new Set());

  const [activeCommentsPostId, setActiveCommentsPostId] = useState<string | null>(null);
  const [activeRatingPost, setActiveRatingPost] = useState<ExtendedPostDto | null>(null);

  useEffect(() => {
    fetchDiscover(true);
  }, []);

  // Aramaya "#ko" ya da "ko" yazınca etiket önerileri sunucudan önek aramasıyla gelir (300 ms bekleyerek)
  const tagSearch = useMemo(() => parseTags(searchQuery)[0] ?? '', [searchQuery]);
  const loadHashtags = React.useCallback(async () => {
    setTagsLoading(true);
    try {
      setHashtags(await postService.getHashtags({ sort: tagSort, audience: discoverAudience, q: tagSearch || undefined, limit: 30 }));
    } catch {
      // liste boş kalır; gönderiler yine görünür
    } finally {
      setTagsLoading(false);
    }
  }, [tagSort, discoverAudience, tagSearch]);
  useEffect(() => {
    const timer = setTimeout(loadHashtags, tagSearch ? 300 : 0);
    return () => clearTimeout(timer);
  }, [loadHashtags]);

  const openTag = (tag: string) => {
    setSearchQuery('');
    setDiscoverFilter({ tag });
  };
  const closeTag = () => setDiscoverFilter({ tag: null });

  const handleRefreshDiscover = async () => {
    await Promise.all([fetchDiscover(true), loadHashtags()]);
  };

  // Handle hardware back button on Android to return to grid view if in feed view
  useEffect(() => {
    const onBackPress = () => {
      if (selectedPostId) {
        setSelectedPostId(null);
        return true;
      }
      if (audienceSheetOpen) {
        setAudienceSheetOpen(false);
        return true;
      }
      if (discoverTag) {
        closeTag();
        return true;
      }
      return false;
    };

    const backHandlerSubscription = BackHandler.addEventListener(
      'hardwareBackPress',
      onBackPress
    );
    return () => backHandlerSubscription.remove();
  }, [selectedPostId, discoverTag, audienceSheetOpen]);

  const discoverItems = useMemo(() => {
    const byId = new Map(feedItems.map((p) => [p.id, p]));
    return discoverIds.map((id) => byId.get(id)).filter(Boolean) as ExtendedPostDto[];
  }, [feedItems, discoverIds]);

  const audienceOptions: Array<{ key: Audience | undefined; label: string }> = [
    { key: undefined, label: t('discover.everyone') },
    { key: AUDIENCE.women, label: t('discover.women') },
    { key: AUDIENCE.men, label: t('discover.men') },
  ];
  const visibleTags = showAllTags || tagSearch ? hashtags : hashtags.slice(0, 8);

  // Filter feed items according to search, category, and season
  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase('tr-TR');
    if (!query || query.startsWith('#')) return discoverItems;
    return discoverItems.filter((item) =>
      item.username?.toLocaleLowerCase('tr-TR').includes(query) ||
      item.description?.toLocaleLowerCase('tr-TR').includes(query) ||
      item.tags?.some((tag) => tag.includes(query))
    );
  }, [discoverItems, searchQuery]);

  // Order detail feed items starting from the clicked post and then subsequent discover posts
  const detailFeedItems = useMemo(() => {
    if (!selectedPostId) return [];
    const clickedIndex = filteredItems.findIndex((item) => item.id === selectedPostId);
    if (clickedIndex === -1) {
      // If not in filtered items, find in feedItems
      const rawIndex = feedItems.findIndex((item) => item.id === selectedPostId);
      if (rawIndex === -1) return filteredItems;
      return [...feedItems.slice(rawIndex), ...feedItems.slice(0, rawIndex)];
    }
    return [...filteredItems.slice(clickedIndex), ...filteredItems.slice(0, clickedIndex)];
  }, [filteredItems, feedItems, selectedPostId]);

  const activePost = feedItems.find((p) => p.id === activeCommentsPostId);

  const handleToggleFollow = async (userId: string) => {
    const isCurrentlyFollowing = followedUserIds.has(userId);
    setFollowedUserIds((prev) => {
      const next = new Set(prev);
      if (isCurrentlyFollowing) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });

    try {
      const activeUserId = currentUser?.id || MOCK_CURRENT_USER.id;
      if (isCurrentlyFollowing) {
        await socialService.unfollowUser({
          followerId: activeUserId,
          followingId: userId,
        });
      } else {
        await socialService.followUser({
          followerId: activeUserId,
          followingId: userId,
        });
      }
    } catch (error) {
      console.log('Follow API call completed/mock fallback:', error);
    }
  };

  const handleOpenComments = (postId: string) => {
    setActiveCommentsPostId(postId);
    fetchComments(postId);
  };

  const handleCloseComments = () => {
    setActiveCommentsPostId(null);
  };

  const handleOpenRating = (outfit: ExtendedPostDto) => {
    setActiveRatingPost(outfit);
  };

  const handleCloseRating = () => {
    setActiveRatingPost(null);
  };

  const handleAddComment = (text: string, parentCommentId?: string | null) => {
    if (activeCommentsPostId) {
      addComment(activeCommentsPostId, text, parentCommentId);
    }
  };

  const handleFetchReplies = (commentId: string) => {
    if (activeCommentsPostId) {
      fetchReplies(activeCommentsPostId, commentId);
    }
  };

  const handleToggleCommentLike = (commentId: string) => {
    if (activeCommentsPostId) {
      toggleCommentLike(activeCommentsPostId, commentId);
    }
  };

  const handleRateSubmit = async (rating: number) => {
    if (activeRatingPost) {
      await submitRating(activeRatingPost.id, rating);
    }
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setDiscoverFilter({ tag: null, audience: null });
  };

  const handleUserPress = (userId: string, username?: string) => {
    navigation.navigate('UserProfile', { userId, username });
  };

  // If a post is clicked, render the Full Feed View (Home-style large cards starting at clicked post)
  if (selectedPostId) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

        {/* Feed View Header with Back button */}
        <View style={styles.detailHeader}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setSelectedPostId(null)}
            style={styles.backBtn}
          >
            <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <Path
                d="M15 19l-7-7 7-7"
                stroke="#111827"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>
          <Text style={styles.detailHeaderTitle}>{t('discover.title')}</Text>
          <View style={styles.detailHeaderPlaceholder} />
        </View>

        {/* Scrollable Feed List */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scrollContainer}
          contentContainerStyle={styles.detailScrollContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refreshFeed}
              colors={['#6C4CF5']}
            />
          }
        >
          {detailFeedItems.map((item) => (
            <OutfitCard
              key={item.id}
              outfit={item}
              onSavePress={toggleSave}
              onRatePress={handleOpenRating}
              onCommentsPress={handleOpenComments}
              onUserPress={handleUserPress}
              showFollowButton={item.userId !== MOCK_CURRENT_USER.id}
              isFollowing={followedUserIds.has(item.userId)}
              onFollowPress={handleToggleFollow}
            />
          ))}
        </ScrollView>

        {/* Comments Bottom Sheet */}
        {activePost && (
          <CommentsBottomSheet
            visible={!!activeCommentsPostId}
            comments={activePost.comments || []}
            isLoading={isCommentsLoading}
            onClose={handleCloseComments}
            onAddComment={handleAddComment}
            onToggleCommentLike={handleToggleCommentLike}
            onUserPress={handleUserPress}
            onFetchReplies={handleFetchReplies}
          />
        )}

        {/* Rating Modal */}
        {activeRatingPost && (
          <RatingSheet
          visible={!!activeRatingPost}
          post={activeRatingPost}
          onSubmit={handleRateSubmit}
          onRemove={() => removeRating(activeRatingPost.id)}
          onClose={handleCloseRating}
        />
        )}
      </SafeAreaView>
    );
  }

  // Otherwise, render Grid Discovery Mode
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header: etiket açıksa geri + #etiket; sağda göze batmayan kitle filtresi */}
      <View style={styles.header}>
        {discoverTag ? (
          <View style={styles.tagHeaderLeft}>
            <TouchableOpacity onPress={closeTag} style={styles.backBtn} activeOpacity={0.7}>
              <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <Path d="M15 19l-7-7 7-7" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </TouchableOpacity>
            <View>
              <Text style={styles.tagHeaderTitle}>#{discoverTag}</Text>
              <Text style={styles.tagHeaderSub}>{t('discover.postsCount', { count: discoverTotal })}</Text>
            </View>
          </View>
        ) : (
          <Text style={styles.headerTitle}>{t('discover.title')}</Text>
        )}
        <TouchableOpacity onPress={() => setAudienceSheetOpen(true)} style={styles.filterIconBtn} activeOpacity={0.7}>
          <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <Path d="M4 6h16M7 12h10M10 18h4" stroke="#6B7280" strokeWidth="2" strokeLinecap="round" />
          </Svg>
          {discoverAudience !== undefined ? <View style={styles.filterDot} /> : null}
        </TouchableOpacity>
      </View>

      {/* Search Input Bar */}
      <View style={styles.searchContainer}>
        <View style={styles.searchBox}>
          <Svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={styles.searchIcon}>
            <Path
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              stroke="#6C4CF5"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t('discover.searchPlaceholder')}
            placeholderTextColor="#9CA3AF"
            style={styles.searchInput}
            returnKeyType="search"
            clearButtonMode="never"
          />
          {searchQuery.length > 0 ? (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setSearchQuery('')}
              style={styles.clearSearchBtn}
            >
              <Svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <Path
                  d="M18 6L6 18M6 6l12 12"
                  stroke="#9CA3AF"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Main Grid Feed */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefreshDiscover}
            colors={['#6C4CF5']}
          />
        }
        onScroll={({ nativeEvent: e }) => {
          // Sona yaklaşınca sonraki sayfa
          if (e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - 600) fetchDiscover();
        }}
        scrollEventThrottle={250}
      >
        {/* Etiket listesi: gündemden aşağı doğru sıralı. Bir etikete dokununca o etiketin tüm gönderileri açılır. */}
        {!discoverTag ? (
          <View style={styles.tagsPanel}>
            <View style={styles.tagsPanelHeader}>
              <Text style={styles.sectionTitle}>{t('discover.tagsTitle')}</Text>
              <View style={styles.sortSwitch}>
                {([0, 1] as HashtagSort[]).map((k) => (
                  <TouchableOpacity key={k} onPress={() => setTagSort(k)} activeOpacity={0.8}
                    style={[styles.sortItem, tagSort === k && styles.sortItemActive]}>
                    <Text style={[styles.sortText, tagSort === k && styles.sortTextActive]}>
                      {k === 0 ? t('discover.trending') : t('discover.popular')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            {tagsLoading && hashtags.length === 0 ? (
              <ActivityIndicator style={{ marginVertical: 16 }} color="#6C4CF5" />
            ) : hashtags.length === 0 ? (
              <Text style={styles.tagsEmpty}>{t('discover.noTags')}</Text>
            ) : (
              visibleTags.map((h, i) => (
                <TouchableOpacity key={h.tag} onPress={() => openTag(h.tag)} activeOpacity={0.7} style={styles.tagRow}>
                  <Text style={styles.tagRank}>{i + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tagName}>#{h.tag}</Text>
                    <Text style={styles.tagMeta}>{t('discover.postsCount', { count: h.postCount })}</Text>
                  </View>
                  {h.lastDayCount > 0 ? (
                    <Text style={styles.tagToday}>{t('discover.todayCount', { count: h.lastDayCount })}</Text>
                  ) : null}
                  <Svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <Path d="M9 5l7 7-7 7" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </TouchableOpacity>
              ))
            )}
            {!tagSearch && hashtags.length > 8 ? (
              <TouchableOpacity onPress={() => setShowAllTags((v) => !v)} style={styles.showAllBtn}>
                <Text style={styles.showAllText}>{showAllTags ? t('discover.showLessTags') : t('discover.showAllTags')}</Text>
              </TouchableOpacity>
            ) : null}
            <Text style={[styles.sectionTitle, { marginTop: 18 }]}>{t('discover.allPosts')}</Text>
          </View>
        ) : null}

        {filteredItems.length === 0 && isDiscoverLoading ? (
          <ActivityIndicator style={{ marginVertical: 32 }} color="#6C4CF5" />
        ) : filteredItems.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconCircle}>
              <Svg width="36" height="36" viewBox="0 0 24 24" fill="none">
                <Path
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  stroke="#6C4CF5"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
            <Text style={styles.emptyTitle}>{t('discover.noResults')}</Text>
            <Text style={styles.emptySubtitle}>{t('discover.noResultsDesc')}</Text>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleClearFilters}
              style={styles.clearFiltersBtn}
            >
              <Text style={styles.clearFiltersText}>{t('discover.clearFilters')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.gridContainer}>
            {filteredItems.map((item) => {
              const ratingScore = item.totalVotes > 0 ? item.averageRating.toFixed(1) : '–';
              return (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.88}
                  onPress={() => setSelectedPostId(item.id)}
                  style={styles.gridCard}
                >
                  {/* Image with Floating Badges */}
                  <View style={styles.imageWrapper}>
                    <FotpuImage
                      uri={item.thumbnailUrl || item.mediaUrl}
                      style={styles.cardImage}
                    />

                    {/* Bookmark Save Button */}
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        toggleSave(item.id);
                      }}
                      style={styles.saveBadge}
                    >
                      <Svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill={item.isSaved ? '#6C4CF5' : 'none'}
                      >
                        <Path
                          d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"
                          stroke={item.isSaved ? '#6C4CF5' : '#111827'}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </Svg>
                    </TouchableOpacity>

                    {/* Rating Pill Badge */}
                    <View style={styles.ratingBadge}>
                      <StarIcon size={11} color="#F4603F" />
                      <Text style={styles.ratingText}>{ratingScore}</Text>
                    </View>
                  </View>

                  {/* Card Info: User & Description Snippet */}
                  <View style={styles.cardInfo}>
                    {/* User Row */}
                    <View style={styles.userRow}>
                      <View style={styles.userAvatarWrapper}>
                        <FotpuImage
                          uri={item.userAvatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200'}
                          style={styles.userAvatarImg}
                        />
                      </View>
                      <Text numberOfLines={1} style={styles.usernameText}>
                        {item.username || t('common.user')}
                      </Text>
                    </View>

                    {/* Description (Partial snippet) */}
                    {item.description ? (
                      <Text numberOfLines={2} style={styles.descriptionSnippet}>
                        {item.description}
                      </Text>
                    ) : null}

                    {/* Quick Comments Link */}
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        handleOpenComments(item.id);
                      }}
                      style={styles.commentsQuickBtn}
                    >
                      <Svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                        <Path
                          d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"
                          stroke="#6B7280"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </Svg>
                      <Text style={styles.commentsCountText}>
                        {item.commentsCount || (item.comments?.length || 0)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      <AudienceSheet
        visible={audienceSheetOpen}
        value={discoverAudience}
        options={audienceOptions}
        title={t('discover.showFor')}
        hint={t('discover.audienceHint')}
        onSelect={(a) => {
          setAudienceSheetOpen(false);
          setDiscoverFilter({ audience: a ?? null });
        }}
        onClose={() => setAudienceSheetOpen(false)}
      />

      {/* Comments Bottom Sheet */}
      {activePost && (
        <CommentsBottomSheet
          visible={!!activeCommentsPostId}
          comments={activePost.comments || []}
          isLoading={isCommentsLoading}
          onClose={handleCloseComments}
          onAddComment={handleAddComment}
          onToggleCommentLike={handleToggleCommentLike}
          onUserPress={handleUserPress}
          onFetchReplies={handleFetchReplies}
        />
      )}

      {/* Rating Modal */}
      {activeRatingPost && (
        <RatingSheet
          visible={!!activeRatingPost}
          post={activeRatingPost}
          onSubmit={handleRateSubmit}
          onRemove={() => removeRating(activeRatingPost.id)}
          onClose={handleCloseRating}
        />
      )}
    </SafeAreaView>
  );
};

const AudienceSheet: React.FC<{
  visible: boolean;
  value: Audience | undefined;
  options: Array<{ key: Audience | undefined; label: string }>;
  title: string;
  hint: string;
  onSelect: (a: Audience | undefined) => void;
  onClose: () => void;
}> = ({ visible, value, options, title, hint, onSelect, onClose }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={onClose}>
      <View style={styles.sheet}>
        <Text style={styles.sheetTitle}>{title}</Text>
        {options.map((o) => {
          const on = o.key === value;
          return (
            <TouchableOpacity key={String(o.key)} style={styles.sheetRow} onPress={() => onSelect(o.key)}>
              <Text style={[styles.sheetRowText, on && styles.sheetRowTextOn]}>{o.label}</Text>
              {on ? <CheckIcon size={18} color="#6C4CF5" /> : null}
            </TouchableOpacity>
          );
        })}
        <Text style={styles.sheetHint}>{hint}</Text>
      </View>
    </TouchableOpacity>
  </Modal>
);

const styles = StyleSheet.create({
  tagHeaderLeft: { flexDirection: 'row', alignItems: 'center' },
  tagHeaderTitle: { fontSize: 20, fontWeight: '800', color: '#111827' },
  tagHeaderSub: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  filterIconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  filterDot: { position: 'absolute', top: 9, right: 9, width: 7, height: 7, borderRadius: 4, backgroundColor: '#6C4CF5' },
  tagsPanel: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  tagsPanelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 8 },
  sortSwitch: { flexDirection: 'row', backgroundColor: '#F3F4F6', borderRadius: 10, padding: 2 },
  sortItem: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  sortItemActive: { backgroundColor: '#FFFFFF' },
  sortText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  sortTextActive: { color: '#111827' },
  tagsEmpty: { color: '#9CA3AF', paddingVertical: 12 },
  tagRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F3F4F6', gap: 12 },
  tagRank: { width: 22, fontSize: 15, fontWeight: '800', color: '#9CA3AF', textAlign: 'center' },
  tagName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  tagMeta: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  tagToday: { fontSize: 12, fontWeight: '700', color: '#6C4CF5' },
  showAllBtn: { paddingVertical: 10, alignItems: 'center' },
  showAllText: { fontSize: 13, fontWeight: '700', color: '#6C4CF5' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(17,24,39,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 8 },
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  sheetRowText: { fontSize: 15, color: '#374151' },
  sheetRowTextOn: { fontWeight: '800', color: '#6C4CF5' },
  sheetCheck: { fontSize: 16, color: '#6C4CF5', fontWeight: '800' },
  sheetHint: { fontSize: 12, color: '#9CA3AF', marginTop: 12 },
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.4,
  },
  detailHeader: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  detailHeaderTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  detailHeaderPlaceholder: {
    width: 40,
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 16,
    paddingHorizontal: 12,
    height: 44,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontSize: 14,
    fontWeight: '500',
    color: '#111827',
    paddingVertical: 0,
  },
  clearSearchBtn: {
    padding: 4,
  },
  filtersSection: {
    backgroundColor: '#FFFFFF',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  categoryRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 8,
  },
  seasonsScrollRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  filterPillActive: {
    backgroundColor: '#EFEBFF',
  },
  filterPillInactive: {
    backgroundColor: '#F3F4F6',
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  filterPillTextActive: {
    color: '#111827',
  },
  filterPillTextInactive: {
    color: '#111827',
  },
  scrollContainer: {
    flex: 1,
    backgroundColor: '#F7F7FB',
  },
  scrollContent: {
    paddingBottom: 30,
  },
  detailScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 40,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingTop: 12,
    justifyContent: 'space-between',
  },
  gridCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    marginBottom: 14,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  imageWrapper: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: '#F3F4F6',
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  saveBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  ratingBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(17, 24, 39, 0.78)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 12,
    gap: 3,
  },
  starIcon: {
    fontSize: 11,
    color: '#F4603F',
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  cardInfo: {
    padding: 10,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  userAvatarWrapper: {
    width: 18,
    height: 18,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: '#EFEBFF',
    marginRight: 6,
  },
  userAvatarImg: {
    width: '100%',
    height: '100%',
  },
  usernameText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#111827',
    flex: 1,
  },
  descriptionSnippet: {
    fontSize: 12,
    lineHeight: 16,
    color: '#4B5563',
    fontWeight: '500',
    marginBottom: 6,
  },
  commentsQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  commentsCountText: {
    fontSize: 11,
    color: '#6B7280',
    fontWeight: '600',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#EFEBFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  clearFiltersBtn: {
    backgroundColor: '#6C4CF5',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 14,
  },
  clearFiltersText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
