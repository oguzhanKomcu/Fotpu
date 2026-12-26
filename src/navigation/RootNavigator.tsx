import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/types/navigation';
import { AuthNavigator } from './AuthNavigator';
import { AppTabsNavigator } from './AppTabsNavigator';
import { UploadOutfitScreen } from '@/screens/upload/UploadOutfitScreen';
import { DiscoverScreen } from '@/screens/discover/DiscoverScreen';
import { ProfileScreen } from '@/screens/profile/ProfileScreen';
import { WeeklyThemeScreen } from '@/screens/leaderboard/WeeklyThemeScreen';
import { ThemeFeedScreen } from '@/screens/leaderboard/ThemeFeedScreen';
import { OutfitDetailScreen } from '@/screens/post/OutfitDetailScreen';
import { useAuthStore } from '@/store/authStore';
import { linking } from './linking';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const RootNavigator: React.FC = () => {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  return (
    <NavigationContainer linking={linking}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!isAuthenticated ? (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        ) : (
          <>
            <Stack.Screen name="App" component={AppTabsNavigator} />
            <Stack.Screen
              name="Discover"
              component={DiscoverScreen}
              options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="UploadOutfit"
              component={UploadOutfitScreen}
              options={{ animation: 'slide_from_bottom', presentation: 'card' }}
            />
            <Stack.Screen
              name="OutfitDetail"
              component={OutfitDetailScreen}
              options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="WeeklyTheme"
              component={WeeklyThemeScreen}
              options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="ThemeFeed"
              component={ThemeFeedScreen}
              options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="UserProfile"
              component={ProfileScreen}
              options={{ animation: 'slide_from_right' }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

