import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StatusBar, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/types/navigation';
import { useTranslation } from '@/store/languageStore';
import { useOutfitStore, mapPostDto } from '@/store/outfitStore';
import { postService } from '@/services/api/postService';
import { OutfitCard } from '@/components/outfit/OutfitCard';
import { CommentsBottomSheet } from '@/components/outfit/CommentsBottomSheet';
import { RatingSheet } from '@/components/rating/RatingSheet';
import { ChevronLeftIcon } from '@/components/common/Icons';
import { ExtendedPostDto } from '@/services/mock/testData';
import { AppColors } from '@/theme/colors';

/**
 * Tek gönderi sayfası (sıralama, haftalık tema, profil ızgarası buradan açar).
 * - Hemen elindeki veriyle (initialOutfit) çizilir, arkada sunucudan güncel hali çekilir.
 * - Puan/kaydet/beğeni mağazadaki aynı işlemlerle yapılır (kurallar tek yerde), ardından gönderi yeniden okunur.
 * - Gönderi akışta da varsa yorumlar oradaki yorum listesini kullanır.
 */
export const OutfitDetailScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'OutfitDetail'>>();
  const { outfitId, initialOutfit } = route.params;

  const {
    feedItems,
    toggleLike,
    toggleSave,
    submitRating,
    removeRating,
    addComment,
    fetchComments,
    toggleCommentLike,
    fetchReplies,
    isCommentsLoading,
  } = useOutfitStore();
  const inFeed = feedItems.find((p) => p.id === outfitId);

  const [local, setLocal] = useState<ExtendedPostDto | null>((initialOutfit as ExtendedPostDto) ?? null);
  const [error, setError] = useState(false);
  const [rating, setRating] = useState<ExtendedPostDto | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);

  const reload = useCallback(async () => {
    try {
      const dto = await postService.getPost(outfitId);
      setLocal((prev) => mapPostDto(dto, prev ?? undefined));
      setError(false);
    } catch {
      setError(true);
    }
  }, [outfitId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const post = inFeed ?? local;
  const after = (p: Promise<unknown>): Promise<void> => p.then(() => undefined).finally(reload);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12} style={styles.back}>
          <ChevronLeftIcon />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {post?.username ? `@${post.username}` : ''}
        </Text>
        <View style={styles.back} />
      </View>

      {post ? (
        <ScrollView contentContainerStyle={styles.content}>
          <OutfitCard
            outfit={post}
            isActive
            onLikePress={(id) => after(toggleLike(id))}
            onSavePress={(id) => after(toggleSave(id))}
            onRatePress={(o) => setRating(o)}
            onCommentsPress={(id) => {
              if (!inFeed) return;
              fetchComments(id);
              setCommentsOpen(true);
            }}
            onUserPress={(userId, username) => navigation.navigate('UserProfile', { userId, username })}
            onDeleted={() => navigation.goBack()}
          />
        </ScrollView>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{t('leaderboard.loadError')}</Text>
          <TouchableOpacity onPress={reload} style={styles.retry}>
            <Text style={styles.retryText}>{t('upload.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ActivityIndicator style={styles.loader} color={AppColors.primary} />
      )}

      {rating ? (
        <RatingSheet
          visible
          post={rating}
          onSubmit={(score: number) => after(submitRating(rating.id, score))}
          onRemove={() => after(removeRating(rating.id))}
          onClose={() => setRating(null)}
        />
      ) : null}

      {inFeed && commentsOpen ? (
        <CommentsBottomSheet
          visible
          comments={inFeed.comments || []}
          isLoading={isCommentsLoading}
          onClose={() => setCommentsOpen(false)}
          onAddComment={(text: string, parentId?: string | null) => addComment(outfitId, text, parentId)}
          onToggleCommentLike={(commentId: string) => toggleCommentLike(outfitId, commentId)}
          onUserPress={(userId: string, username?: string) => navigation.navigate('UserProfile', { userId, username })}
          onFetchReplies={(commentId: string) => fetchReplies(outfitId, commentId)}
        />
      ) : null}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800', color: AppColors.ink },
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32 },
  loader: { marginTop: 60 },
  center: { alignItems: 'center', paddingTop: 60, gap: 10 },
  errorText: { fontSize: 15, fontWeight: '700', color: AppColors.ink },
  retry: { backgroundColor: AppColors.ink, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 10 },
  retryText: { color: '#FFFFFF', fontWeight: '800' },
});
