import { create } from 'zustand';
import { UserProfileDto } from '@/types/user';
import { LoginUserCommand, RegisterUserCommand } from '@/types/auth';
import { authService } from '@/services/api/authService';
import { userService } from '@/services/api/userService';
import { secureStorage } from '@/services/storage/secureStorage';
import { mmkvStorage, MMKVKeys } from '@/services/storage/mmkv';
import { userProfileCache } from '@/services/cache/userProfileCache';
import { useOutfitStore } from './outfitStore';
import { useUserStore } from './userStore';

interface AuthState {
  user: UserProfileDto | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  // Actions
  initializeAuth: () => Promise<void>;
  login: (command: LoginUserCommand) => Promise<void>;
  register: (command: RegisterUserCommand) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (updatedUser: Partial<UserProfileDto>) => void;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: mmkvStorage.getItem<UserProfileDto>(MMKVKeys.USER_DATA),
  isAuthenticated: false,
  isLoading: true,
  error: null,

  initializeAuth: async () => {
    try {
      set({ isLoading: true, error: null });

      // Purge legacy unscoped keys so they cannot pollute between accounts
      mmkvStorage.removeItem('fotpu_saved_post_ids');
      mmkvStorage.removeItem('fotpu_user_ratings');
      mmkvStorage.removeItem('fotpu_comment_likes');

      const tokens = await secureStorage.getTokens();
      const cachedUser = mmkvStorage.getItem<UserProfileDto>(MMKVKeys.USER_DATA);

      if (tokens?.accessToken) {
        if (cachedUser?.id) {
          userProfileCache.set(cachedUser.id, {
            id: cachedUser.id,
            username: cachedUser.username || cachedUser.fullName || '',
            userAvatarUrl: cachedUser.profilePictureUrl,
          });
        }

        // Fetch freshest profile in background
        userService
          .getCurrentUser()
          .then((freshUser) => {
            if (freshUser) {
              mmkvStorage.setItem(MMKVKeys.USER_DATA, freshUser);
              set({ user: freshUser });
              userProfileCache.set(freshUser.id, {
                id: freshUser.id,
                username: freshUser.username || freshUser.fullName || '',
                userAvatarUrl: freshUser.profilePictureUrl,
              });
            }
          })
          .catch((err) => console.log('[AuthStore] Failed to refresh profile on launch:', err.message));

        set({ user: cachedUser, isAuthenticated: true, isLoading: false });
      } else {
        set({ user: null, isAuthenticated: false, isLoading: false });
      }
    } catch (error: any) {
      console.error('[AuthStore] Initialization failed:', error);
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },

  login: async (command: LoginUserCommand) => {
    try {
      set({ isLoading: true, error: null });
      const response = await authService.login(command);

      if (!response.accessToken) {
        throw new Error('Geçersiz kullanıcı adı veya şifre.');
      }

      await secureStorage.saveTokens({
        accessToken: response.accessToken,
        refreshToken: response.refreshToken || '',
        expiresIn: 3600,
      });

      // Purge legacy unscoped keys
      mmkvStorage.removeItem('fotpu_saved_post_ids');
      mmkvStorage.removeItem('fotpu_user_ratings');
      mmkvStorage.removeItem('fotpu_comment_likes');

      // Retrieve Current Profile
      const currentUser = await userService.getCurrentUser();
      mmkvStorage.setItem(MMKVKeys.USER_DATA, currentUser);

      if (currentUser?.id) {
        userProfileCache.set(currentUser.id, {
          id: currentUser.id,
          username: currentUser.username || currentUser.fullName || '',
          userAvatarUrl: currentUser.profilePictureUrl,
        });
      }

      // Reset stores to wipe previous user state and fresh load for this user
      useOutfitStore.getState().reset();
      useUserStore.getState().reset();

      set({ user: currentUser, isAuthenticated: true, isLoading: false });

      // Fresh load feed for this new user
      useOutfitStore.getState().fetchFeed(true);
    } catch (error: any) {
      const message =
        error.response?.data?.detail ||
        error.response?.data?.message ||
        error.message ||
        'Giriş yapılamadı';
      set({ error: message, isLoading: false });
      throw error;
    }
  },

  register: async (command: RegisterUserCommand) => {
    try {
      set({ isLoading: true, error: null });
      await authService.register(command);

      // Auto login after registration
      await get().login({
        emailOrUsername: command.email || command.username,
        password: command.password,
      });
    } catch (error: any) {
      const message =
        error.response?.data?.detail ||
        error.response?.data?.message ||
        error.message ||
        'Kayıt olunamadı';
      set({ error: message, isLoading: false });
      throw error;
    }
  },

  logout: async () => {
    const user = get().user;
    const tokens = await secureStorage.getTokens();

    try {
      if (tokens?.accessToken && user?.id) {
        await authService.logout({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          logoutAllDevices: false,
          userId: user.id,
        }).catch(() => {});
      }
    } finally {
      await secureStorage.clearTokens();
      mmkvStorage.removeItem(MMKVKeys.USER_DATA);

      // Clean up legacy unscoped keys
      mmkvStorage.removeItem('fotpu_saved_post_ids');
      mmkvStorage.removeItem('fotpu_user_ratings');
      mmkvStorage.removeItem('fotpu_comment_likes');

      // Reset stores in memory
      useOutfitStore.getState().reset();
      useUserStore.getState().reset();

      set({ user: null, isAuthenticated: false, error: null });
    }
  },

  updateUser: (updatedUser: Partial<UserProfileDto>) => {
    const current = get().user;
    if (current) {
      const merged = { ...current, ...updatedUser };
      mmkvStorage.setItem(MMKVKeys.USER_DATA, merged);
      userProfileCache.set(merged.id, {
        id: merged.id,
        username: merged.username || merged.fullName || '',
        userAvatarUrl: merged.profilePictureUrl,
      });
      set({ user: merged });
    }
  },

  clearError: () => set({ error: null }),
}));

