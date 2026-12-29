import { HttpStatusCode } from './api';
import { Audience } from '@/constants/rules';

export interface PostDto {
  id: string;
  userId: string;
  description?: string | null;
  mediaUrl?: string | null;
  thumbnailUrl?: string | null;
  isVideo: boolean;
  tags?: string[] | null;
  averageRating: number;
  totalVotes: number;
  createdAt: string;

  // Sunucunun tek cevapta verdiği zengin alanlar (ek istek gerekmez)
  width?: number;
  height?: number;
  placeholderColor?: string | null;
  durationSeconds?: number | null;
  audience?: Audience;
  fullName?: string | null;
  commentsCount?: number;
  /** Giriş yapan kullanıcının puanı */
  myRating?: number | null;
  isOwner?: boolean;

  // Local/Optimistic UI Enhancements
  title?: string | null;
  category?: string | null;
  season?: string | null;
  username?: string;
  userAvatarUrl?: string | null;
  isSaved?: boolean;
  savesCount?: number;
  isLiked?: boolean;
  userRating?: number;
}

export interface PostDtoPagedList {
  items: PostDto[] | null;
  page: number;
  pageSize: number;
  totalCount: number;
  hasNextPage: boolean;
}

export interface PostDtoPagedListResult {
  isSuccess: boolean;
  isFailure: boolean;
  error?: string | null;
  statusCode?: HttpStatusCode;
  value?: PostDtoPagedList | null;
}

/** Şikayet sebebi; sayılar backend'deki ReportReason ile aynı. */
export const REPORT_REASONS = {
  spam: 0,
  nudity: 1,
  violence: 2,
  harassment: 3,
  hateSpeech: 4,
  other: 5,
} as const;
export type ReportReason = (typeof REPORT_REASONS)[keyof typeof REPORT_REASONS];

export interface UpdatePostRequest {
  description?: string | null;
  tags?: string[] | null;
  audience?: Audience | null;
}

export interface CreatePostPayload {
  description: string;
  fileUri: string;
  fileType?: string;
  fileName?: string;
  /** İsteğe bağlı video kapak görseli */
  posterUri?: string;
  tags?: string[];
  audience?: Audience;
}

export interface CreatePostResponse {
  postId: string;
  mediaUrl: string;
  thumbnailUrl?: string | null;
  isVideo: boolean;
  width: number;
  height: number;
  placeholderColor?: string | null;
  durationSeconds?: number | null;
}

export interface FeedFilters {
  audience?: Audience;
  userId?: string;
  /** Hashtag akışı ("kombin"; # olmadan) */
  tag?: string;
  /** Sadece bu andan (ISO) sonra paylaşılanlar */
  since?: string;
}

/** GET /api/Posts/hashtags satırı */
export interface HashtagDto {
  tag: string;
  postCount: number;
  lastDayCount: number;
  lastWeekCount: number;
}

/** 0 = gündem (son 24 saat + 7 gün ağırlıklı), 1 = en çok kullanılan */
export type HashtagSort = 0 | 1;

export type Outfit = PostDto;
export type FeedQueryParams = {
  page?: number;
  pageSize?: number;
};

/** 0 = bugün, 1 = bu hafta, 2 = bu ay (Türkiye saatiyle takvim dönemi) */
export type LeaderboardPeriod = 0 | 1 | 2;

export interface LeaderboardEntryDto {
  rank: number;
  /** Sıralamada kullanılan ağırlıklı puan (ekranda gösterilmez; gösterilen ortalama post.averageRating). */
  score: number;
  post: PostDto;
}

export interface LeaderboardDto {
  period: LeaderboardPeriod;
  periodStart: string;
  /** Sıralamanın sıfırlanacağı an (UTC) — geri sayım için */
  resetsAt: string;
  minVotes: number;
  entries: LeaderboardEntryDto[];
}

/** Biten bir haftalık temanın sonucu. Kazanan yoksa winner* alanları boştur. */
export interface ThemeResultDto {
  /** Çeviri anahtarı: themes.items.{key} */
  key: string;
  tag: string;
  weekStart: string;
  entryCount: number;
  winnerPostId?: string | null;
  winnerUserId?: string | null;
  winnerUsername?: string | null;
  winnerProfilePictureUrl?: string | null;
  winnerThumbnailUrl?: string | null;
  winnerAverage: number;
  winnerVotes: number;
}

/** Bu haftanın teması: katılım = hafta içinde gönderiye temanın etiketini eklemek. */
export interface WeeklyThemeDto {
  key: string;
  tag: string;
  weekStart: string;
  /** Haftanın bitip kazananın seçileceği an (UTC) */
  endsAt: string;
  minVotes: number;
  entryCount: number;
  /** İzleyicinin bu haftaki katılım sayısı */
  myEntryCount: number;
  entries: LeaderboardEntryDto[];
  lastWeek?: ThemeResultDto | null;
}
