import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { launchImageLibrary } from 'react-native-image-picker';
import { ProfileStackParamList } from '@/types/navigation';
import { useAuthStore } from '@/store/authStore';
import { useUserStore } from '@/store/userStore';
import { useTranslation } from '@/store/languageStore';
import { alertService } from '@/store/alertStore';
import { moderationMessage } from '@/utils/authErrorHelper';
import { userService } from '@/services/api/userService';
import { FotpuImage } from '@/components/common/FotpuImage';
import { CameraIcon, ChevronLeftIcon } from '@/components/common/Icons';
import { AppColors } from '@/theme/colors';
import { UpdateProfileCommand } from '@/types/user';

const NAME_MAX = 100;
const USERNAME_MIN = 3;
const USERNAME_MAX = 30;
const BIO_MAX = 500;

type PickedPhoto = { uri: string; type?: string };

/** Kullanıcı adı yazılırken boşluk ve izin verilmeyen karakterler atılır, küçük harfe çevrilir. */
const sanitizeUsername = (value: string) => value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, USERNAME_MAX);

export const EditProfileScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);

  const initial = useMemo(
    () => ({
      fullName: user?.fullName || '',
      username: user?.username || '',
      bio: user?.bio || '',
    }),
    // Sadece ekran açılırken alınır
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [fullName, setFullName] = useState(initial.fullName);
  const [username, setUsername] = useState(initial.username);
  const [bio, setBio] = useState(initial.bio);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [saving, setSaving] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const leavingRef = useRef(false);

  const dirty =
    photo !== null ||
    fullName.trim() !== initial.fullName ||
    username !== initial.username ||
    bio.trim() !== initial.bio;
  const usernameTooShort = username.length < USERNAME_MIN;
  const canSave = dirty && !usernameTooShort && !saving;

  // Kaydedilmemiş değişiklikle geri çıkılırsa sor
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (!dirty || leavingRef.current) return;
      e.preventDefault();
      alertService.confirm({
        title: t('editProfile.discardTitle'),
        message: t('editProfile.discardMessage'),
        confirmText: t('editProfile.discardConfirm'),
        cancelText: t('editProfile.keepEditing'),
        type: 'warning',
        onConfirm: () => {
          leavingRef.current = true;
          navigation.dispatch(e.data.action);
        },
      });
    });
    return unsubscribe;
  }, [navigation, dirty, t]);

  const pickPhoto = async () => {
    try {
      const result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        maxWidth: 1080,
        maxHeight: 1080,
        quality: 0.8,
        assetRepresentationMode: 'compatible',
      });
      const asset = result.assets?.[0];
      if (result.didCancel || !asset?.uri) return;
      setPhoto({ uri: asset.uri, type: asset.type });
    } catch {
      alertService.error(t('editProfile.photoError'));
    }
  };

  const handleSave = async () => {
    if (!canSave || !user) return;
    setSaving(true);
    setUsernameError(null);

    let pictureUrl: string | undefined;
    if (photo) {
      try {
        pictureUrl = await userService.uploadProfilePicture(photo.uri, photo.type);
      } catch {
        setSaving(false);
        alertService.error(t('editProfile.photoError'));
        return;
      }
    }

    const command: UpdateProfileCommand = {};
    if (fullName.trim() !== initial.fullName) command.fullName = fullName.trim();
    if (bio.trim() !== initial.bio) command.bio = bio.trim();
    if (username !== initial.username) command.username = username;

    try {
      if (Object.keys(command).length > 0) {
        await userService.updateProfile(command);
      }
    } catch (error: any) {
      setSaving(false);
      if (pictureUrl) applyLocally({ profilePictureUrl: pictureUrl });
      setPhoto(null);
      if (error?.response?.status === 409) {
        setUsernameError(t('editProfile.usernameTaken'));
      } else {
        alertService.error(moderationMessage(error) ?? t('editProfile.saveError'));
      }
      return;
    }

    applyLocally({
      ...(command.fullName !== undefined ? { fullName: command.fullName || null } : {}),
      ...(command.bio !== undefined ? { bio: command.bio || null } : {}),
      ...(command.username ? { username: command.username } : {}),
      ...(pictureUrl ? { profilePictureUrl: pictureUrl } : {}),
    });

    leavingRef.current = true;
    setSaving(false);
    alertService.success(t('editProfile.saved'));
    navigation.goBack();
  };

  /** Oturumdaki kullanıcıyı, profil ekranını ve profildeki gönderilerin yazar bilgisini hemen günceller. */
  const applyLocally = (changes: { fullName?: string | null; bio?: string | null; username?: string; profilePictureUrl?: string }) => {
    updateUser(changes);
    useUserStore.setState((state) => ({
      profile: state.profile ? { ...state.profile, ...changes } : state.profile,
      userPosts: state.userPosts.map((p: any) => ({
        ...p,
        ...(changes.username ? { username: changes.username } : {}),
        ...(changes.profilePictureUrl ? { userAvatarUrl: changes.profilePictureUrl } : {}),
      })),
    }));
  };

  const avatarUri = photo?.uri || user?.profilePictureUrl;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn} hitSlop={8} activeOpacity={0.7}>
          <ChevronLeftIcon size={26} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('editProfile.title')}</Text>
        <TouchableOpacity
          onPress={handleSave}
          disabled={!canSave}
          style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
          activeOpacity={0.8}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveText}>{t('editProfile.save')}</Text>
          )}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.avatarBlock}>
            <TouchableOpacity onPress={pickPhoto} activeOpacity={0.85} style={styles.avatarRing}>
              <View style={styles.avatarInner}>
                <FotpuImage uri={avatarUri} style={styles.avatarImage} />
              </View>
              <View style={styles.cameraBadge}>
                <CameraIcon size={16} color="#FFFFFF" strokeWidth={2.2} />
              </View>
            </TouchableOpacity>
            <TouchableOpacity onPress={pickPhoto} hitSlop={8} activeOpacity={0.7}>
              <Text style={styles.changePhoto}>{t('editProfile.changePhoto')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{t('editProfile.nameLabel')}</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              placeholder={t('editProfile.namePlaceholder')}
              placeholderTextColor="#A0A4AB"
              maxLength={NAME_MAX}
              style={styles.input}
              returnKeyType="next"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{t('editProfile.usernameLabel')}</Text>
            <View style={[styles.inputRow, (!!usernameError || (dirty && usernameTooShort)) && styles.inputError]}>
              <Text style={styles.at}>@</Text>
              <TextInput
                value={username}
                onChangeText={(v) => {
                  setUsername(sanitizeUsername(v));
                  setUsernameError(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={USERNAME_MAX}
                style={styles.inputFlex}
              />
            </View>
            <Text style={[styles.hint, (!!usernameError || usernameTooShort) && styles.hintError]}>
              {usernameError || (usernameTooShort ? t('editProfile.usernameTooShort') : t('editProfile.usernameHint'))}
            </Text>
          </View>

          <View style={styles.field}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>{t('editProfile.bioLabel')}</Text>
              <Text style={styles.counter}>{bio.length}/{BIO_MAX}</Text>
            </View>
            <TextInput
              value={bio}
              onChangeText={setBio}
              placeholder={t('editProfile.bioPlaceholder')}
              placeholderTextColor="#A0A4AB"
              maxLength={BIO_MAX}
              multiline
              textAlignVertical="top"
              style={[styles.input, styles.bioInput]}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  flex: { flex: 1 },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  headerBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: AppColors.ink },
  saveBtn: {
    minWidth: 76,
    height: 34,
    paddingHorizontal: 16,
    borderRadius: 17,
    backgroundColor: AppColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: { backgroundColor: '#C9BFFB' },
  saveText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  avatarBlock: { alignItems: 'center', marginTop: 16, marginBottom: 28 },
  avatarRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    padding: 3,
    borderWidth: 2.5,
    borderColor: AppColors.primary,
  },
  avatarInner: { flex: 1, borderRadius: 56, overflow: 'hidden', backgroundColor: AppColors.border },
  avatarImage: { width: 101, height: 101, borderRadius: 50.5 },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: AppColors.primary,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePhoto: { marginTop: 12, fontSize: 14, fontWeight: '700', color: AppColors.primary },
  field: { marginBottom: 20 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  label: { fontSize: 13, fontWeight: '600', color: AppColors.textMuted, marginBottom: 8 },
  counter: { fontSize: 12, color: '#A0A4AB' },
  input: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#F5F4F9',
    paddingHorizontal: 14,
    fontSize: 16,
    color: AppColors.ink,
  },
  inputRow: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#F5F4F9',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  inputError: { borderColor: '#E5484D' },
  at: { fontSize: 16, color: AppColors.textMuted, marginRight: 2 },
  inputFlex: { flex: 1, fontSize: 16, color: AppColors.ink, paddingVertical: 12 },
  hint: { marginTop: 6, fontSize: 12, color: '#A0A4AB' },
  hintError: { color: '#E5484D' },
  bioInput: { minHeight: 110, paddingTop: 12, paddingBottom: 12 },
});
