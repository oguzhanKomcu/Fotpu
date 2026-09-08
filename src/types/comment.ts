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

export interface CreateCommentRequest {
  userId: string;
  content?: string | null;
  parentCommentId?: string | null;
}

export interface LikeCommentRequest {
  userId: string;
}

export interface UpdateCommentRequest {
  userId: string;
  newContent?: string | null;
}
