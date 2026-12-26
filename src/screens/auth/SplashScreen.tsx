import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '@/types/navigation';
import { useAuthStore } from '@/store/authStore';
import { useTranslation } from '@/store/languageStore';
import { FotpuMark } from '@/components/common/FotpuLogo';
import { AppColors } from '@/theme/colors';

type Props = NativeStackScreenProps<AuthStackParamList, 'Splash'>;

export const SplashScreen: React.FC<Props> = ({ navigation }) => {
  const { initializeAuth, isAuthenticated } = useAuthStore();
  const { t } = useTranslation();
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(appear, {
      toValue: 1,
      duration: 600,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [appear]);

  useEffect(() => {
    const init = async () => {
      await initializeAuth();
      setTimeout(() => {
        if (!isAuthenticated) {
          navigation.replace('Login');
        }
      }, 2000);
    };

    init();
  }, [initializeAuth, isAuthenticated, navigation]);

  const scale = appear.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.center, { opacity: appear, transform: [{ scale }] }]}>
        <FotpuMark size={96} />
        <Text style={styles.word}>fotpu</Text>
        <Text style={styles.tagline}>{t('auth.appTagline')}</Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.background,
  },
  center: { alignItems: 'center' },
  word: {
    marginTop: 20,
    fontSize: 38,
    fontWeight: '700',
    letterSpacing: -1,
    color: AppColors.ink,
  },
  tagline: {
    marginTop: 6,
    fontSize: 15,
    fontWeight: '500',
    color: AppColors.textMuted,
  },
});
