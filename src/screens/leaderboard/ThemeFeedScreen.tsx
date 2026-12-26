import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StatusBar, FlatList, ActivityIndicator, ViewToken } from 'react-native';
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

export const THEME_ENTRIES_PAGE_SIZE = 50;

/**
 * Haftalık temanın katılımları, ana akıştaki gibi kart kart (dokunulan gönderiden başlar).
 * Puan/kaydet/beğeni mağazadaki aynı işlemlerle yapılır, ardından o gönderi sunucudan yeniden okunur.
 */
export const ThemeFeedScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'ThemeFeed'>>();
  const { tag, since, initialPostId } = route.params;

  const { feedItems, toggleLike, toggleSave, submitRating, removeRating, addComment, fetchComments, toggleCommentLike, fetchReplies, isCommentsLoading } =
    useOutfitStore();

  const [items, setItems] = useState<ExtendedPostDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(initialPostId ?? null);
  const [rating, setRating] = useState<ExtendedPostDto | null>(null);
  const [commentsId, setCommentsId] = useState<string | null>(null);
  const listRef = useRef<FlatList<ExtendedPostDto>>(null);
  const scrolledRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await postService.getFeed(1, THEME_ENTRIES_PAGE_SIZE, { tag, since });
      setItems((res.value?.items ?? []).map((dto) => mapPostDto(dto)));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [tag, since]);

  useEffect(() => {
    load();
  }, [load]);

  // Liste gelince dokunulan gönderiye kaydır
  useEffect(() => {
    if (scrolledRef.current || !initialPostId || items.length === 0) return;
    const index = items.findIndex((p) => p.id === initialPostId);
    scrolledRef.current = true;
    if (index > 0) setTimeout(() => listRef.current?.scrollToIndex({ index, animated: false }), 0);
  }, [items, initialPostId]);

  const reloadOne = useCallback(async (id: string) => {
    try {
      const dto = await postService.getPost(id);
      setItems((prev) => prev.map((p) => (p.id === id ? mapPostDto(dto, p) : p)));
    } catch {
      // Sessizce geç: kart eski haliyle kalır
    }
  }, []);
  const after = (id: string, p: Promise<unknown>): Promise<void> => p.then(() => undefined).finally(() => reloadOne(id));

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60, minimumViewTime: 120 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.item?.id) setActiveId(first.item.id);
  }).current;

  const commentsPost = commentsId ? feedItems.find((p) => p.id === commentsId) : undefined;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12} style={styles.back}>
          <ChevronLeftIcon />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          #{tag}
        </Text>
        <View style={styles.back} />
      </View>

      {loading && items.length === 0 ? (
        <ActivityIndicator style={styles.loader} color={AppColors.primary} />
      ) : error && items.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{t('themes.loadError')}</Text>
          <TouchableOpacity onPress={load} style={styles.retry}>
            <Text style={styles.retryText}>{t('upload.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.content}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          onScrollToIndexFailed={(info) => {
            listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
            setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, animated: false }), 120);
          }}
          renderItem={({ item }) => (
            <View style={styles.cardWrap}>
              <OutfitCard
                outfit={item}
                isActive={item.id === activeId}
                onLikePress={(id) => after(id, toggleLike(id))}
                onSavePress={(id) => after(id, toggleSave(id))}
                onRatePress={(o) => setRating(o)}
                onCommentsPress={(id) => {
                  if (!feedItems.some((p) => p.id === id)) {
                    navigation.navigate('OutfitDetail', { outfitId: id, initialOutfit: item as any });
                    return;
                  }
                  fetchComments(id);
                  setCommentsId(id);
                }}
                onUserPress={(userId, username) => navigation.navigate('UserProfile', { userId, username })}
                onDeleted={(id) => setItems((prev) => prev.filter((p) => p.id !== id))}
              />
            </View>
          )}
        />
      )}

      {rating ? (
        <RatingSheet
          visible
          post={rating}
          onSubmit={(score: number) => after(rating.id, submitRating(rating.id, score))}
          onRemove={() => after(rating.id, removeRating(rating.id))}
          onClose={() => setRating(null)}
        />
      ) : null}

      {commentsPost && commentsId ? (
        <CommentsBottomSheet
          visible
          comments={commentsPost.comments || []}
          isLoading={isCommentsLoading}
          onClose={() => setCommentsId(null)}
          onAddComment={(text: string, parentId?: string | null) => addComment(commentsId, text, parentId)}
          onToggleCommentLike={(commentId: string) => toggleCommentLike(commentsId, commentId)}
          onUserPress={(userId: string, username?: string) => navigation.navigate('UserProfile', { userId, username })}
          onFetchReplies={(commentId: string) => fetchReplies(commentsId, commentId)}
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
  cardWrap: { marginBottom: 16 },
  loader: { marginTop: 60 },
  center: { alignItems: 'center', paddingTop: 60, gap: 10 },
  errorText: { fontSize: 15, fontWeight: '700', color: AppColors.ink },
  retry: { backgroundColor: AppColors.ink, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 10 },
  retryText: { color: '#FFFFFF', fontWeight: '800' },
});
