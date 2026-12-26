import { Platform } from 'react-native';
import apiClient from './client';
import { UserProfileDto, UpdateProfileCommand } from '@/types/user';

export const userService = {
  getCurrentUser: async (): Promise<UserProfileDto> => {
    const response = await apiClient.get<any>('/api/users/current');
    return response.data?.value || response.data?.data || response.data;
  },

  getUserProfile: async (userId: string): Promise<UserProfileDto> => {
    const response = await apiClient.get<any>(`/api/users/profile/${userId}`);
    return response.data?.value || response.data?.data || response.data;
  },

  updateProfile: async (command: UpdateProfileCommand): Promise<void> => {
    await apiClient.put('/api/users/profile', command);
  },

  /** POST /api/users/profile/picture — sunucu kare kırpar, 512px WebP yapar; yeni adresi döner. */
  uploadProfilePicture: async (uri: string, type?: string): Promise<string> => {
    const form = new FormData();
    form.append('file', {
      uri: Platform.OS === 'ios' ? uri.replace('file://', '') : uri,
      type: type || 'image/jpeg',
      name: 'avatar.jpg',
    } as any);
    const response = await apiClient.post<{ profilePictureUrl: string }>('/api/users/profile/picture', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60 * 1000,
    });
    return response.data.profilePictureUrl;
  },
};
