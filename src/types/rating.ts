export interface RatePostRequest {
  postId: string;
  /** 1.0 – 10.0, 0.5 adımlı */
  score: number;
}

export type RateOutfitPayload = RatePostRequest;

export interface RatingResult {
  message: string;
  success: boolean;
  averageRating: number;
  totalVotes: number;
  myScore?: number | null;
}

export interface RatingSummary {
  postId: string;
  averageRating: number;
  totalVotes: number;
  /** 10 kova: [0] = 1–1.5 puan … [9] = 10 puan */
  distribution: number[];
  myScore?: number | null;
}
