import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Modal, Pressable, StyleSheet, StatusBar } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ProfileStackParamList } from '@/types/navigation';
import { useAuthStore } from '@/store/authStore';
import { useTranslation } from '@/store/languageStore';
import { useAlertStore } from '@/store/alertStore';
import { SupportedLanguage } from '@/localization/types';
import { FotpuImage } from '@/components/common/FotpuImage';
import { BackButton, BACK_BUTTON_SIZE } from '@/components/common/BackButton';
import { CheckIcon, ChevronRightIcon, GlobeIcon, InfoIcon, LogOutIcon, UserIcon } from '@/components/common/Icons';
import { AppColors } from '@/theme/colors';
import { version as appVersion } from '../../../package.json';

const AVATAR = 52;

type RowProps = {
  icon: React.ReactNode;
  label: string;
  value?: string;
  onPress?: () => void;
  showChevron?: boolean;
  last?: boolean;
};

/** Gruplu listenin tek satırı: solda ikon, ortada etiket, sağda değer ve/veya ok. */
const SettingsRow: React.FC<RowProps> = ({ icon, label, value, onPress, showChevron = !!onPress, last }) => (
  <TouchableOpacity activeOpacity={onPress ? 0.6 : 1} disabled={!onPress} onPress={onPress} style={styles.row}>
    <View style={styles.rowIcon}>{icon}</View>
    <View style={[styles.rowBody, !last && styles.rowDivider]}>
      <Text style={styles.rowLabel} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text style={styles.rowValue} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {showChevron ? <ChevronRightIcon size={18} color={AppColors.textSubtle} /> : null}
    </View>
  </TouchableOpacity>
);

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const { t, currentLanguage, setLanguage, supportedLanguages } = useTranslation();
  const { showAlert } = useAlertStore();
  const [languageOpen, setLanguageOpen] = useState(false);

  const activeLanguage = supportedLanguages.find((l) => l.code === currentLanguage);
  const displayName = user?.fullName?.trim() || user?.username || '';

  const handleLogout = () => {
    showAlert({
      type: 'warning',
      title: t('settings.logoutConfirmTitle'),
      message: t('settings.logoutConfirmMessage'),
      confirmText: t('settings.logout'),
      cancelText: t('common.cancel'),
      onConfirm: () => logout(),
    });
  };

  const handleSelectLanguage = (code: SupportedLanguage) => {
    setLanguage(code);
    setLanguageOpen(false);
  };

  const iconColor = AppColors.inkSoft;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={AppColors.background} />
      <View style={styles.header}>
        <BackButton />
        <Text style={styles.headerTitle}>{t('settings.title')}</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Hesap kartı */}
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => navigation.navigate('EditProfile')}
          accessibilityRole="button"
          accessibilityLabel={t('settings.editProfile')}
          style={styles.accountCard}
        >
          <View style={styles.avatar}>
            {user?.profilePictureUrl ? (
              <FotpuImage uri={user.profilePictureUrl} style={styles.avatarImage} />
            ) : (
              <UserIcon size={24} color={AppColors.textSubtle} />
            )}
          </View>
          <View style={styles.accountText}>
            <Text style={styles.accountName} numberOfLines={1}>
              {displayName}
            </Text>
            {user?.username ? (
              <Text style={styles.accountHandle} numberOfLines={1}>
                @{user.username}
              </Text>
            ) : null}
          </View>
          <ChevronRightIcon size={18} color={AppColors.textSubtle} />
        </TouchableOpacity>

        <Text style={styles.sectionTitle}>{t('settings.preferences')}</Text>
        <View style={styles.group}>
          <SettingsRow
            icon={<GlobeIcon size={20} color={iconColor} />}
            label={t('settings.language')}
            value={activeLanguage?.nativeName}
            onPress={() => setLanguageOpen(true)}
            last
          />
        </View>

        <Text style={styles.sectionTitle}>{t('settings.about')}</Text>
        <View style={styles.group}>
          <SettingsRow icon={<InfoIcon size={20} color={iconColor} />} label={t('settings.version')} value={appVersion} last />
        </View>

        <View style={[styles.group, styles.logoutGroup]}>
          <SettingsRow
            icon={<LogOutIcon size={20} color={AppColors.danger} />}
            label={t('settings.logout')}
            onPress={handleLogout}
            showChevron={false}
            last
          />
        </View>
      </ScrollView>

      {/* Dil seçimi: alttan açılan sayfa */}
      <Modal visible={languageOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setLanguageOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setLanguageOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>{t('settings.language')}</Text>
          <View style={styles.sheetList}>
            {supportedLanguages.map((lang, i) => {
              const selected = lang.code === currentLanguage;
              return (
                <TouchableOpacity
                  key={lang.code}
                  activeOpacity={0.6}
                  onPress={() => handleSelectLanguage(lang.code)}
                  style={[styles.langRow, i < supportedLanguages.length - 1 && styles.rowDivider]}
                >
                  <View style={styles.langText}>
                    <Text style={[styles.langName, selected && styles.langNameSelected]}>{lang.nativeName}</Text>
                  </View>
                  {selected ? <CheckIcon size={20} color={AppColors.primary} strokeWidth={2.6} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: AppColors.background },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: AppColors.ink },
  headerSpacer: { width: BACK_BUTTON_SIZE },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },

  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: AppColors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    backgroundColor: AppColors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: AVATAR, height: AVATAR },
  accountText: { flex: 1 },
  accountName: { fontSize: 16, fontWeight: '700', color: AppColors.ink },
  accountHandle: { fontSize: 13, color: AppColors.textMuted, marginTop: 2 },

  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: AppColors.textMuted,
    marginTop: 22,
    marginBottom: 8,
    marginLeft: 4,
  },
  group: { backgroundColor: AppColors.surface, borderRadius: 16, overflow: 'hidden' },
  logoutGroup: { marginTop: 28 },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, minHeight: 54 },
  rowIcon: { width: 24, alignItems: 'center', marginRight: 14 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', paddingRight: 14, gap: 8 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: AppColors.border },
  rowLabel: { flex: 1, fontSize: 15.5, fontWeight: '500', color: AppColors.ink },
  rowValue: { fontSize: 15, color: AppColors.textMuted, maxWidth: '50%' },

  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(20,22,26,0.4)' },
  sheet: {
    backgroundColor: AppColors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sheetHandle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: AppColors.border, marginBottom: 14 },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: AppColors.ink, marginBottom: 6 },
  sheetList: { marginBottom: 8 },
  langRow: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingVertical: 10 },
  langText: { flex: 1 },
  langName: { fontSize: 16, fontWeight: '500', color: AppColors.ink },
  langNameSelected: { fontWeight: '700' },
});
