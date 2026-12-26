import apiClient from './client';
import { FollowUserCommand, UnfollowUserCommand } from '@/types/social';
import { PostDto } from '@/types/post';

export const socialService = {
  /** Takip eden kişi her zaman JWT'deki kullanıcıdır; sadece takip edilecek kişi gönderilir. */
  followUser: async (command: FollowUserCommand): Promise<void> => {
    await apiClient.post('/api/social/follows', { followingId: command.followingId });
  },

  /** Gövdeli DELETE bazı Android sürümlerinde düşürüldüğü için id adreste gönderilir. */
  unfollowUser: async (command: UnfollowUserCommand): Promise<void> => {
    await apiClient.delete(`/api/social/follows/${command.followingId}`);
  },

  getFollowers: async (
    userId: string,
    pageNumber = 1,
    pageSize = 20
  ): Promise<{ items: any[]; totalCount: number }> => {
    try {
      const response = await apiClient.get<any>(`/api/social/follows/${userId}/followers`, {
        params: { pageNumber, pageSize },
      });
      const d = response.data;
      const items =
        d?.value?.items ||
        d?.items ||
        d?.value ||
        d?.data ||
        (Array.isArray(d) ? d : []);
      const totalCount = d?.value?.totalCount ?? d?.totalCount ?? items.length;
      return { items, totalCount };
    } catch (err: any) {
      console.log('[SocialService] getFollowers error:', err?.message);
      return { items: [], totalCount: 0 };
    }
  },

  getFollowing: async (
    userId: string,
    pageNumber = 1,
    pageSize = 20
  ): Promise<{ items: any[]; totalCount: number }> => {
    try {
      const response = await apiClient.get<any>(`/api/social/follows/${userId}/following`, {
        params: { pageNumber, pageSize },
      });
      const d = response.data;
      const items =
        d?.value?.items ||
        d?.items ||
        d?.value ||
        d?.data ||
        (Array.isArray(d) ? d : []);
      const totalCount = d?.value?.totalCount ?? d?.totalCount ?? items.length;
      return { items, totalCount };
    } catch (err: any) {
      console.log('[SocialService] getFollowing error:', err?.message);
      return { items: [], totalCount: 0 };
    }
  },

  savePost: async (postId: string): Promise<void> => {
    await apiClient.post(`/api/social/saved-posts/${postId}`);
  },

  unsavePost: async (postId: string): Promise<void> => {
    await apiClient.delete(`/api/social/saved-posts/${postId}`);
  },

  getSavedPosts: async (pageNumber = 1, pageSize = 50): Promise<any[]> => {
    try {
      const response = await apiClient.get<any>('/api/social/saved-posts', {
        params: { pageNumber, pageSize },
      });
      const d = response.data;
      if (Array.isArray(d)) return d;
      if (Array.isArray(d?.value)) return d.value;
      if (Array.isArray(d?.value?.items)) return d.value.items;
      if (Array.isArray(d?.data)) return d.data;
      if (Array.isArray(d?.data?.items)) return d.data.items;
      if (Array.isArray(d?.items)) return d.items;
      return [];
    } catch (err: any) {
      console.log('[SocialService] getSavedPosts error:', err?.message);
      return [];
    }
  },
};
