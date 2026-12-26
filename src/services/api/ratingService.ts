import apiClient from './client';
import { RatePostRequest, RatingResult, RatingSummary } from '@/types/rating';

export const ratingService = {
  /** POST /api/ratings — 1–10 (0.5 adımlı). Cevapta güncel ortalama ve oy sayısı gelir. */
  ratePost: async (request: RatePostRequest): Promise<RatingResult> => {
    const response = await apiClient.post<RatingResult>('/api/ratings', request);
    return response.data;
  },

  /** DELETE /api/ratings/{postId} — puanı geri çeker. */
  removeRating: async (postId: string): Promise<RatingResult> => {
    const response = await apiClient.delete<RatingResult>(`/api/ratings/${postId}`);
    return response.data;
  },

  /** GET /api/ratings/{postId}/summary — ortalama, oy sayısı, 1–10 dağılımı, benim puanım. */
  getSummary: async (postId: string): Promise<RatingSummary> => {
    const response = await apiClient.get<RatingSummary>(`/api/ratings/${postId}/summary`);
    return response.data;
  },

  // Geriye dönük uyumluluk
  rateOutfit: async (payload: { outfitId: string; rating: number }): Promise<RatingResult> =>
    ratingService.ratePost({ postId: payload.outfitId, score: payload.rating }),
};
