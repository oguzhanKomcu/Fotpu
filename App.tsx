import React, { useEffect } from 'react';
import { StatusBar, useColorScheme, LogBox } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from '@/navigation/RootNavigator';
import { NotificationService } from '@/services/notifications/notificationService';
import { CustomAlertModal } from '@/components/common/CustomAlertModal';
import { offlineSyncManager } from '@/services/sync/offlineSyncManager';
import '@/theme/global.css';

LogBox.ignoreLogs([
  '[OutfitStore]',
  '[OfflineSyncManager]',
  'AxiosError: Network Error',
  'Encountered two children with the same key',
]);

export const App = () => {
  const isDarkMode = useColorScheme() === 'dark';

  useEffect(() => {
    // Purge any stale failed offline sync tasks from storage
    offlineSyncManager.clearQueue();

    // Safe Initialize Push Notifications (FCM)
    try {
      NotificationService.requestUserPermission();
      NotificationService.getFCMToken();
      const unsubscribeNotifications = NotificationService.registerListeners();

      return () => {
        if (unsubscribeNotifications) {
          try {
            unsubscribeNotifications();
          } catch (e) {
            // ignore cleanup error
          }
        }
      };
    } catch (err) {
      console.log('[App] Notification initialization skipped:', err);
    }
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent
      />
      <RootNavigator />
      <CustomAlertModal />
    </SafeAreaProvider>
  );
};

export default App;
