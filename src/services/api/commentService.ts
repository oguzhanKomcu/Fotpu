import apiClient from './client';
import {
  CommentDtoListResult,
  CreateCommentRequest,
  UpdateCommentRequest,
  CommentCreatedResponse,
  CommentLikeResponse,
} from '@/types/comment';

/**
 * Yorum servisi. Kullanıcı kimliği hiçbir istekte gönderilmez; sunucu JWT'den alır
 * (eski imzalardaki userId parametreleri geriye dönük uyumluluk için duruyor, kullanılmıyor).
 */
export const commentService = {
  getComments: async (postId: string, pageNumber = 1, pageSize = 20): Promise<CommentDtoListResult> => {
    const response = await apiClient.get<CommentDtoListResult>(`/api/posts/${postId}/comments`, {
      params: { pageNumber, pageSize },
    });
    return response.data;
  },

  createComment: async (postId: string, request: CreateCommentRequest): Promise<CommentCreatedResponse> => {
    const response = await apiClient.post<CommentCreatedResponse>(`/api/posts/${postId}/comments`, {
      content: request.content,
      parentCommentId: request.parentCommentId ?? null,
    });
    return response.data;
  },

  updateComment: async (postId: string, commentId: string, request: UpdateCommentRequest): Promise<void> => {
    await apiClient.put(`/api/posts/${postId}/comments/${commentId}`, { newContent: request.newContent });
  },

  deleteComment: async (postId: string, commentId: string, _userId?: string): Promise<void> => {
    await apiClient.delete(`/api/posts/${postId}/comments/${commentId}`);
  },

  likeComment: async (postId: string, commentId: string, _userId?: string): Promise<CommentLikeResponse> => {
    const response = await apiClient.post<CommentLikeResponse>(`/api/posts/${postId}/comments/${commentId}/likes`);
    return response.data;
  },

  unlikeComment: async (postId: string, commentId: string, _userId?: string): Promise<CommentLikeResponse> => {
    const response = await apiClient.delete<CommentLikeResponse>(`/api/posts/${postId}/comments/${commentId}/likes`);
    return response.data;
  },

  getReplies: async (postId: string, commentId: string, pageNumber = 1, pageSize = 20): Promise<CommentDtoListResult> => {
    const response = await apiClient.get<CommentDtoListResult>(
      `/api/posts/${postId}/comments/${commentId}/replies`,
      { params: { pageNumber, pageSize } }
    );
    return response.data;
  },
};
