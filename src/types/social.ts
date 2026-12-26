export interface FollowUserCommand {
  /** Yok sayılır: sunucu JWT'den alır */
  followerId?: string;
  followingId: string;
}

export interface UnfollowUserCommand {
  /** Yok sayılır: sunucu JWT'den alır */
  followerId?: string;
  followingId: string;
}

export interface UserFollowDto {
  userId: string;
  username: string;
  fullName?: string | null;
  profilePictureUrl?: string | null;
  isFollowing?: boolean;
}
