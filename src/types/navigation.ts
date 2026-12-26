import { NavigatorScreenParams } from '@react-navigation/native';
import { Outfit } from './outfit';

export type AuthStackParamList = {
  Splash: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: { email?: string } | undefined;
};

export type ProfileStackParamList = {
  ProfileMain: { username?: string; userId?: string } | undefined;
  ProfileFeed: { initialPostId?: string } | undefined;
  EditProfile: undefined;
  Settings: undefined;
  SavedOutfits: undefined;
  FollowList: {
    initialTab?: 'followers' | 'following';
    userId?: string;
    username?: string;
  };
};

export type AppTabParamList = {
  Home: undefined;
  Leaderboard: undefined;
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined;
  Discover?: undefined;
  Upload?: undefined;
  Messages?: undefined;
};

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList>;
  App: NavigatorScreenParams<AppTabParamList>;
  Discover: undefined;
  /** initialTag: haftalık temaya katılırken etiket hazır gelir */
  UploadOutfit: { initialTag?: string } | undefined;
  WeeklyTheme: undefined;
  /** Haftalık temanın katılımları akış görünümünde */
  ThemeFeed: { tag: string; since: string; initialPostId?: string };
  OutfitDetail: { outfitId: string; initialOutfit?: Outfit };
  CommentsModal: { outfitId: string };
  UserProfile: { userId: string; username?: string };
};

