import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  TextInput,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '@/types/navigation';
import { launchImageLibrary, launchCamera, Asset } from 'react-native-image-picker';
import Video from 'react-native-video';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { useOutfitStore } from '@/store/outfitStore';
import { useTranslation } from '@/store/languageStore';
import { useAlertStore } from '@/store/alertStore';
import { FotpuImage } from '@/components/common/FotpuImage';
import { PermissionService } from '@/services/permissions/permissionService';
import { getLocalizedAuthError } from '@/utils/authErrorHelper';
import { AppColors } from '@/theme/colors';
import { RULES, AUDIENCE, Audience } from '@/constants/rules';
import { PickedMedia, validatePickedMedia, isVideoMedia, formatDuration, feedAspectRatio } from '@/services/media/mediaRules';
import { prepareMediaForUpload, MediaPrepareError } from '@/services/media/mediaPreparer';
import { parseTags, hashtagsInText, SUGGESTED_TAGS } from '@/utils/tags';
import { CheckIcon } from '@/components/common/Icons';

type Phase = 'idle' | 'preparing' | 'uploading' | 'done' | 'error';
/** İki adımlı akış: önce medya, sonra açıklama/etiket/kitle (Instagram'daki gibi). */
type Step = 'media' | 'details';

const toPicked = (a: Asset): PickedMedia => ({
  uri: a.uri!,
  type: a.type,
  fileName: a.fileName,
  fileSize: a.fileSize,
  width: a.width,
  height: a.height,
  duration: a.duration,
});

export const UploadOutfitScreen: React.FC = () => {
  const navigation = useNavigation();
  const createOutfitPost = useOutfitStore((s) => s.createOutfitPost);
  const { t } = useTranslation();
  const { showError, showSuccess, showWarning } = useAlertStore();

  const [step, setStep] = useState<Step>('media');
  const [media, setMedia] = useState<PickedMedia | null>(null);
  const [description, setDescription] = useState('');
  // Haftalık temaya katılırken temanın etiketi hazır seçili gelir
  const route = useRoute<RouteProp<RootStackParamList, 'UploadOutfit'>>();
  const [tagInput, setTagInput] = useState(route.params?.initialTag ? `#${route.params.initialTag}` : '');
  const [audience, setAudience] = useState<Audience>(AUDIENCE.unisex);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  // Etiket alanı + açıklamadaki #etiketler birlikte sayılır (sunucu da birleştirir).
  const tags = useMemo(
    () => parseTags([tagInput, ...hashtagsInText(description)].join(' ')),
    [tagInput, description]
  );
  const toggleTag = (tag: string) => {
    const own = parseTags(tagInput);
    setTagInput((own.includes(tag) ? own.filter((x) => x !== tag) : [...own, tag]).map((x) => '#' + x).join(' '));
  };
  const isVideo = media ? isVideoMedia(media) : false;
  const busy = phase === 'preparing' || phase === 'uploading';

  const audienceTabs: Array<{ key: Audience; label: string }> = [
    { key: AUDIENCE.unisex, label: t('upload.audienceUnisex') },
    { key: AUDIENCE.women, label: t('upload.audienceWomen') },
    { key: AUDIENCE.men, label: t('upload.audienceMen') },
  ];

  // Android geri tuşu: detaydaysa medya adımına döner, yükleme sırasında ekranı kapatmaz.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy) return true;
      if (step === 'details') {
        setStep('media');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [step, busy]);

  const acceptAsset = (asset?: Asset) => {
    if (!asset?.uri) return;
    const picked = toPicked(asset);
    const err = validatePickedMedia(picked, 'picked');
    if (err) {
      showWarning(t(err));
      return;
    }
    setMedia(picked);
    setPhase('idle');
    setProgress(0);
  };

  const handlePickFromGallery = async () => {
    try {
      const result = await launchImageLibrary({
        mediaType: 'mixed',
        selectionLimit: 1,
        // Seçici, resmi zaten küçültüp sıkıştırarak verir (ikinci adımda tekrar garanti edilir)
        maxWidth: RULES.media.uploadMaxEdge,
        maxHeight: RULES.media.uploadMaxEdge,
        quality: RULES.media.uploadJpegQuality as any,
        videoQuality: 'high',
        formatAsMp4: true,
        assetRepresentationMode: 'compatible', // iOS: HEIC -> JPEG
      });
      if (result.didCancel) return;
      if (result.errorCode) {
        showError(result.errorMessage || t('upload.errorMessage'), t('common.error'));
        return;
      }
      acceptAsset(result.assets?.[0]);
    } catch {
      showError(t('upload.errorMessage'), t('common.error'));
    }
  };

  const handleCamera = async (mediaType: 'photo' | 'video') => {
    try {
      const granted = await PermissionService.requestCameraPermission();
      if (!granted) {
        showWarning(t('upload.cameraPermissionDesc'), t('upload.permissionNeeded'));
        return;
      }
      const result = await launchCamera({
        mediaType,
        maxWidth: RULES.media.uploadMaxEdge,
        maxHeight: RULES.media.uploadMaxEdge,
        quality: RULES.media.uploadJpegQuality as any,
        durationLimit: RULES.media.videoMaxSeconds,
        videoQuality: 'high',
        formatAsMp4: true,
      });
      if (result.didCancel) return;
      acceptAsset(result.assets?.[0]);
    } catch {
      showError(t('upload.errorMessage'), t('common.error'));
    }
  };

  const handlePublish = async () => {
    if (!media) {
      setStep('media');
      return;
    }
    if (description.length > RULES.posts.descriptionMaxLength) {
      showWarning(t('upload.descriptionTooLong', { max: RULES.posts.descriptionMaxLength }));
      return;
    }
    if (tags.length > RULES.posts.maxTags) {
      showWarning(t('upload.tooManyTags', { max: RULES.posts.maxTags }));
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setPhase('preparing');
      setProgress(0);
      const prepared = await prepareMediaForUpload(media, (p) => setProgress(p));
      if (controller.signal.aborted) return;

      setPhase('uploading');
      setProgress(0);
      await createOutfitPost(
        { description: description.trim(), media: prepared, audience, tags },
        (p) => setProgress(p),
        controller.signal
      );

      setPhase('done');
      showSuccess(t('upload.successMessage'), t('common.success'), () => navigation.goBack());
    } catch (err: any) {
      if (controller.signal.aborted || err?.name === 'CanceledError') {
        setPhase('idle');
        return;
      }
      setPhase('error');
      if (err instanceof MediaPrepareError) {
        showError(t(err.key), t('common.error'));
      } else if (!err?.response) {
        showError(t('upload.errors.network'), t('common.error'));
      } else {
        showError(err?.response?.data?.detail || getLocalizedAuthError(err) || t('upload.errorMessage'), t('common.error'));
      }
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancelUpload = () => {
    abortRef.current?.abort();
    setPhase('idle');
    setProgress(0);
  };

  const percent = Math.round(progress * 100);
  const statusText =
    phase === 'preparing' ? t('upload.preparing')
    : phase === 'uploading' ? (percent >= 100 ? t('upload.processing') : t('upload.uploading', { percent }))
    : null;

  const renderPreview = (style: any, paused = false) =>
    media ? (
      isVideo ? (
        <Video source={{ uri: media.uri }} style={style} resizeMode="cover" muted repeat paused={paused} />
      ) : (
        <FotpuImage uri={media.uri} style={style} priority="high" />
      )
    ) : null;

  /* ───────────── 1. adım: medya ───────────── */
  if (step === 'media') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        <StatusBar barStyle="dark-content" backgroundColor={AppColors.background} />
        <View style={styles.header}>
          <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.goBack()} style={styles.headerSide} hitSlop={12}>
            <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <Path d="M6 6l12 12M18 6L6 18" stroke={AppColors.ink} strokeWidth="2.2" strokeLinecap="round" />
            </Svg>
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>{t('upload.newPost')}</Text>
            <StepDots step={1} />
          </View>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setStep('details')}
            disabled={!media}
            style={[styles.headerSide, styles.headerRight]}
            hitSlop={12}
          >
            <Text style={[styles.nextText, !media && styles.disabledText]}>{t('upload.next')}</Text>
          </TouchableOpacity>
        </View>

        {media ? (
          <View style={styles.mediaStage}>
            <View style={styles.previewArea}>
            <View style={[styles.bigPreview, { aspectRatio: feedAspectRatio(media.width, media.height) }]}>
              {renderPreview(StyleSheet.absoluteFill)}
              {isVideo && media.duration ? (
                <View style={styles.durationBadge}>
                  <Text style={styles.durationText}>▶ {formatDuration(media.duration)}</Text>
                </View>
              ) : null}
            </View>
            </View>
            <View style={styles.sourceRow}>
              <SourcePill icon="gallery" label={t('upload.gallery')} onPress={handlePickFromGallery} />
              <SourcePill icon="camera" label={t('upload.takePhoto')} onPress={() => handleCamera('photo')} />
              <SourcePill icon="video" label={t('upload.recordVideo')} onPress={() => handleCamera('video')} />
            </View>
            <TouchableOpacity activeOpacity={0.85} onPress={() => setStep('details')} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>{t('upload.next')}  →</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.pickStage}>
            <Text style={styles.pickTitle}>{t('upload.pickTitle')}</Text>
            <Text style={styles.pickHint}>{t('upload.pickSubtitle')}</Text>

            <TouchableOpacity activeOpacity={0.85} onPress={handlePickFromGallery} style={styles.galleryCard}>
              <View style={styles.galleryIcon}>
                <SourceIcon kind="gallery" color="#FFFFFF" size={30} />
              </View>
              <Text style={styles.galleryTitle}>{t('upload.pickFromGallery')}</Text>
              <Text style={styles.galleryHint}>{t('upload.galleryHint')}</Text>
            </TouchableOpacity>

            <View style={styles.cameraRow}>
              <TouchableOpacity activeOpacity={0.85} onPress={() => handleCamera('photo')} style={styles.cameraCard}>
                <SourceIcon kind="camera" color={AppColors.primary} size={26} />
                <Text style={styles.cameraText}>{t('upload.takePhoto')}</Text>
              </TouchableOpacity>
              <TouchableOpacity activeOpacity={0.85} onPress={() => handleCamera('video')} style={styles.cameraCard}>
                <SourceIcon kind="video" color={AppColors.primary} size={26} />
                <Text style={styles.cameraText}>{t('upload.recordVideo')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </SafeAreaView>
    );
  }

  /* ───────────── 2. adım: detaylar ───────────── */
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={AppColors.background} />
      <View style={styles.header}>
        <TouchableOpacity activeOpacity={0.7} onPress={() => setStep('media')} style={styles.headerSide} disabled={busy} hitSlop={12}>
          <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <Path d="M15 5l-7 7 7 7" stroke={busy ? AppColors.textSubtle : AppColors.ink} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>{t('upload.newPost')}</Text>
          <StepDots step={2} />
        </View>
        <View style={styles.headerSide} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.detailsContent} keyboardShouldPersistTaps="handled">
          {/* Küçük önizleme + açıklama yan yana */}
          <View style={styles.composeRow}>
            <TouchableOpacity activeOpacity={0.85} onPress={() => setStep('media')} disabled={busy} style={styles.thumb}>
              {renderPreview(StyleSheet.absoluteFill, true)}
              {isVideo ? (
                <View style={styles.thumbBadge}>
                  <Text style={styles.thumbBadgeText}>▶ {formatDuration(media?.duration)}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
            <View style={styles.flex}>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder={t('upload.descriptionPlaceholder')}
                placeholderTextColor={AppColors.textSubtle}
                multiline
                maxLength={RULES.posts.descriptionMaxLength}
                editable={!busy}
                style={styles.captionInput}
                textAlignVertical="top"
              />
              <Text style={styles.counter}>
                {t('upload.descriptionCounter', { count: description.length, max: RULES.posts.descriptionMaxLength })}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Etiketler */}
          <Text style={styles.sectionLabel}>{t('upload.tags')}</Text>
          <View style={styles.tagInputBox}>
            <Text style={styles.hash}>#</Text>
            <TextInput
              value={tagInput}
              onChangeText={setTagInput}
              placeholder={t('upload.tagsPlaceholder')}
              placeholderTextColor={AppColors.textSubtle}
              editable={!busy}
              autoCapitalize="none"
              style={styles.tagInput}
            />
          </View>
          {tags.length > RULES.posts.maxTags ? (
            <Text style={styles.errorText}>{t('upload.tooManyTags', { max: RULES.posts.maxTags })}</Text>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow} keyboardShouldPersistTaps="handled">
            {/* Seçilenler önce, sonra öneriler */}
            {[...tags, ...SUGGESTED_TAGS.filter((x) => !tags.includes(x))].map((tag) => {
              const on = tags.includes(tag);
              return (
                <TouchableOpacity
                  key={tag}
                  onPress={() => toggleTag(tag)}
                  disabled={busy}
                  style={[styles.chip, on && styles.chipActive]}
                >
                  {on ? <CheckIcon size={13} color="#FFFFFF" strokeWidth={3} /> : null}
                  <Text style={[styles.chipText, on && styles.chipTextActive]}>#{tag}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.divider} />

          {/* Kimin için: isteğe bağlı, varsayılan Herkes. Keşfet'teki Kadın/Erkek süzgeci bunu kullanır. */}
          <Text style={styles.sectionLabel}>{t('upload.audience')}</Text>
          <View style={styles.segment}>
            {audienceTabs.map((tab) => {
              const selected = audience === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => setAudience(tab.key)}
                  disabled={busy}
                  style={[styles.segmentItem, selected && styles.segmentItemActive]}
                >
                  <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>{tab.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {/* Sabit alt çubuk: paylaş ya da ilerleme */}
        <View style={styles.footer}>
          {busy ? (
            <View style={styles.progressBox}>
              <View style={styles.progressHeader}>
                <ActivityIndicator size="small" color={AppColors.primary} />
                <Text style={styles.progressText}>{statusText}</Text>
                <TouchableOpacity onPress={handleCancelUpload} style={styles.cancelUploadBtn} hitSlop={8}>
                  <Text style={styles.cancelUploadText}>{t('upload.cancel')}</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.max(4, percent)}%` }]} />
              </View>
            </View>
          ) : (
            <TouchableOpacity activeOpacity={0.85} onPress={handlePublish} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>{phase === 'error' ? t('upload.retry') : t('upload.publish')}</Text>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const StepDots: React.FC<{ step: 1 | 2 }> = ({ step }) => (
  <View style={styles.dots}>
    <View style={[styles.dot, step === 1 && styles.dotOn]} />
    <View style={[styles.dot, step === 2 && styles.dotOn]} />
  </View>
);

const SourceIcon: React.FC<{ kind: 'gallery' | 'camera' | 'video'; color: string; size?: number }> = ({ kind, color, size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    {kind === 'gallery' ? (
      <>
        <Rect x="3" y="4" width="18" height="16" rx="3" stroke={color} strokeWidth="2" />
        <Circle cx="9" cy="10" r="1.8" fill={color} />
        <Path d="M4 18l5-5 4 4 3-3 4 4" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      </>
    ) : kind === 'camera' ? (
      <>
        <Path d="M4 8h3l2-3h6l2 3h3v11H4z" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        <Circle cx="12" cy="13" r="3.5" stroke={color} strokeWidth="2" />
      </>
    ) : (
      <>
        <Rect x="3" y="6" width="13" height="12" rx="2.5" stroke={color} strokeWidth="2" />
        <Path d="M16 10l5-3v10l-5-3z" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      </>
    )}
  </Svg>
);

const SourcePill: React.FC<{ icon: 'gallery' | 'camera' | 'video'; label: string; onPress: () => void }> = ({ icon, label, onPress }) => (
  <TouchableOpacity activeOpacity={0.8} onPress={onPress} style={styles.sourcePill}>
    <SourceIcon kind={icon} color={AppColors.ink} size={18} />
    <Text style={styles.sourcePillText}>{label}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: AppColors.background },
  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  headerSide: { width: 64, justifyContent: 'center' },
  headerRight: { alignItems: 'flex-end' },
  headerCenter: { alignItems: 'center', gap: 6 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: AppColors.ink },
  nextText: { fontSize: 16, fontWeight: '800', color: AppColors.primary },
  disabledText: { color: AppColors.textSubtle },
  dots: { flexDirection: 'row', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: AppColors.border },
  dotOn: { width: 18, backgroundColor: AppColors.primary },

  // 1. adım — boş
  pickStage: { flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },
  pickTitle: { fontSize: 26, fontWeight: '800', color: AppColors.ink, letterSpacing: -0.5 },
  pickHint: { fontSize: 14, color: AppColors.textMuted, marginTop: 6, marginBottom: 20 },
  galleryCard: {
    flex: 1,
    borderRadius: 28,
    backgroundColor: AppColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 24,
  },
  galleryIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: AppColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  galleryTitle: { fontSize: 19, fontWeight: '800', color: AppColors.primaryDark },
  galleryHint: { fontSize: 13, color: AppColors.primaryDark, opacity: 0.75, textAlign: 'center' },
  cameraRow: { flexDirection: 'row', gap: 12, marginTop: 12 },
  cameraCard: {
    flex: 1,
    height: 96,
    borderRadius: 22,
    backgroundColor: AppColors.surface,
    borderWidth: 1,
    borderColor: AppColors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cameraText: { fontSize: 14, fontWeight: '700', color: AppColors.ink },

  // 1. adım — seçildi
  mediaStage: { flex: 1, paddingHorizontal: 16, paddingBottom: 12 },
  previewArea: { flex: 1, justifyContent: 'center', paddingBottom: 16 },
  bigPreview: {
    width: '100%',
    maxHeight: '100%',
    alignSelf: 'center',
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: AppColors.surfaceMuted,
  },
  durationBadge: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    backgroundColor: 'rgba(20,22,26,0.75)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  durationText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  sourceRow: { flexDirection: 'row', gap: 8, justifyContent: 'center', marginBottom: 14 },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: AppColors.surface,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  sourcePillText: { fontSize: 13, fontWeight: '700', color: AppColors.ink },
  primaryBtn: {
    height: 54,
    borderRadius: 18,
    backgroundColor: AppColors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },

  // 2. adım
  detailsContent: { padding: 16, paddingBottom: 24 },
  composeRow: { flexDirection: 'row', gap: 14 },
  thumb: {
    width: 88,
    height: 110,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: AppColors.surfaceMuted,
  },
  thumbBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    backgroundColor: 'rgba(20,22,26,0.75)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  thumbBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  captionInput: {
    minHeight: 110,
    fontSize: 16,
    lineHeight: 22,
    color: AppColors.ink,
    padding: 0,
  },
  counter: { alignSelf: 'flex-end', fontSize: 11, color: AppColors.textSubtle, marginTop: 4 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: AppColors.border, marginVertical: 18 },
  sectionLabel: { fontSize: 13, fontWeight: '800', color: AppColors.inkSoft, marginBottom: 10, letterSpacing: 0.3 },
  tagInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    backgroundColor: AppColors.surface,
    borderWidth: 1,
    borderColor: AppColors.border,
    paddingHorizontal: 12,
    height: 46,
  },
  hash: { fontSize: 16, fontWeight: '800', color: AppColors.primary, marginRight: 6 },
  tagInput: { flex: 1, fontSize: 15, color: AppColors.ink, padding: 0 },
  errorText: { fontSize: 12, color: AppColors.danger, marginTop: 6 },
  chipsRow: { gap: 8, paddingTop: 12, paddingRight: 16 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  chipActive: { backgroundColor: AppColors.primary, borderColor: AppColors.primary },
  chipText: { fontSize: 13, fontWeight: '700', color: AppColors.inkSoft },
  chipTextActive: { color: '#FFFFFF' },
  segment: { flexDirection: 'row', backgroundColor: AppColors.surfaceMuted, borderRadius: 14, padding: 4 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segmentItemActive: {
    backgroundColor: AppColors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  segmentText: { fontSize: 14, fontWeight: '700', color: AppColors.textMuted },
  segmentTextActive: { color: AppColors.ink },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AppColors.border,
    backgroundColor: AppColors.background,
  },
  progressBox: { gap: 10, paddingVertical: 6 },
  progressHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressText: { flex: 1, fontSize: 14, fontWeight: '700', color: AppColors.ink },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: AppColors.surfaceMuted, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: AppColors.primary },
  cancelUploadBtn: { paddingVertical: 4 },
  cancelUploadText: { fontSize: 13, fontWeight: '700', color: AppColors.danger },
});
