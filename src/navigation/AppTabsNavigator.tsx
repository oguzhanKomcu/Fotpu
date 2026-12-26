import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform, StyleSheet, View } from 'react-native';
import { AppTabParamList } from '@/types/navigation';
import { HomeScreen } from '@/screens/home/HomeScreen';
import { DiscoverScreen } from '@/screens/discover/DiscoverScreen';
import { useTranslation } from '@/store/languageStore';
import { ProfileStackNavigator } from './ProfileStackNavigator';
import { LeaderboardScreen } from '@/screens/leaderboard/LeaderboardScreen';
import Svg, { Path, Circle } from 'react-native-svg';

const Tab = createBottomTabNavigator<AppTabParamList>();

const ACTIVE_COLOR = '#6C4CF5';
const INACTIVE_COLOR = '#8E8E93';

/** Ortadaki Paylaş sekmesinin kendi ekranı yok: basınca yükleme ekranı modal olarak açılır. */
const EmptyScreen: React.FC = () => null;

export const AppTabsNavigator: React.FC = () => {
  const { t } = useTranslation();
  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: ACTIVE_COLOR,
        tabBarInactiveTintColor: INACTIVE_COLOR,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabBarLabel,
        tabBarItemStyle: styles.tabBarItem,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: t('common.tabHome'),
          tabBarIcon: ({ color, focused }) => (
            <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <Path
                d="M3 9.5L12 3l9 6.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill={focused ? color : 'none'}
                fillOpacity={focused ? 0.18 : 0}
              />
              <Path
                d="M9 21V12h6v9"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          ),
        }}
      />
      <Tab.Screen
        name="Discover"
        component={DiscoverScreen}
        options={{
          tabBarLabel: t('common.tabDiscover'),
          tabBarIcon: ({ color }) => (
            <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <Path
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                stroke={color}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          ),
        }}
      />
      <Tab.Screen
        name="Upload"
        component={EmptyScreen}
        listeners={({ navigation }) => ({
          tabPress: (e) => {
            e.preventDefault();
            navigation.navigate('UploadOutfit');
          },
        })}
        options={{
          tabBarLabel: t('common.tabShare'),
          tabBarIcon: () => (
            <View style={styles.shareIconBg}>
              <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <Path d="M12 5v14M5 12h14" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
              </Svg>
            </View>
          ),
        }}
      />
      <Tab.Screen
        name="Leaderboard"
        component={LeaderboardScreen}
        options={{
          tabBarLabel: t('common.tabRanking'),
          tabBarIcon: ({ color, focused }) => (
            <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <Path
                d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4z"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill={focused ? color : 'none'}
                fillOpacity={focused ? 0.18 : 0}
              />
              <Path d="M7 6H4v1a3 3 0 003 3M17 6h3v1a3 3 0 01-3 3" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileStackNavigator}
        options={{
          tabBarLabel: t('common.tabProfile'),
          tabBarIcon: ({ color }) => (
            <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <Path
                d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Circle
                cx="12"
                cy="7"
                r="4"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          ),
        }}
      />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#FFFFFF',
    borderTopColor: '#F0F0F0',
    borderTopWidth: 1,
    height: Platform.OS === 'ios' ? 88 : 64,
    paddingBottom: Platform.OS === 'ios' ? 28 : 8,
    paddingTop: 8,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  shareIconBg: {
    width: 40,
    height: 28,
    borderRadius: 10,
    backgroundColor: ACTIVE_COLOR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBarItem: {
    paddingVertical: 2,
  },
  tabBarLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
});
