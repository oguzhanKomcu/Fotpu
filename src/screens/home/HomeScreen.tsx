import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlashList, ViewToken } from '@shopify/flash-list';
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOutfitStore } from '@/store/outfitStore';
import { useTranslation } from '@/store/languageStore';
import { OutfitCard } from '@/components/outfit/OutfitCard';
import { CommentsBottomSheet } from '@/components/outfit/CommentsBottomSheet';
import { RatingSheet } from '@/components/rating/RatingSheet';
import { ExtendedPostDto } from '@/services/mock/testData';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/types/navigation';

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useTranslation();
  const {
    feedItems,
    fetchFeed,
    isLoading,
    hasNextPage,
    isRefreshing,
    refreshFeed,
    toggleLike,
    toggleSave,
    submitRating,
    removeRating,
    addComment,
    fetchComments,
    toggleCommentLike,
    isCommentsLoading,
    fetchReplies,
  } = useOutfitStore();

  const [activeCommentsPostId, setActiveCommentsPostId] = useState<string | null>(null);
  const [activeRatingPost, setActiveRatingPost] = useState<ExtendedPostDto | null>(null);

  useEffect(() => {
    fetchFeed(true);
  }, []);

  // Ekranda en çok görünen kart: videosu otomatik oynar, diğerleri durur
  const [activeId, setActiveId] = useState<string | null>(null);
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60, minimumViewTime: 120 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    setActiveId(first ? (first.item as ExtendedPostDto).id : null);
  }).current;

  const handleEndReached = useCallback(() => {
    if (!isLoading && hasNextPage) fetchFeed(false);
  }, [isLoading, hasNextPage, fetchFeed]);

  const activePost = feedItems.find((p) => p.id === activeCommentsPostId);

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

  const handleUserPress = (userId: string, username?: string) => {
    if (!userId) return;
    navigation.navigate('UserProfile', { userId, username });
  };

  const renderHeader = () => (
    <View>
      <Text style={[styles.feedSectionTitle, styles.feedSectionPad]}>{t('home.followingFeed')}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Top Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Fotpu</Text>
      </View>

      <FlashList
        data={feedItems}
        keyExtractor={(item) => item.id}
        estimatedItemSize={640}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        ListHeaderComponent={renderHeader}
        extraData={activeId}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.6}
        drawDistance={1200}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={refreshFeed} colors={['#0F8B7E']} />
        }
        renderItem={({ item }) => (
          <View style={styles.feedSection}>
            <OutfitCard
              outfit={item}
              isActive={item.id === activeId}
              onLikePress={toggleLike}
              onSavePress={toggleSave}
              onRatePress={handleOpenRating}
              onCommentsPress={handleOpenComments}
              onUserPress={handleUserPress}
            />
          </View>
        )}
        ListFooterComponent={
          isLoading && feedItems.length > 0 ? <ActivityIndicator style={{ marginVertical: 24 }} color="#0F8B7E" /> : null
        }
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

const styles = StyleSheet.create({
  feedSectionPad: {
    marginTop: 8,
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.3,
  },
  scrollContainer: {
    flex: 1,
    backgroundColor: '#F7F6F3',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 30,
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  pillsScrollRow: {
    flexDirection: 'row',
    gap: 10,
    paddingBottom: 4,
    marginBottom: 16,
  },
  filterPill: {
    height: 40,
    paddingHorizontal: 20,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: '#E3F2EF',
  },
  filterPillInactive: {
    backgroundColor: '#ECEEF2',
  },
  filterPillText: {
    fontSize: 14,
    fontWeight: '600',
  },
  filterPillTextActive: {
    color: '#111827',
  },
  filterPillTextInactive: {
    color: '#1F2937',
  },
  feedSection: {
    marginTop: 6,
  },
  feedSectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 14,
    marginLeft: 4,
  },
});
