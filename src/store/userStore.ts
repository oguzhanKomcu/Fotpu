import { create } from 'zustand';
import { UserProfileDto } from '@/types/user';
import { PostDto } from '@/types/post';
import { ExtendedPostDto } from '@/services/mock/testData';
import { userService } from '@/services/api/userService';
import { postService } from '@/services/api/postService';
import { socialService } from '@/services/api/socialService';
import { useAuthStore } from './authStore';
import { useOutfitStore } from './outfitStore';
import { mmkvStorage, getUserRatingsKey } from '@/services/storage/mmkv';
import { userProfileCache } from '@/services/cache/userProfileCache';

interface UserState {
  profile: UserProfileDto | null;
  userPosts: ExtendedPostDto[];
  activeTab: 'combos' | 'outfits';
  isLoading: boolean;
  error: string | null;

  // Actions
  fetchProfile: (userId?: string) => Promise<void>;
  fetchUserPosts: (userId?: string) => Promise<void>;
  setActiveTab: (tab: 'combos' | 'outfits') => void;
  reset: () => void;
}

export const useUserStore = create<UserState>((set) => ({
  profile: null,
  userPosts: [],
  activeTab: 'combos',
  isLoading: false,
  error: null,

  fetchProfile: async (userId?: string) => {
    try {
      set({ isLoading: true, error: null });
      const currentUser = useAuthStore.getState().user;
      const isMe = !userId || userId === currentUser?.id;

      let profile: UserProfileDto;
      if (isMe) {
        profile = await userService.getCurrentUser();
        if (profile) {
          useAuthStore.getState().updateUser(profile);
        }
      } else {
        try {
          profile = await userService.getUserProfile(userId!);
        } catch {
          profile = await userService.getCurrentUser();
        }
      }

      // Fetch fresh followers & following counts from DB
      const targetId = profile?.id || currentUser?.id;
      if (targetId) {
        try {
          const [followersRes, followingRes] = await Promise.allSettled([
            socialService.getFollowers(targetId, 1, 1),
            socialService.getFollowing(targetId, 1, 1),
          ]);

          let fCount = profile?.followersCount;
          let fingCount = profile?.followingCount;

          if (followersRes.status === 'fulfilled') {
            fCount = followersRes.value.totalCount;
          }
          if (followingRes.status === 'fulfilled') {
            fingCount = followingRes.value.totalCount;
          }

          profile = {
            ...profile,
            followersCount: fCount ?? profile?.followersCount ?? 0,
            followingCount: fingCount ?? profile?.followingCount ?? 0,
          };
        } catch {
          // ignore count error
        }
      }

      set({ profile, isLoading: false });
    } catch (error: any) {
      set({ error: error.message || 'Profil yüklenemedi', isLoading: false });
    }
  },

  fetchUserPosts: async (userId?: string) => {
    try {
      const currentUser = useAuthStore.getState().user;
      const targetUserId = userId || currentUser?.id;
      const response = await postService.getFeed(1, 50);
      if (response.value?.items) {
        const rawItems = response.value.items;
        // Strictly filter by target user ID. Do NOT fallback to all feed items if user has 0 posts!
        const matchingItems = targetUserId
          ? rawItems.filter((item) => item.userId === targetUserId)
          : [];
        const finalItems = matchingItems;

        const existingFeedItems = useOutfitStore.getState().feedItems || [];
        const existingFeedMap = new Map(existingFeedItems.map((i) => [i.id, i]));
        const userRatingsFromStorage =
          mmkvStorage.getItem<Record<string, number>>(getUserRatingsKey(currentUser?.id)) || {};

        const mapped: ExtendedPostDto[] = finalItems.map((item) => {
          const isCurrentUser = currentUser && item.userId === currentUser.id;
          const fromFeed = existingFeedMap.get(item.id);
          const userRating = fromFeed?.userRating ?? userRatingsFromStorage[item.id] ?? undefined;
          const cachedAuthor = userProfileCache.get(item.userId);

          const username = isCurrentUser
            ? (currentUser.username || currentUser.fullName || 'Benim Profilim')
            : (cachedAuthor?.username || item.username || (item.userId?.startsWith('5f6de6') ? 'oguzhan57' : (item.userId ? `user_${item.userId.substring(0, 6)}` : 'FotpuStyle')));

          const userAvatarUrl = isCurrentUser
            ? (currentUser.profilePictureUrl || (currentUser as any).avatarUrl)
            : (cachedAuthor?.userAvatarUrl || item.userAvatarUrl);

          return {
            ...item,
            username,
            userAvatarUrl,
            averageRating: item.averageRating ?? 0,
            totalVotes: item.totalVotes ?? 0,
            userRating,
            comments: fromFeed?.comments || [],
            commentsCount: fromFeed?.commentsCount ?? fromFeed?.comments?.length ?? 0,
            topComments: fromFeed?.topComments || [],
            isSaved: fromFeed?.isSaved ?? item.isSaved ?? false,
            isLiked: fromFeed?.isLiked ?? item.isLiked ?? false,
          };
        });

        set({ userPosts: mapped });

        // Fetch comments for all user posts in background so comments and counts display accurately
        mapped.forEach((p) => {
          if (p.id) {
            useOutfitStore.getState().fetchComments(p.id);
          }
        });
      } else {
        set({ userPosts: [] });
      }
    } catch (error: any) {
      console.log('[UserStore] Error fetching user posts:', error.message);
      set({ userPosts: [] });
    }
  },

  setActiveTab: (tab: 'combos' | 'outfits') => {
    set({ activeTab: tab });
  },

  reset: () => {
    set({
      profile: null,
      userPosts: [],
      activeTab: 'combos',
      isLoading: false,
      error: null,
    });
  },
}));

