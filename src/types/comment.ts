import { HttpStatusCode } from './api';

export interface CommentDto {
  commentId: string;
  userId: string;
  content?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  likeCount?: number;
  replyCount?: number;
  parentCommentId?: string | null;

  // Sunucudan gelen zengin alanlar
  fullName?: string | null;
  profilePictureUrl?: string | null;
  isLikedByMe?: boolean;
  isEdited?: boolean;
  isMine?: boolean;

  // UI helpers
  username?: string;
  userAvatarUrl?: string | null;
  isLiked?: boolean;
  replies?: CommentDto[];
}

export interface CommentDtoListResult {
  isSuccess: boolean;
  isFailure: boolean;
  error?: string | null;
  statusCode?: HttpStatusCode;
  value?: CommentDto[] | null;
}

/** Kullanıcı kimliği gönderilmez: sunucu JWT'den alır. */
export interface CreateCommentRequest {
  content: string;
  parentCommentId?: string | null;
}

export interface UpdateCommentRequest {
  newContent: string;
}

export interface CommentCreatedResponse {
  commentId: string;
  message: string;
  success: boolean;
  parentCommentId?: string | null;
  content: string;
  createdAt: string;
}

export interface CommentLikeResponse {
  message: string;
  success: boolean;
  isLiked: boolean;
  likeCount: number;
}
