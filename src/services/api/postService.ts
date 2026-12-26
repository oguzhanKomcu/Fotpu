import { Platform } from 'react-native';
import apiClient from './client';
import {
  PostDto,
  PostDtoPagedListResult,
  CreatePostPayload,
  CreatePostResponse,
  UpdatePostRequest,
  FeedFilters,
} from '@/types/post';
import { AUDIENCE } from '@/constants/rules';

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
      },
    });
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
};

export const outfitService = postService;
