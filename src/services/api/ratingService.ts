import apiClient from './client';
import { RatePostRequest } from '@/types/rating';

export const ratingService = {
  ratePost: async (request: RatePostRequest): Promise<void> => {
    await apiClient.post('/api/ratings', request);
  },

  // Alias for compatibility
  rateOutfit: async (payload: { outfitId: string; rating: number }): Promise<void> => {
    await apiClient.post('/api/ratings', {
      postId: payload.outfitId,
      score: payload.rating,
    });
  },
};
