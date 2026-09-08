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
import { normalizeRating } from '@/utils/rating';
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
  createOutfitPost: (post: {
    title?: string;
    description: string;
    fileUri: string;
    category?: string;
    season?: string;
    tags?: string[];
  }) => Promise<void>;
  reset: () => void;
}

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

  fetchFeed: async (reset = false) => {
    const { currentPage, hasNextPage, isLoading, feedItems } = get();
    if (isLoading || (!hasNextPage && !reset)) return;

    const pageToFetch = reset ? 1 : currentPage;
    set({ isLoading: true, error: null });

    try {
      const response = await postService.getFeed(pageToFetch, 10);
      const pagedData = response.value;

      if (pagedData?.items && pagedData.items.length > 0) {
        const currentUser = useAuthStore.getState().user;
        const existingMap = new Map(feedItems.map((i) => [i.id, i]));
        const savedKey = getUserSavedKey(currentUser?.id);
        const ratingsKey = getUserRatingsKey(currentUser?.id);

        const savedIdsFromStorage = new Set(
          mmkvStorage.getItem<string[]>(savedKey) || []
        );
        const userRatingsFromStorage =
          mmkvStorage.getItem<Record<string, number>>(ratingsKey) || {};

        const mappedBackendItems = pagedData.items.map((item) => {
          const existing = existingMap.get(item.id);
          const isCurrentUser = currentUser && item.userId === currentUser.id;
          const isSaved = Boolean(savedIdsFromStorage.has(item.id));
          const userRating = existing?.userRating ?? userRatingsFromStorage[item.id] ?? undefined;
          const cachedAuthor = userProfileCache.get(item.userId);

          const username = isCurrentUser
            ? (currentUser.username || currentUser.fullName || 'Benim Profilim')
            : (cachedAuthor?.username || item.username || (item.userId?.startsWith('5f6de6') ? 'oguzhan57' : (item.userId ? `user_${item.userId.substring(0, 6)}` : 'FotpuStyle')));

          const userAvatarUrl = isCurrentUser
            ? (currentUser.profilePictureUrl || (currentUser as any).avatarUrl)
            : (cachedAuthor?.userAvatarUrl || item.userAvatarUrl || null);

          return {
            ...item,
            username,
            userAvatarUrl,
            averageRating: item.averageRating ?? 0,
            totalVotes: item.totalVotes ?? 0,
            isSaved,
            userRating,
            comments: existing?.comments || [],
            commentsCount: existing?.comments?.length ?? existing?.commentsCount ?? 0,
            topComments: existing?.topComments || [],
          };
        });

        const newItems = reset ? mappedBackendItems : [...feedItems, ...mappedBackendItems];

        set({
          feedItems: newItems as ExtendedPostDto[],
          currentPage: pagedData.page + 1,
          hasNextPage: pagedData.hasNextPage,
          isLoading: false,
        });

        // Pre-fetch saved posts from backend to mark isSaved accurately for this user
        if (currentUser?.id) {
          socialService
            .getSavedPosts(1, 100)
            .then((savedPosts) => {
              const fetchedIds = Array.isArray(savedPosts)
                ? savedPosts
                    .map((p: any) =>
                      typeof p === 'string' ? p : (p.postId || p.id || p.post?.id)
                    )
                    .filter(Boolean)
                : [];

              const currentSet = new Set(fetchedIds);
              mmkvStorage.setItem(savedKey, Array.from(currentSet));

              const currentItems = get().feedItems;
              const itemsWithSaved = currentItems.map((item) => ({
                ...item,
                isSaved: currentSet.has(item.id),
              }));
              set({ feedItems: itemsWithSaved });
            })
            .catch(() => {
              // Silently ignore
            });
        }

        // Fetch missing author profiles in background so real usernames display
        const missingUserIds = pagedData.items
          .map((i) => i.userId)
          .filter((uid) => uid && uid !== currentUser?.id && !userProfileCache.has(uid));

        if (missingUserIds.length > 0) {
          userProfileCache.fetchBatch(missingUserIds).then((profilesMap) => {
            set((state) => ({
              feedItems: state.feedItems.map((post) => {
                const prof = profilesMap.get(post.userId);
                if (prof && prof.username) {
                  return {
                    ...post,
                    username: prof.username,
                    userAvatarUrl: prof.userAvatarUrl || post.userAvatarUrl,
                  };
                }
                return post;
              }),
            }));
          });
        }

        // Automatically fetch comments in background so comment count and snippets show on cards
        mappedBackendItems.forEach((post) => {
          if (
            post.id &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              post.id
            )
          ) {
            get().fetchComments(post.id);
          }
        });
      } else {
        set({ feedItems: MOCK_POSTS, isLoading: false, hasNextPage: false });
      }
    } catch (error: any) {
      console.log('[OutfitStore] Using rich mock test posts');
      const userCreatedPosts = feedItems.filter((item) => item.id.startsWith('user_post_'));
      set({
        feedItems: userCreatedPosts.length > 0 ? [...userCreatedPosts, ...MOCK_POSTS] : MOCK_POSTS,
        isLoading: false,
        hasNextPage: false,
      });
    }
  },

  refreshFeed: async () => {
    set({ isRefreshing: true });
    await get().fetchFeed(true);
    set({ isRefreshing: false });
  },

  setCategoryFilter: (category: string) => {
    set({ selectedCategory: category });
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

    const target = feedItems.find((i) => i.id === postId);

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
    const { feedItems } = get();
    const currentUser = useAuthStore.getState().user;
    const ratingsKey = getUserRatingsKey(currentUser?.id);
    const normalizedScore = Number(score.toFixed(1));

    // Check if user already rated
    const userRatings =
      mmkvStorage.getItem<Record<string, number>>(ratingsKey) || {};
    const existingPost =
      feedItems.find((i) => i.id === postId) ||
      useUserStore.getState().userPosts.find((i) => i.id === postId);

    const hasAlreadyRated = Boolean(existingPost?.userRating || userRatings[postId]);
    const previousRating = existingPost?.userRating || userRatings[postId] || 0;

    // Save user's rating to local storage immediately so it persists across sessions
    userRatings[postId] = normalizedScore;
    mmkvStorage.setItem(ratingsKey, userRatings);


    // Optimistic UI update in feedItems
    const updated = feedItems.map((item) => {
      if (item.id === postId) {
        const currentVotes = item.totalVotes || 0;
        const currentAvg = normalizeRating(item.averageRating) || normalizedScore;
        let total = currentVotes;
        let newAvg = normalizedScore;

        if (hasAlreadyRated && currentVotes > 0) {
          total = currentVotes;
          newAvg = Number(
            ((currentAvg * currentVotes - previousRating + normalizedScore) / total).toFixed(1)
          );
        } else {
          total = currentVotes + 1;
          newAvg = Number(
            ((currentAvg * currentVotes + normalizedScore) / total).toFixed(1)
          );
        }

        return {
          ...item,
          averageRating: newAvg,
          totalVotes: total,
          userRating: normalizedScore,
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
          const currentVotes = item.totalVotes || 0;
          const currentAvg = normalizeRating(item.averageRating) || normalizedScore;
          let total = currentVotes;
          let newAvg = normalizedScore;

          if (hasAlreadyRated && currentVotes > 0) {
            total = currentVotes;
            newAvg = Number(
              ((currentAvg * currentVotes - previousRating + normalizedScore) / total).toFixed(1)
            );
          } else {
            total = currentVotes + 1;
            newAvg = Number(
              ((currentAvg * currentVotes + normalizedScore) / total).toFixed(1)
            );
          }

          return {
            ...item,
            averageRating: newAvg,
            totalVotes: total,
            userRating: normalizedScore,
          };
        }
        return item;
      });
      useUserStore.setState({ userPosts: updatedUserPosts });
    }

    try {
      await ratingService.ratePost({ postId, score: normalizedScore });

      // Refresh current user profile so UserScore is refreshed directly from backend DB
      const currentUser = useAuthStore.getState().user;
      if (currentUser?.id) {
        useUserStore.getState().fetchProfile(currentUser.id);
      }
    } catch (error: any) {
      console.log('[OutfitStore] Rating sync error:', error);
      alertService.error(
        error?.response?.data?.detail || error?.response?.data?.message || 'Puan kaydedilemedi.',
        'Hata'
      );
    }
  },

  addComment: async (postId: string, text: string, parentCommentId?: string | null) => {
    const { feedItems } = get();
    const currentUser = useAuthStore.getState().user;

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
    if (isUuid.test(postId) && isUuid.test(currentUser.id)) {
      try {
        await commentService.createComment(postId, {
          userId: currentUser.id,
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

        const isLiked = existing?.isLiked ?? stored?.isLiked ?? false;
        const likesCount = c.likeCount ?? existing?.likesCount ?? stored?.count ?? 0;
        const replyCount = c.replyCount ?? existing?.replyCount ?? existing?.replies?.length ?? 0;

        return {
          ...c,
          likeCount: c.likeCount,
          replyCount,
          parentCommentId: c.parentCommentId || null,
          username: isMe
            ? (currentUser.username || currentUser.fullName || 'Benim Profilim')
            : (cachedAuthor?.username || c.username || (c.userId?.startsWith('5f6de6') ? 'oguzhan57' : (c.userId ? `user_${c.userId.substring(0, 6)}` : 'FotpuStyle'))),
          userAvatarUrl: isMe
            ? (currentUser.profilePictureUrl || (currentUser as any).avatarUrl)
            : (cachedAuthor?.userAvatarUrl || c.userAvatarUrl || null),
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
            commentsCount: items.length,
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
              commentsCount: items.length,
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
            : (cachedAuthor?.username || c.username || (c.userId?.startsWith('5f6de6') ? 'oguzhan57' : (c.userId ? `user_${c.userId.substring(0, 6)}` : 'FotpuStyle'))),
          userAvatarUrl: isMe
            ? (currentUser.profilePictureUrl || (currentUser as any).avatarUrl)
            : (cachedAuthor?.userAvatarUrl || c.userAvatarUrl || null),
          timeAgo: formatTimeAgo(c.createdAt),
          likesCount: c.likeCount ?? stored?.count ?? 0,
          isLiked: stored?.isLiked ?? false,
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
    if (
      currentUser?.id &&
      isUuid.test(postId) &&
      isUuid.test(commentId) &&
      isUuid.test(currentUser.id)
    ) {
      try {
        if (toggledIsLiked) {
          await commentService.likeComment(postId, commentId, currentUser.id);
        } else {
          await commentService.unlikeComment(postId, commentId, currentUser.id);
        }
      } catch (err) {
        console.log('[OutfitStore] Toggle comment like API error (optimistic update kept):', err);
      }
    }
  },

  createOutfitPost: async (postData) => {
    const currentUser = useAuthStore.getState().user || MOCK_CURRENT_USER;
    const newPost: ExtendedPostDto = {
      id: `user_post_${Date.now()}`,
      userId: currentUser.id || MOCK_CURRENT_USER.id,
      username: currentUser.username || currentUser.fullName || 'BenimKombinim',
      userAvatarUrl:
        ((currentUser as any).avatarUrl || (currentUser as any).profilePictureUrl) ||
        MOCK_CURRENT_USER.avatarUrl,
      title: postData.title || 'Yeni Kombin',
      description: postData.description,
      mediaUrl: postData.fileUri,
      thumbnailUrl: postData.fileUri,
      isVideo: false,
      category: postData.category || 'female',
      season: postData.season || 'summer',
      tags: postData.tags || ['#OOTD', '#YeniKombin'],
      averageRating: 0,
      totalVotes: 0,
      userRating: undefined,
      isSaved: false,
      isLiked: false,
      commentsCount: 0,
      comments: [],
      createdAt: new Date().toISOString(),
    };

    // Send to backend API
    await postService.createPost({
      userId: currentUser.id || MOCK_CURRENT_USER.id,
      description: postData.description,
      fileUri: postData.fileUri,
      fileType: 'image/jpeg',
      fileName: `outfit_${Date.now()}.jpg`,
      tags: postData.tags,
    });

    // Prepend to active feed items upon successful creation
    const { feedItems } = get();
    const filtered = feedItems.filter((item) => item.id !== newPost.id);
    set({ feedItems: [newPost, ...filtered] });
  },

  reset: () => {
    set({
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

