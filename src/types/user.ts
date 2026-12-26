export interface UserProfileDto {
  id: string;
  email?: string | null;
  username?: string | null;
  fullName?: string | null;
  bio?: string | null;
  profilePictureUrl?: string | null;
  createdAt: string;
  isActive: boolean;
  followersCount: number;
  followingCount: number;
  userScore: number;
  /** Gönderilerine puan vermiş farklı kişi sayısı */
  ratersCount?: number;
}

/** PUT /api/users/profile — gönderilmeyen (undefined) alanlar değişmez, boş metin alanı temizler. */
export interface UpdateProfileCommand {
  fullName?: string | null;
  bio?: string | null;
  username?: string | null;
  profilePictureUrl?: string | null;
}
