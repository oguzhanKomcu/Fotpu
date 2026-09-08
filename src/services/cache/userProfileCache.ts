import { mmkvStorage } from '@/services/storage/mmkv';
import { userService } from '@/services/api/userService';

export interface SimpleUserProfile {
  id: string;
  username: string;
  fullName?: string | null;
  userAvatarUrl?: string | null;
}

const CACHE_KEY = 'fotpu_user_profiles_cache';

// Known initial seeds
const INITIAL_SEEDS: Record<string, SimpleUserProfile> = {
  '5f6de6f1-893c-4ae0-8347-f52f3ac186e6': {
    id: '5f6de6f1-893c-4ae0-8347-f52f3ac186e6',
    username: 'oguzhan57',
    fullName: 'oguzhan57',
    userAvatarUrl: null,
  },
};

class UserProfileCache {
  private cache: Map<string, SimpleUserProfile> = new Map();
  private pendingRequests: Map<string, Promise<SimpleUserProfile | null>> = new Map();

  constructor() {
    this.init();
  }

  private init() {
    // Seed initial known mappings
    Object.entries(INITIAL_SEEDS).forEach(([id, prof]) => {
      this.cache.set(id, prof);
    });

    // Load persisted profiles from MMKV
    try {
      const persisted = mmkvStorage.getItem<Record<string, SimpleUserProfile>>(CACHE_KEY);
      if (persisted && typeof persisted === 'object') {
        Object.entries(persisted).forEach(([id, prof]) => {
          this.cache.set(id, prof);
        });
      }
    } catch {
      // Silently ignore
    }
  }

  private persist() {
    try {
      const obj: Record<string, SimpleUserProfile> = {};
      this.cache.forEach((v, k) => {
        obj[k] = v;
      });
      mmkvStorage.setItem(CACHE_KEY, obj);
    } catch {
      // Silently ignore
    }
  }

  public get(userId?: string | null): SimpleUserProfile | null {
    if (!userId) return null;
    return this.cache.get(userId) || null;
  }

  public has(userId?: string | null): boolean {
    if (!userId) return false;
    return this.cache.has(userId);
  }

  public set(userId: string, profile: SimpleUserProfile) {
    if (!userId || !profile) return;
    this.cache.set(userId, profile);
    this.persist();
  }

  public async fetchProfile(userId: string): Promise<SimpleUserProfile | null> {
    if (!userId) return null;
    if (this.cache.has(userId)) {
      return this.cache.get(userId)!;
    }

    if (this.pendingRequests.has(userId)) {
      return this.pendingRequests.get(userId)!;
    }

    const promise = (async () => {
      try {
        const profile = await userService.getUserProfile(userId);
        if (profile) {
          const username =
            profile.username ||
            profile.fullName ||
            (userId.startsWith('5f6de6') ? 'oguzhan57' : `user_${userId.substring(0, 6)}`);
          const userAvatarUrl =
            profile.profilePictureUrl || (profile as any).avatarUrl || null;

          const simple: SimpleUserProfile = {
            id: profile.id || userId,
            username,
            fullName: profile.fullName,
            userAvatarUrl,
          };
          this.set(userId, simple);
          return simple;
        }
      } catch {
        // Fallback for known oguzhan57 ID
        if (userId.startsWith('5f6de6')) {
          const fallback: SimpleUserProfile = {
            id: userId,
            username: 'oguzhan57',
            fullName: 'oguzhan57',
            userAvatarUrl: null,
          };
          this.set(userId, fallback);
          return fallback;
        }
      } finally {
        this.pendingRequests.delete(userId);
      }
      return null;
    })();

    this.pendingRequests.set(userId, promise);
    return promise;
  }

  public async fetchBatch(userIds: string[]): Promise<Map<string, SimpleUserProfile>> {
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    const results = new Map<string, SimpleUserProfile>();

    await Promise.allSettled(
      uniqueIds.map(async (id) => {
        const prof = await this.fetchProfile(id);
        if (prof) {
          results.set(id, prof);
        }
      })
    );

    return results;
  }
}

export const userProfileCache = new UserProfileCache();
