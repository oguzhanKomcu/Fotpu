import { create } from 'zustand';
import { ExtendedPostDto, ExtendedCommentDto, MOCK_POSTS, MOCK_CURRENT_USER } from '@/services/mock/testData';
import { postService } from '@/services/api/postService';
import { ratingService } from '@/services/api/ratingService';
import { socialService } from '@/services/api/socialService';
import { commentService } from '@/services/api/commentService';
import { mmkvStorage, MMKVKeys, getUserSavedKey, getUserRatingsKey, getUserCommentLikesKey } from '@/services/storage/mmkv';
import { offlineSyncManager } from '@/services/sync/offlineSyncManager';
import { userProfileCache } from '@/services/cache/userProfileCache';
import { useAuthStore } from './authStore';
import { useUserStore } from './userStore';
import { alertService } from './alertStore';
import { normalizeRating, isValidScore, optimisticAverage } from '@/utils/rating';
import { RULES, Audience } from '@/constants/rules';
import { prefetchImages } from '@/components/common/FotpuImage';
import { PreparedMedia } from '@/services/media/mediaPreparer';
import { i18n } from '@/localization/i18n';

interface OutfitState {
  feedItems: ExtendedPostDto[];
  currentPage: number;
  hasNextPage: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  selectedCategory: string;
  selectedSeason: string;
  error: string | null;
  isCommentsLoading: boolean;

  // Keşfet: gönderilerin kendisi feedItems'ta tutulur (beğeni/puan/kaydet her yerde aynı anda güncellensin),
  // Keşfet sadece sırayı (id listesi) ve kendi filtresini tutar. Ana sayfanın filtresinden bağımsızdır.
  discoverIds: string[];
  discoverTag: string | null;
  discoverAudience: Audience | undefined;
  discoverPage: number;
  discoverHasNext: boolean;
  discoverTotal: number;
  isDiscoverLoading: boolean;
  fetchDiscover: (reset?: boolean) => Promise<void>;

  // Kaydedilenler: sadece sahibinin görebildiği liste (sunucu token'daki kullanıcıya göre döner).
  savedItems: ExtendedPostDto[];
  isSavedLoading: boolean;
  fetchSaved: () => Promise<void>;
  setDiscoverFilter: (f: { tag?: string | null; audience?: Audience | undefined | null }) => void;

  // Actions
  fetchFeed: (reset?: boolean) => Promise<void>;
  refreshFeed: () => Promise<void>;
  setCategoryFilter: (category: string) => void;
  setSeasonFilter: (season: string) => void;
  toggleLike: (postId: string) => Promise<void>;
  toggleSave: (postId: string) => Promise<void>;
  submitRating: (postId: string, score: number) => Promise<void>;
  addComment: (postId: string, text: string, parentCommentId?: string | null) => Promise<void>;
  fetchComments: (postId: string) => Promise<void>;
  fetchReplies: (postId: string, commentId: string) => Promise<void>;
  toggleCommentLike: (postId: string, commentId: string) => Promise<void>;
  /** Hazırlanmış (sıkıştırılmış) medyayı yükler. onProgress: 0–1 */
  createOutfitPost: (
    post: {
      title?: string;
      description: string;
      media: PreparedMedia;
      audience?: Audience;
      season?: string;
      tags?: string[];
    },
    onProgress?: (fraction: number) => void,
    signal?: AbortSignal
  ) => Promise<void>;
  removeRating: (postId: string) => Promise<void>;
  /** Gönderiyi siler ve tüm listelerden (akış, keşfet, kaydedilenler, profil) çıkarır. Hata olursa fırlatır. */
  deletePost: (postId: string) => Promise<void>;
  /** Açıklamayı günceller (etiketler açıklamadaki #'lerden sunucuda yeniden çıkarılır). Hata olursa fırlatır. */
  updatePostDescription: (postId: string, description: string) => Promise<void>;
  reset: () => void;
}


const AUDIENCE_TO_CATEGORY: Record<number, string> = { 0: 'unisex', 1: 'female', 2: 'male' };
const CATEGORY_TO_AUDIENCE: Record<string, Audience | undefined> = { female: 1, male: 2, unisex: 0, all: undefined };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sunucu PostDto'larını ekran modeline çevirir; daha önce yüklenmiş yorum/önbellek bilgisini korur. */
const mapFeedItems = (items: any[], current: ExtendedPostDto[]): ExtendedPostDto[] => {
  const existingMap = new Map(current.map((i) => [i.id, i]));
  return items.map((item) => {
    const existing = existingMap.get(item.id);
    return {
      ...item,
      username: item.username || existing?.username,
      userAvatarUrl: item.userAvatarUrl ?? existing?.userAvatarUrl ?? null,
      averageRating: item.averageRating ?? 0,
      totalVotes: item.totalVotes ?? 0,
      isSaved: Boolean(item.isSaved),
      userRating: item.myRating ?? undefined,
      category: item.audience !== undefined ? AUDIENCE_TO_CATEGORY[item.audience] : existing?.category,
      commentsCount: item.commentsCount ?? existing?.commentsCount ?? 0,
      comments: existing?.comments || [],
      topComments: existing?.topComments || [],
    };
  });
};

/** Tek bir sunucu PostDto'sunu ekran modeline çevirir (detay ekranı gibi listede olmayan gönderiler için). */
export const mapPostDto = (dto: any, existing?: ExtendedPostDto): ExtendedPostDto => mapFeedItems([dto], existing ? [existing] : [])[0];

/** Postu tüm listelerde (feed + profil) aynı anda günceller. */
const patchPostEverywhere = (
  set: (partial: Partial<OutfitState> | ((s: OutfitState) => Partial<OutfitState>)) => void,
  postId: string,
  patch: (p: ExtendedPostDto) => ExtendedPostDto
) => {
  set((state) => ({ feedItems: state.feedItems.map((p) => (p.id === postId ? patch(p) : p)) }));
  const userPosts = useUserStore.getState().userPosts;
  if (userPosts?.some((p) => p.id === postId)) {
    useUserStore.setState({ userPosts: userPosts.map((p) => (p.id === postId ? patch(p as ExtendedPostDto) : p)) });
  }
};

export const useOutfitStore = create<OutfitState>((set, get) => ({
  feedItems: MOCK_POSTS,
  currentPage: 1,
  hasNextPage: true,
  isLoading: false,
  isRefreshing: false,
  isCommentsLoading: false,
  selectedCategory: 'all',
  selectedSeason: 'all',
  error: null,

  discoverIds: [],
  discoverTag: null,
  discoverAudience: undefined,
  discoverPage: 1,
  discoverHasNext: true,
  discoverTotal: 0,
  isDiscoverLoading: false,

  savedItems: [],
  isSavedLoading: false,

  fetchSaved: async () => {
    if (get().isSavedLoading) return;
    set({ isSavedLoading: true });
    try {
      const rows = await socialService.getSavedPosts(1, 50);
      const ids: string[] = rows.map((r: any) => r.postId).filter((id: any) => typeof id === 'string');
      // Sunucu sadece id döner; gönderileri paralel çekip kayıt sırasını (en yeni kayıt önce) koruyoruz.
      const known = new Map([...get().feedItems, ...get().savedItems].map((i) => [i.id, i]));
      const results = await Promise.allSettled(ids.map((id) => postService.getPost(id)));
      const posts = results
        .map((r) => (r.status === 'fulfilled' ? r.value : null))
        .filter((x): x is any => !!x && (x as any).isActive !== false);
      const mapped = mapFeedItems(posts, Array.from(known.values())).map((x) => ({ ...x, isSaved: true }));
      prefetchImages(mapped.map((m) => m.thumbnailUrl || m.mediaUrl));
      set({ savedItems: mapped });
    } catch (e: any) {
      console.log('[OutfitStore] fetchSaved error:', e?.message);
    } finally {
      set({ isSavedLoading: false });
    }
  },

  fetchDiscover: async (reset = false) => {
    const { discoverPage, discoverHasNext, isDiscoverLoading, discoverTag, discoverAudience } = get();
    if (isDiscoverLoading || (!discoverHasNext && !reset)) return;
    const page = reset ? 1 : discoverPage;
    const requestKey = `${discoverTag}|${discoverAudience}`;
    set({ isDiscoverLoading: true });
    try {
      const response = await postService.getFeed(page, 20, {
        tag: discoverTag ?? undefined,
        audience: discoverAudience,
      });
      // Bu arada filtre değiştiyse eski cevabı at (yarış: hızlı etiket değiştirme)
      if (`${get().discoverTag}|${get().discoverAudience}` !== requestKey) return;
      const paged = response.value;
      const fresh = mapFeedItems(paged?.items ?? [], get().feedItems);
      prefetchImages(fresh.map((p) => p.thumbnailUrl || p.mediaUrl));
      set((state) => {
        const freshIds = new Set(fresh.map((p) => p.id));
        const freshById = new Map(fresh.map((p) => [p.id, p]));
        const feedItems = [
          ...state.feedItems.map((p) => freshById.get(p.id) ?? p),
          ...fresh.filter((p) => !state.feedItems.some((e) => e.id === p.id)),
        ];
        const ids = fresh.map((p) => p.id);
        return {
          feedItems,
          discoverIds: reset ? ids : [...state.discoverIds.filter((id) => !freshIds.has(id)), ...ids],
          discoverPage: (paged?.page ?? page) + 1,
          discoverHasNext: Boolean(paged?.hasNextPage),
          discoverTotal: paged?.totalCount ?? ids.length,
        };
      });
    } catch (error: any) {
      console.log('[OutfitStore] Keşfet yüklenemedi:', error?.message);
    } finally {
      set({ isDiscoverLoading: false });
    }
  },

  setDiscoverFilter: (f) => {
    const next = {
      discoverTag: f.tag === undefined ? get().discoverTag : f.tag,
      discoverAudience: f.audience === undefined ? get().discoverAudience : f.audience ?? undefined,
    };
    if (next.discoverTag === get().discoverTag && next.discoverAudience === get().discoverAudience) return;
    set({ ...next, discoverIds: [], discoverPage: 1, discoverHasNext: true, discoverTotal: 0, isDiscoverLoading: false });
    get().fetchDiscover(true);
  },

  fetchFeed: async (reset = false) => {
    const { currentPage, hasNextPage, isLoading, feedItems, selectedCategory } = get();
    if (isLoading || (!hasNextPage && !reset)) return;

    const pageToFetch = reset ? 1 : currentPage;
    set({ isLoading: true, error: null });

    try {
      // Tek istek: sunucu yazar, yorum sayısı, benim puanım ve kaydettim mi bilgisini birlikte döner.
      // (Eskiden her post için ayrı yorum + profil + kayıt istekleri atılıyordu: 10 post = 20+ istek.)
      const response = await postService.getFeed(pageToFetch, 10, {
        audience: CATEGORY_TO_AUDIENCE[selectedCategory],
      });
      const pagedData = response.value;
      const mapped = mapFeedItems(pagedData?.items ?? [], feedItems);

      // Kullanıcı kaydırmadan önce sonraki kartların küçük resimlerini indir
      prefetchImages(mapped.map((p) => p.thumbnailUrl || p.mediaUrl));

      if (mapped.length === 0 && pageToFetch === 1 && __DEV__ && !pagedData) {
        set({ feedItems: MOCK_POSTS, isLoading: false, hasNextPage: false });
        return;
      }

      set({
        feedItems: reset ? mapped : [...feedItems.filter((p) => !mapped.some((m) => m.id === p.id)), ...mapped],
        currentPage: (pagedData?.page ?? pageToFetch) + 1,
        hasNextPage: Boolean(pagedData?.hasNextPage),
        isLoading: false,
      });
    } catch (error: any) {
      console.log('[OutfitStore] Feed yüklenemedi:', error?.message);
      if (__DEV__ && feedItems.length === 0) {
        // Sadece geliştirmede: backend kapalıyken arayüz boş kalmasın
        set({ feedItems: MOCK_POSTS, isLoading: false, hasNextPage: false });
      } else {
        set({ isLoading: false, error: error?.message || 'feed_error' });
      }
    }
  },

  refreshFeed: async () => {
    set({ isRefreshing: true });
    await get().fetchFeed(true);
    set({ isRefreshing: false });
  },

  setCategoryFilter: (category: string) => {
    if (get().selectedCategory === category) return;
    set({ selectedCategory: category, hasNextPage: true, currentPage: 1 });
    get().fetchFeed(true);
  },

  setSeasonFilter: (season: string) => {
    set({ selectedSeason: season });
  },

  toggleLike: async (postId: string) => {
    const { feedItems } = get();

    // Optimistic UI
    const updated = feedItems.map((item) => {
      if (item.id === postId) {
        const isLiked = !item.isLiked;
        const currentLikes = item.likesCount || 0;
        return {
          ...item,
          isLiked,
          likesCount: isLiked ? currentLikes + 1 : Math.max(0, currentLikes - 1),
        };
      }
      return item;
    });

    set({ feedItems: updated });
  },

  toggleSave: async (postId: string) => {
    const { feedItems } = get();
    const currentUser = useAuthStore.getState().user;
    const savedKey = getUserSavedKey(currentUser?.id);

    if (!currentUser?.id) {
      alertService.warning(
        i18n.t('common.loginRequiredToSave'),
        i18n.t('common.loginRequired')
      );
      return;
    }

    const target = feedItems.find((i) => i.id === postId) ?? get().savedItems.find((i) => i.id === postId);
    const syncSaved = (saved: boolean) =>
      set((st) => ({
        savedItems: saved
          ? st.savedItems
          : st.savedItems.filter((i) => i.id !== postId),
      }));

    // 1. ZATEN KAYITLIYSA: Popup ile kayıttan çıkartalım mı diye sor
    if (target?.isSaved) {
      alertService.confirm({
        title: i18n.t('common.removeSavedConfirmTitle'),
        message: i18n.t('common.removeSavedConfirmMessage'),
        confirmText: i18n.t('common.removeSavedConfirmButton'),
        cancelText: i18n.t('common.cancel'),
        type: 'warning',
        onConfirm: async () => {
          // Remove from local storage
          const savedIds = new Set(
            mmkvStorage.getItem<string[]>(savedKey) || []
          );
          savedIds.delete(postId);
          mmkvStorage.setItem(savedKey, Array.from(savedIds));

          // Optimistic UI: kayıttan çıkar
          const currentFeed = get().feedItems;
          const updated = currentFeed.map((item) => {
            if (item.id === postId) {
              return {
                ...item,
                isSaved: false,
                savesCount: Math.max(0, (item.savesCount || 0) - 1),
              };
            }
            return item;
          });
          set({ feedItems: updated });
          syncSaved(false);

          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(postId);
          if (!isUuid) return;

          try {
            await socialService.unsavePost(postId);
          } catch (error: any) {
            if (error?.response?.status === 400 || error?.response?.status === 404) {
              return; // Server already not saved
            }
            if (!error?.response) {
              offlineSyncManager.enqueueTask({
                type: 'SAVE_OUTFIT',
                endpoint: `/api/social/saved-posts/${postId}`,
                method: 'DELETE',
                payload: {},
              });
            }
          }
        },
      });
      return;
    }

    // 2. KAYITLI DEĞİLSE: Doğrudan kaydet & MMKV'ye yaz (Böylece listede anında mor olur)
    const savedIds = new Set(
      mmkvStorage.getItem<string[]>(savedKey) || []
    );
    savedIds.add(postId);
    mmkvStorage.setItem(savedKey, Array.from(savedIds));

    const updated = feedItems.map((item) => {
      if (item.id === postId) {
        return {
          ...item,
          isSaved: true,
          savesCount: (item.savesCount || 0) + 1,
        };
      }
      return item;
    });
    set({ feedItems: updated });
    // Kaydedilenler listesi profil açılınca sunucudan tazelenir; burada sadece yeni kayıt başa eklenir.
    if (target && !get().savedItems.some((i) => i.id === postId)) {
      set((st) => ({ savedItems: [{ ...target, isSaved: true }, ...st.savedItems] }));
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(postId);
    if (!isUuid) return;

    try {
      await socialService.savePost(postId);
    } catch (error: any) {
      // Sunucu 400 dönerse (gönderi sunucuda zaten kayıtlıysa):
      if (error?.response?.status === 400) {
        console.log('[OutfitStore] Post was already saved on server.');
        // Mor rengi ve kayıt durumunu kesinleştir
        const sIds = new Set(
          mmkvStorage.getItem<string[]>(savedKey) || []
        );
        sIds.add(postId);
        mmkvStorage.setItem(savedKey, Array.from(sIds));

        const currentFeed = get().feedItems;
        const markedFeed = currentFeed.map((item) =>
          item.id === postId ? { ...item, isSaved: true } : item
        );
        set({ feedItems: markedFeed });

        // Gönderi zaten kayıtlı olduğu için popup ile kayıttan çıkarmak ister mi diye soruyoruz
        alertService.confirm({
          title: i18n.t('common.alreadySavedTitle'),
          message: i18n.t('common.alreadySavedMessage'),
          confirmText: i18n.t('common.removeSavedConfirmButton'),
          cancelText: i18n.t('common.keepSaved'),
          type: 'info',
          onConfirm: async () => {
            const currentFeed2 = get().feedItems;
            const unsaved = currentFeed2.map((item) => {
              if (item.id === postId) {
                return {
                  ...item,
                  isSaved: false,
                  savesCount: Math.max(0, (item.savesCount || 0) - 1),
                };
              }
              return item;
            });
            set({ feedItems: unsaved });
            syncSaved(false);

            const sIds2 = new Set(
              mmkvStorage.getItem<string[]>(savedKey) || []
            );
            sIds2.delete(postId);
            mmkvStorage.setItem(savedKey, Array.from(sIds2));

            try {
              await socialService.unsavePost(postId);
            } catch (err) {
              // ignore
            }
          },
        });
        return;
      }

      if (error?.response?.status === 401) {
        alertService.warning(
          i18n.t('common.loginRequiredToSave'),
          i18n.t('common.loginRequired')
        );
        return;
      }

      // Only enqueue for offline sync if true network failure (no server response)
      if (!error?.response) {
        console.log('[OutfitStore] Network offline. Enqueueing save task...');
        offlineSyncManager.enqueueTask({
          type: 'SAVE_OUTFIT',
          endpoint: `/api/social/saved-posts/${postId}`,
          method: 'POST',
          payload: {},
        });
      } else {
        console.log('[OutfitStore] Save post error:', error.message);
      }
    }
  },

  submitRating: async (postId: string, score: number) => {
    const currentUser = useAuthStore.getState().user;
    const normalizedScore = Number(score.toFixed(1));
    const post =
      get().feedItems.find((i) => i.id === postId) ||
      (useUserStore.getState().userPosts.find((i) => i.id === postId) as ExtendedPostDto | undefined);

    // ── İstemci tarafı kurallar (sunucu da aynılarını uygular) ──
    if (!currentUser?.id) {
      alertService.warning(i18n.t('common.loginRequired'), i18n.t('common.loginRequired'));
      return;
    }
    if (!isValidScore(normalizedScore)) {
      alertService.error(i18n.t('rating.invalidScore'));
      return;
    }
    if (post && (post.isOwner || post.userId === currentUser.id)) {
      alertService.warning(i18n.t('rating.ownPost'));
      return;
    }

    const ratingsKey = getUserRatingsKey(currentUser.id);
    const userRatings = mmkvStorage.getItem<Record<string, number>>(ratingsKey) || {};
    const previous = post?.userRating ?? userRatings[postId];
    const snapshot = post ? { averageRating: post.averageRating, totalVotes: post.totalVotes, userRating: post.userRating } : null;

    // İyimser güncelleme: kullanıcı beklemeden sonucu görür
    const opt = optimisticAverage(normalizeRating(post?.averageRating) || 0, post?.totalVotes || 0, normalizedScore, previous);
    patchPostEverywhere(set, postId, (p) => ({ ...p, averageRating: opt.average, totalVotes: opt.votes, userRating: normalizedScore }));
    userRatings[postId] = normalizedScore;
    mmkvStorage.setItem(ratingsKey, userRatings);

    if (!UUID_RE.test(postId)) return; // mock post

    try {
      const result = await ratingService.ratePost({ postId, score: normalizedScore });
      // Sunucunun kesin değerleriyle düzelt
      patchPostEverywhere(set, postId, (p) => ({
        ...p,
        averageRating: result.averageRating,
        totalVotes: result.totalVotes,
        userRating: result.myScore ?? normalizedScore,
      }));
      useUserStore.getState().fetchProfile?.(currentUser.id);
    } catch (error: any) {
      // Geri al
      if (snapshot) patchPostEverywhere(set, postId, (p) => ({ ...p, ...snapshot }));
      if (previous === undefined) delete userRatings[postId];
      else userRatings[postId] = previous;
      mmkvStorage.setItem(ratingsKey, userRatings);
      alertService.error(
        error?.response?.data?.detail || error?.response?.data?.message || i18n.t('common.error'),
        i18n.t('common.error')
      );
    }
  },

  removeRating: async (postId: string) => {
    const currentUser = useAuthStore.getState().user;
    if (!currentUser?.id) return;
    const ratingsKey = getUserRatingsKey(currentUser.id);
    const userRatings = mmkvStorage.getItem<Record<string, number>>(ratingsKey) || {};
    delete userRatings[postId];
    mmkvStorage.setItem(ratingsKey, userRatings);
    patchPostEverywhere(set, postId, (p) => ({ ...p, userRating: undefined }));
    if (!UUID_RE.test(postId)) return;
    try {
      const result = await ratingService.removeRating(postId);
      patchPostEverywhere(set, postId, (p) => ({ ...p, averageRating: result.averageRating, totalVotes: result.totalVotes, userRating: undefined }));
    } catch (error: any) {
      alertService.error(error?.response?.data?.detail || i18n.t('common.error'), i18n.t('common.error'));
    }
  },

  addComment: async (postId: string, rawText: string, parentCommentId?: string | null) => {
    const { feedItems } = get();
    const currentUser = useAuthStore.getState().user;
    // Kural: baştaki/sondaki boşluklar kırpılır, boş olamaz, en fazla 500 karakter
    const text = (rawText || '').trim();
    if (!text) {
      alertService.warning(i18n.t('comments.empty'));
      return;
    }
    if (text.length > RULES.comments.contentMaxLength) {
      alertService.warning(i18n.t('comments.tooLong', { max: RULES.comments.contentMaxLength }));
      return;
    }

    if (!currentUser || !currentUser.id) {
      alertService.warning(
        i18n.t('common.loginRequiredToComment'),
        i18n.t('common.loginRequired')
      );
      return;
    }

    const newComment: ExtendedCommentDto = {
      commentId: `c_${Date.now()}`,
      userId: currentUser.id,
      username: currentUser.username || currentUser.fullName || 'Benim Profilim',
      userAvatarUrl:
        currentUser.profilePictureUrl ||
        (currentUser as any).avatarUrl ||
        undefined,
      content: text,
      timeAgo: i18n.t('common.justNow'),
      likesCount: 0,
      isLiked: false,
      createdAt: new Date().toISOString(),
      parentCommentId: parentCommentId || null,
      replyCount: 0,
      replies: [],
    };

    const updated = feedItems.map((item) => {
      if (item.id === postId) {
        const existing = item.comments || [];
        const topComments = item.topComments || [];

        if (parentCommentId) {
          // Attached as reply
          const updatedComments = existing.map((c) => {
            if (c.commentId === parentCommentId) {
              const currentReplies = c.replies || [];
              return {
                ...c,
                replyCount: (c.replyCount || currentReplies.length) + 1,
                replies: [...currentReplies, newComment],
              };
            }
            return c;
          });
          return {
            ...item,
            commentsCount: (item.commentsCount || existing.length) + 1,
            comments: updatedComments,
          };
        } else {
          // Top-level comment
          return {
            ...item,
            commentsCount: (item.commentsCount || existing.length) + 1,
            comments: [newComment, ...existing],
            topComments: [newComment, ...topComments.slice(0, 1)],
          };
        }
      }
      return item;
    });

    set({ feedItems: updated });

    // Sync new comment to userPosts in userStore
    const userPosts = useUserStore.getState().userPosts;
    if (userPosts && userPosts.length > 0) {
      const updatedUserPosts = userPosts.map((item) => {
        if (item.id === postId) {
          const existing = item.comments || [];
          const topComments = item.topComments || [];
          if (parentCommentId) {
            const updatedComments = existing.map((c) => {
              if (c.commentId === parentCommentId) {
                const currentReplies = c.replies || [];
                return {
                  ...c,
                  replyCount: (c.replyCount || currentReplies.length) + 1,
                  replies: [...currentReplies, newComment],
                };
              }
              return c;
            });
            return {
              ...item,
              commentsCount: (item.commentsCount || existing.length) + 1,
              comments: updatedComments,
            };
          } else {
            return {
              ...item,
              commentsCount: (item.commentsCount || existing.length) + 1,
              comments: [newComment, ...existing],
              topComments: [newComment, ...topComments.slice(0, 1)],
            };
          }
        }
        return item;
      });
      useUserStore.setState({ userPosts: updatedUserPosts });
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (isUuid.test(postId)) {
      try {
        await commentService.createComment(postId, {
          content: text,
          parentCommentId: parentCommentId || null,
        });
        await get().fetchComments(postId);
      } catch (err: any) {
        console.log('[OutfitStore] Create comment error:', err);
        const errMsg =
          err.response?.data?.detail ||
          err.response?.data?.message ||
          err.response?.data?.title ||
          'Yorum kaydedilemedi. Lütfen tekrar deneyin.';
        alertService.error(errMsg, 'Hata');
      }
    }
  },

  fetchComments: async (postId: string) => {
    if (!postId) return;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(postId);
    if (!isUuid) return;

    set({ isCommentsLoading: true });
    try {
      const response = await commentService.getComments(postId);
      const raw = response?.value ?? (response as any)?.data ?? response;
      const items = Array.isArray(raw) ? raw : [];
      const currentUser = useAuthStore.getState().user;

      const formatTimeAgo = (dateStr?: string) => {
        if (!dateStr) return 'şimdi';
        const now = Date.now();
        const past = new Date(dateStr).getTime();
        const diffMins = Math.floor((now - past) / (1000 * 60));
        if (diffMins < 1) return 'şimdi';
        if (diffMins < 60) return `${diffMins}d`;
        const diffHours = Math.floor(diffMins / 60);
        if (diffHours < 24) return `${diffHours}s`;
        const diffDays = Math.floor(diffHours / 24);
        return `${diffDays}g`;
      };

      const commentLikesKey = getUserCommentLikesKey(currentUser?.id);
      const storedLikes =
        mmkvStorage.getItem<Record<string, { isLiked: boolean; count: number }>>(
          commentLikesKey
        ) || {};
      const currentPost = get().feedItems.find((i) => i.id === postId);
      const existingCommentsMap = new Map(
        currentPost?.comments?.map((c) => [c.commentId, c]) || []
      );

      const mappedComments: ExtendedCommentDto[] = items.map((c) => {
        const isMe = currentUser && c.userId === currentUser.id;
        const existing = existingCommentsMap.get(c.commentId);
        const stored = storedLikes[c.commentId];
        const cachedAuthor = userProfileCache.get(c.userId);

        const isLiked = c.isLikedByMe ?? existing?.isLiked ?? stored?.isLiked ?? false;
        const likesCount = c.likeCount ?? existing?.likesCount ?? stored?.count ?? 0;
        const replyCount = c.replyCount ?? existing?.replyCount ?? existing?.replies?.length ?? 0;

        return {
          ...c,
          likeCount: c.likeCount,
          replyCount,
          parentCommentId: c.parentCommentId || null,
          username: isMe
            ? (currentUser.username || currentUser.fullName || 'Benim Profilim')
            : (c.username || cachedAuthor?.username || (c.userId?.startsWith('5f6de6') ? 'oguzhan57' : (c.userId ? `user_${c.userId.substring(0, 6)}` : 'FotpuStyle'))),
          userAvatarUrl: isMe
            ? (currentUser.profilePictureUrl || (currentUser as any).avatarUrl)
            : (c.profilePictureUrl || cachedAuthor?.userAvatarUrl || c.userAvatarUrl || null),
          timeAgo: formatTimeAgo(c.createdAt),
          likesCount,
          isLiked,
          replies: existing?.replies || [],
        };
      });

      // Nest replies into their parent comments if returned in a flat list
      const topLevelComments: ExtendedCommentDto[] = [];
      const replyComments: ExtendedCommentDto[] = [];
      mappedComments.forEach((mc) => {
        if (mc.parentCommentId) {
          replyComments.push(mc);
        } else {
          topLevelComments.push(mc);
        }
      });

      replyComments.forEach((rc) => {
        const parent = topLevelComments.find((tc) => tc.commentId === rc.parentCommentId);
        if (parent) {
          if (!parent.replies) parent.replies = [];
          if (!parent.replies.some((existing) => existing.commentId === rc.commentId)) {
            parent.replies.push(rc);
          }
          parent.replyCount = Math.max(parent.replyCount || 0, parent.replies.length);
        }
      });

      const finalComments = topLevelComments.length > 0 ? topLevelComments : mappedComments;

      // Background fetch missing comment user profiles
      const missingCommentUserIds = items
        .filter((c) => !c.username)
        .map((c) => c.userId)
        .filter((uid) => uid && uid !== currentUser?.id && !userProfileCache.has(uid));

      if (missingCommentUserIds.length > 0) {
        userProfileCache.fetchBatch(missingCommentUserIds).then((profilesMap) => {
          set((state) => ({
            feedItems: state.feedItems.map((post) => {
              if (post.id !== postId || !post.comments) return post;
              return {
                ...post,
                comments: post.comments.map((cm) => {
                  const prof = profilesMap.get(cm.userId);
                  return prof && prof.username
                    ? {
                        ...cm,
                        username: prof.username,
                        userAvatarUrl: prof.userAvatarUrl || cm.userAvatarUrl,
                      }
                    : cm;
                }),
              };
            }),
          }));
        });
      }

      const { feedItems } = get();
      const updated = feedItems.map((item) => {
        if (item.id === postId) {
          return {
            ...item,
            commentsCount: Math.max(item.commentsCount || 0, items.length),
            comments: finalComments,
            topComments: finalComments.slice(0, 2),
          };
        }
        return item;
      });

      set({ feedItems: updated });

      // Sync to userPosts in userStore
      const userPosts = useUserStore.getState().userPosts;
      if (userPosts && userPosts.length > 0) {
        const updatedUserPosts = userPosts.map((item) => {
          if (item.id === postId) {
            return {
              ...item,
              commentsCount: Math.max(item.commentsCount || 0, items.length),
              comments: finalComments,
              topComments: finalComments.slice(0, 2),
            };
          }
          return item;
        });
        useUserStore.setState({ userPosts: updatedUserPosts });
      }
    } catch (err) {
      console.log('[OutfitStore] Failed to fetch comments for post:', postId, err);
    } finally {
      set({ isCommentsLoading: false });
    }
  },

  fetchReplies: async (postId: string, commentId: string) => {
    if (!postId || !commentId) return;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!isUuid.test(postId) || !isUuid.test(commentId)) return;

    try {
      const response = await commentService.getReplies(postId, commentId);
      const raw = response?.value ?? (response as any)?.data ?? response;
      const items = Array.isArray(raw) ? raw : [];
      const currentUser = useAuthStore.getState().user;
      const commentLikesKey = getUserCommentLikesKey(currentUser?.id);
      const storedLikes =
        mmkvStorage.getItem<Record<string, { isLiked: boolean; count: number }>>(
          commentLikesKey
        ) || {};

      const formatTimeAgo = (dateStr?: string) => {
        if (!dateStr) return 'şimdi';
        const now = Date.now();
        const past = new Date(dateStr).getTime();
        const diffMins = Math.floor((now - past) / (1000 * 60));
        if (diffMins < 1) return 'şimdi';
        if (diffMins < 60) return `${diffMins}d`;
        const diffHours = Math.floor(diffMins / 60);
        if (diffHours < 24) return `${diffHours}s`;
        const diffDays = Math.floor(diffHours / 24);
        return `${diffDays}g`;
      };

      const mappedReplies: ExtendedCommentDto[] = items.map((c) => {
        const isMe = currentUser && c.userId === currentUser.id;
        const stored = storedLikes[c.commentId];
        const cachedAuthor = userProfileCache.get(c.userId);
        return {
          ...c,
          username: isMe
            ? (currentUser.username || currentUser.fullName || 'Benim Profilim')
            : (c.username || cachedAuthor?.username || (c.userId?.startsWith('5f6de6') ? 'oguzhan57' : (c.userId ? `user_${c.userId.substring(0, 6)}` : 'FotpuStyle'))),
          userAvatarUrl: isMe
            ? (currentUser.profilePictureUrl || (currentUser as any).avatarUrl)
            : (c.profilePictureUrl || cachedAuthor?.userAvatarUrl || c.userAvatarUrl || null),
          timeAgo: formatTimeAgo(c.createdAt),
          likesCount: c.likeCount ?? stored?.count ?? 0,
          isLiked: c.isLikedByMe ?? stored?.isLiked ?? false,
        };
      });

      set((state) => ({
        feedItems: state.feedItems.map((post) => {
          if (post.id !== postId || !post.comments) return post;
          return {
            ...post,
            comments: post.comments.map((cm) => {
              if (cm.commentId === commentId) {
                return {
                  ...cm,
                  replies: mappedReplies,
                  replyCount: Math.max(cm.replyCount || 0, mappedReplies.length),
                };
              }
              return cm;
            }),
          };
        }),
      }));
    } catch (err) {
      console.log('[OutfitStore] Failed to fetch replies:', err);
    }
  },

  toggleCommentLike: async (postId: string, commentId: string) => {
    const { feedItems } = get();
    const currentUser = useAuthStore.getState().user;
    const commentLikesKey = getUserCommentLikesKey(currentUser?.id);
    const storedLikes =
      mmkvStorage.getItem<Record<string, { isLiked: boolean; count: number }>>(
        commentLikesKey
      ) || {};

    let toggledIsLiked = false;
    let toggledCount = 0;

    const updated = feedItems.map((item) => {
      if (item.id === postId && item.comments) {
        const updatedComments = item.comments.map((c) => {
          if (c.commentId === commentId) {
            const isLiked = !c.isLiked;
            const currentLikes = c.likesCount || 0;
            const newCount = isLiked ? currentLikes + 1 : Math.max(0, currentLikes - 1);
            toggledIsLiked = isLiked;
            toggledCount = newCount;
            return {
              ...c,
              isLiked,
              likesCount: newCount,
            };
          }
          // Also check nested replies
          if (c.replies && c.replies.length > 0) {
            const updatedReplies = c.replies.map((r) => {
              if (r.commentId === commentId) {
                const isLiked = !r.isLiked;
                const currentLikes = r.likesCount || 0;
                const newCount = isLiked ? currentLikes + 1 : Math.max(0, currentLikes - 1);
                toggledIsLiked = isLiked;
                toggledCount = newCount;
                return {
                  ...r,
                  isLiked,
                  likesCount: newCount,
                };
              }
              return r;
            });
            return { ...c, replies: updatedReplies };
          }
          return c;
        });

        storedLikes[commentId] = { isLiked: toggledIsLiked, count: toggledCount };

        const updatedTopComments = item.topComments?.map((tc) => {
          if (tc.commentId === commentId) {
            return {
              ...tc,
              isLiked: toggledIsLiked,
              likesCount: toggledCount,
            };
          }
          return tc;
        });

        return {
          ...item,
          comments: updatedComments,
          topComments: updatedTopComments || item.topComments,
        };
      }
      return item;
    });

    set({ feedItems: updated });
    mmkvStorage.setItem(commentLikesKey, storedLikes);

    // Sync to userPosts in userStore
    const userPosts = useUserStore.getState().userPosts;
    if (userPosts && userPosts.length > 0) {
      const updatedUserPosts = userPosts.map((item) => {
        if (item.id === postId && item.comments) {
          const uComments = item.comments.map((c) => {
            if (c.commentId === commentId) {
              return {
                ...c,
                isLiked: toggledIsLiked,
                likesCount: toggledCount,
              };
            }
            if (c.replies && c.replies.length > 0) {
              const uReplies = c.replies.map((r) => {
                if (r.commentId === commentId) {
                  return {
                    ...r,
                    isLiked: toggledIsLiked,
                    likesCount: toggledCount,
                  };
                }
                return r;
              });
              return { ...c, replies: uReplies };
            }
            return c;
          });
          return { ...item, comments: uComments };
        }
        return item;
      });
      useUserStore.setState({ userPosts: updatedUserPosts });
    }

    // Call backend API if valid UUIDs
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (currentUser?.id && isUuid.test(postId) && isUuid.test(commentId)) {
      try {
        const res = toggledIsLiked
          ? await commentService.likeComment(postId, commentId)
          : await commentService.unlikeComment(postId, commentId);
        // Sunucunun gerçek beğeni sayısıyla düzelt (çift dokunma / eşzamanlı beğeniler)
        const fix = (c: ExtendedCommentDto): ExtendedCommentDto =>
          c.commentId === commentId
            ? { ...c, isLiked: res.isLiked, likesCount: res.likeCount, likeCount: res.likeCount }
            : { ...c, replies: c.replies?.map(fix) };
        set((state) => ({
          feedItems: state.feedItems.map((p) =>
            p.id === postId ? { ...p, comments: p.comments?.map(fix), topComments: p.topComments?.map(fix) } : p
          ),
        }));
      } catch (err: any) {
        console.log('[OutfitStore] Yorum beğenisi kaydedilemedi:', err?.message);
      }
    }
  },

  deletePost: async (postId: string) => {
    await postService.deletePost(postId);
    set((state) => ({
      feedItems: state.feedItems.filter((p) => p.id !== postId),
      discoverIds: state.discoverIds.filter((id) => id !== postId),
      discoverTotal: state.discoverIds.includes(postId) ? Math.max(0, state.discoverTotal - 1) : state.discoverTotal,
      savedItems: state.savedItems.filter((p) => p.id !== postId),
    }));
    const userPosts = useUserStore.getState().userPosts;
    if (userPosts?.some((p) => p.id === postId)) {
      useUserStore.setState({ userPosts: userPosts.filter((p) => p.id !== postId) });
    }
  },

  updatePostDescription: async (postId: string, description: string) => {
    await postService.updatePost(postId, { description });
    patchPostEverywhere(set, postId, (p) => ({ ...p, description }));
    set((state) => ({
      savedItems: state.savedItems.map((p) => (p.id === postId ? { ...p, description } : p)),
    }));
    // Etiketler sunucuda açıklamadan yeniden çıkarılır: güncel halini çek
    postService
      .getPost(postId)
      .then((dto) => patchPostEverywhere(set, postId, (p) => mapPostDto(dto, p)))
      .catch(() => undefined);
  },

  createOutfitPost: async (postData, onProgress, signal) => {
    const currentUser = useAuthStore.getState().user || MOCK_CURRENT_USER;
    const { media } = postData;

    // Hazırlanmış medyayı yükle (ilerleme çubuğu için onProgress)
    const created = await postService.createPost(
      {
        description: postData.description,
        fileUri: media.uri,
        fileType: media.type,
        fileName: media.fileName,
        posterUri: media.posterUri,
        tags: postData.tags,
        audience: postData.audience,
      },
      onProgress,
      signal
    );

    const newPost: ExtendedPostDto = {
      id: created.postId,
      userId: currentUser.id || MOCK_CURRENT_USER.id,
      username: currentUser.username || currentUser.fullName || undefined,
      userAvatarUrl: (currentUser as any).profilePictureUrl || (currentUser as any).avatarUrl || null,
      title: postData.title || null,
      description: postData.description,
      // Sunucu URL'si hazır olana kadar yerel dosyayı göster: önbellekte, anında açılır
      mediaUrl: created.mediaUrl || media.uri,
      thumbnailUrl: created.thumbnailUrl || media.posterUri || media.uri,
      isVideo: created.isVideo,
      width: created.width,
      height: created.height,
      placeholderColor: created.placeholderColor,
      durationSeconds: created.durationSeconds,
      audience: postData.audience,
      category: postData.audience !== undefined ? AUDIENCE_TO_CATEGORY[postData.audience] : undefined,
      season: postData.season || null,
      tags: postData.tags || [],
      averageRating: 0,
      totalVotes: 0,
      userRating: undefined,
      isSaved: false,
      isOwner: true,
      commentsCount: 0,
      comments: [],
      createdAt: new Date().toISOString(),
    };

    set((state) => ({ feedItems: [newPost, ...state.feedItems.filter((i) => i.id !== newPost.id)] }));
  },

  reset: () => {
    set({
      savedItems: [],
      feedItems: [],
      currentPage: 1,
      hasNextPage: true,
      isLoading: false,
      isRefreshing: false,
      isCommentsLoading: false,
      error: null,
    });
  },
}));

