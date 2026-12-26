import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useUserStore } from '@/store/userStore';
import { useOutfitStore } from '@/store/outfitStore';
import { useTranslation } from '@/store/languageStore';
import { OutfitCard } from '@/components/outfit/OutfitCard';
import { CommentsBottomSheet } from '@/components/outfit/CommentsBottomSheet';
import { RatingSheet } from '@/components/rating/RatingSheet';
import { ExtendedPostDto } from '@/services/mock/testData';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ProfileStackParamList } from '@/types/navigation';
import Svg, { Path } from 'react-native-svg';

export const ProfileFeedScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<ProfileStackParamList, 'ProfileFeed'>>();
  const { t } = useTranslation();
  const userPosts = useUserStore((state) => state.userPosts);
  const {
    feedItems,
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

  const handleUserPress = (userId: string, username?: string) => {
    (navigation as any).navigate('UserProfile', { userId, username });
  };

  const initialPostId = route.params?.initialPostId;
  const initialIndex = initialPostId
    ? Math.max(0, userPosts.findIndex((p) => p.id === initialPostId))
    : 0;

  useEffect(() => {
    (userPosts as ExtendedPostDto[]).forEach((p) => {
      if (p.id) {
        fetchComments(p.id);
      }
    });
    if (initialPostId) {
      fetchComments(initialPostId);
    }
  }, [userPosts.length, initialPostId]);

  const activeFeedItem = feedItems.find((p) => p.id === activeCommentsPostId);
  const activeUserPost = (userPosts as ExtendedPostDto[]).find((p) => p.id === activeCommentsPostId);
  const activePost = activeFeedItem || activeUserPost;
  const activeComments =
    activeFeedItem?.comments && activeFeedItem.comments.length > 0
      ? activeFeedItem.comments
      : activeUserPost?.comments || [];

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
              d="M15 19l-7-7 7-7"
              stroke="#111827"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </TouchableOpacity>

        <Text style={styles.headerTitle}>{t('profile.myOutfits')}</Text>
        <View style={styles.headerPlaceholder} />
      </View>

      {/* Feed List */}
      <FlatList
        data={userPosts as ExtendedPostDto[]}
        keyExtractor={(item) => item.id}
        initialScrollIndex={initialIndex >= 0 && initialIndex < userPosts.length ? initialIndex : 0}
        getItemLayout={(_, index) => ({
          length: 560,
          offset: 560 * index,
          index,
        })}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const feedItem = feedItems.find((f) => f.id === item.id);
          const mergedOutfit: ExtendedPostDto = {
            ...item,
            ...(feedItem || {}),
            comments:
              feedItem?.comments && feedItem.comments.length > 0
                ? feedItem.comments
                : item.comments || [],
            commentsCount:
              feedItem?.commentsCount ??
              item.commentsCount ??
              (feedItem?.comments || item.comments)?.length ??
              0,
            topComments:
              feedItem?.topComments && feedItem.topComments.length > 0
                ? feedItem.topComments
                : item.topComments || [],
          };
          return (
            <OutfitCard
              outfit={mergedOutfit}
              onLikePress={toggleLike}
              onSavePress={toggleSave}
              onRatePress={handleOpenRating}
              onCommentsPress={handleOpenComments}
              onUserPress={handleUserPress}
            />
          );
        }}
      />

      {/* Comments Bottom Sheet */}
      {activePost && (
        <CommentsBottomSheet
          visible={!!activeCommentsPostId}
          comments={activeComments}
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
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    backgroundColor: '#FFFFFF',
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  headerPlaceholder: {
    width: 40,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
    backgroundColor: '#F7F7FB',
  },
});
