import { Platform } from 'react-native';
import apiClient from './client';
import {
  PostDto,
  PostDtoPagedListResult,
  CreatePostPayload,
  CreatePostResponse,
  UpdatePostRequest,
  FeedFilters,
  HashtagDto, LeaderboardDto, LeaderboardPeriod, WeeklyThemeDto, ThemeResultDto,
  HashtagSort,
  ReportReason,
} from '@/types/post';
import { AUDIENCE, Audience } from '@/constants/rules';

/** Yükleme ilerlemesi: 0–1 */
export type UploadProgressHandler = (fraction: number) => void;

const fileUri = (uri: string) => (Platform.OS === 'ios' ? uri.replace('file://', '') : uri);

export const postService = {
  /**
   * GET /api/Posts — Feed. Sunucu yazar adı/avatarı, yorum sayısı, benim puanım ve
   * kaydettim mi bilgisini AYNI cevapta verir; post başına ek istek atılmaz.
   */
  getFeed: async (page = 1, pageSize = 10, filters: FeedFilters = {}): Promise<PostDtoPagedListResult> => {
    const response = await apiClient.get<PostDtoPagedListResult>('/api/Posts', {
      params: {
        page,
        pageSize,
        ...(filters.audience !== undefined ? { audience: filters.audience } : {}),
        ...(filters.userId ? { userId: filters.userId } : {}),
        ...(filters.tag ? { tag: filters.tag } : {}),
        ...(filters.since ? { since: filters.since } : {}),
      },
    });
    return response.data;
  },

  /** GET /api/Posts/hashtags — Keşfet'teki sıralı etiket listesi (q: önek araması). */
  getHashtags: async (
    opts: { sort?: HashtagSort; audience?: Audience; q?: string; limit?: number } = {}
  ): Promise<HashtagDto[]> => {
    const response = await apiClient.get<HashtagDto[]>('/api/Posts/hashtags', {
      params: {
        sort: opts.sort ?? 0,
        limit: opts.limit ?? 30,
        ...(opts.audience !== undefined ? { audience: opts.audience } : {}),
        ...(opts.q ? { q: opts.q } : {}),
      },
    });
    return Array.isArray(response.data) ? response.data : [];
  },

  /** GET /api/Posts/leaderboard — günün / haftanın / ayın en iyileri (ağırlıklı ortalamaya göre). */
  getLeaderboard: async (period: LeaderboardPeriod, audience?: Audience, limit = 30): Promise<LeaderboardDto> => {
    const response = await apiClient.get<LeaderboardDto>('/api/Posts/leaderboard', {
      params: { period, limit, ...(audience !== undefined ? { audience } : {}) },
    });
    return response.data;
  },

  /** GET /api/Posts/themes/current — bu haftanın teması, katılımcı sıralaması ve geçen haftanın kazananı. */
  getCurrentTheme: async (): Promise<WeeklyThemeDto> => {
    const response = await apiClient.get<WeeklyThemeDto>('/api/Posts/themes/current');
    return response.data;
  },

  /** GET /api/Posts/themes/badges/{userId} — kullanıcının kazandığı haftalık tema rozetleri. */
  getThemeBadges: async (userId: string): Promise<ThemeResultDto[]> => {
    const response = await apiClient.get<ThemeResultDto[]>(`/api/Posts/themes/badges/${userId}`);
    return response.data;
  },

  getPost: async (postId: string): Promise<PostDto> => {
    const response = await apiClient.get<PostDto>(`/api/Posts/${postId}`);
    return response.data;
  },

  /**
   * POST /api/Posts (multipart/form-data)
   * Kullanıcı kimliği GÖNDERİLMEZ: sunucu JWT'den alır.
   * Alanlar: File (resim/video), Poster (isteğe bağlı video kapağı), Description, Tags[], Audience
   */
  createPost: async (
    payload: CreatePostPayload,
    onProgress?: UploadProgressHandler,
    signal?: AbortSignal
  ): Promise<CreatePostResponse> => {
    const formData = new FormData();
    const isVideo = (payload.fileType || '').startsWith('video/');

    formData.append('File', {
      uri: fileUri(payload.fileUri),
      type: payload.fileType || 'image/jpeg',
      name: payload.fileName || `outfit_${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`,
    } as any);

    if (payload.posterUri) {
      formData.append('Poster', {
        uri: fileUri(payload.posterUri),
        type: 'image/jpeg',
        name: `poster_${Date.now()}.jpg`,
      } as any);
    }

    formData.append('Description', payload.description || '');
    formData.append('Audience', String(payload.audience ?? AUDIENCE.unisex));
    (payload.tags || []).forEach((tag) => formData.append('Tags', tag));

    const response = await apiClient.post<CreatePostResponse>('/api/Posts', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      // Videolar büyük olabilir: varsayılan 20 sn zaman aşımı yükleme için yetmez
      timeout: isVideo ? 5 * 60 * 1000 : 60 * 1000,
      signal,
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.min(1, e.loaded / e.total));
      },
    });
    return response.data;
  },

  /** PUT /api/Posts/{postId} — sadece gönderilen alanlar güncellenir. */
  updatePost: async (postId: string, request: UpdatePostRequest): Promise<void> => {
    await apiClient.put(`/api/Posts/${postId}`, request);
  },

  /** DELETE /api/Posts/{postId} — sadece sahibi. */
  deletePost: async (postId: string): Promise<void> => {
    await apiClient.delete(`/api/Posts/${postId}`);
  },

  /** Gönderiyi şikayet eder; tekrar şikayet hata vermez. */
  reportPost: async (postId: string, reason: ReportReason, note?: string): Promise<void> => {
    await apiClient.post(`/api/Posts/${postId}/report`, { reason, note });
  },
};

export const outfitService = postService;
