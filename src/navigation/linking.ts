import { LinkingOptions } from '@react-navigation/native';
import { RootStackParamList } from '@/types/navigation';

export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [
    'fotpu://',
    'https://fotpu.app',
    'https://dev.fotpu.app',
  ],
  config: {
    screens: {
      Auth: {
        screens: {
          Splash: 'splash',
          Login: 'login',
          Register: 'register',
          ForgotPassword: 'forgot-password',
        },
      },
      App: {
        screens: {
          Home: 'home',
          Discover: 'discover',
          Leaderboard: 'leaderboard',
          Upload: 'upload',
          Messages: 'messages',
          Profile: {
            screens: {
              ProfileMain: 'profile/:username?',
              Settings: 'settings',
              EditProfile: 'edit-profile',
            },
          },
        },
      },
      UploadOutfit: 'upload-outfit',
      WeeklyTheme: 'theme',
      OutfitDetail: 'outfit/:outfitId',
      CommentsModal: 'outfit/:outfitId/comments',
    },
  },
};
