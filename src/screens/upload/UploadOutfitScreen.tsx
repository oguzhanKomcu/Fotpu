import React, { useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, StatusBar, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { launchImageLibrary, launchCamera, Asset } from 'react-native-image-picker';
import Video from 'react-native-video';
import Svg, { Path } from 'react-native-svg';
import { useOutfitStore } from '@/store/outfitStore';
import { useTranslation } from '@/store/languageStore';
import { useAlertStore } from '@/store/alertStore';
import { FotpuImage } from '@/components/common/FotpuImage';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { PermissionService } from '@/services/permissions/permissionService';
import { getLocalizedAuthError } from '@/utils/authErrorHelper';
import { AppColors } from '@/theme/colors';
import { RULES, AUDIENCE, Audience } from '@/constants/rules';
import { PickedMedia, validatePickedMedia, isVideoMedia, formatDuration, feedAspectRatio } from '@/services/media/mediaRules';
import { prepareMediaForUpload, MediaPrepareError } from '@/services/media/mediaPreparer';
import { parseTags, hashtagsInText, SUGGESTED_TAGS } from '@/utils/tags';

type Phase = 'idle' | 'preparing' | 'uploading' | 'done' | 'error';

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

  const [media, setMedia] = useState<PickedMedia | null>(null);
  const [description, setDescription] = useState('');
  const [tagInput, setTagInput] = useState('');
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
      showWarning(t('upload.mediaHint'));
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={AppColors.background} />

      <View style={styles.header}>
        <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.goBack()} style={styles.headerSide} disabled={busy}>
          <Text style={[styles.cancelText, busy && styles.disabled]}>{t('upload.cancel')}</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('upload.title')}</Text>
        <View style={styles.headerSide} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Medya önizleme */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={handlePickFromGallery}
          disabled={busy}
          style={[styles.preview, { aspectRatio: media ? feedAspectRatio(media.width, media.height) : 4 / 5 }]}
        >
          {media ? (
            isVideo ? (
              <Video source={{ uri: media.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" muted repeat paused={busy} />
            ) : (
              <FotpuImage uri={media.uri} style={StyleSheet.absoluteFill} priority="high" />
            )
          ) : (
            <View style={styles.emptyPreview}>
              <Svg width="40" height="40" viewBox="0 0 24 24" fill="none">
                <Path d="M12 5v14M5 12h14" stroke={AppColors.primary} strokeWidth="2" strokeLinecap="round" />
              </Svg>
              <Text style={styles.emptyTitle}>{t('upload.pickFromGallery')}</Text>
              <Text style={styles.emptyHint}>{t('upload.mediaHint')}</Text>
            </View>
          )}
          {media && isVideo && media.duration ? (
            <View style={styles.durationBadge}>
              <Text style={styles.durationText}>▶ {formatDuration(media.duration)}</Text>
            </View>
          ) : null}
        </TouchableOpacity>

        <View style={styles.row}>
          <SourceButton label={t('upload.gallery')} onPress={handlePickFromGallery} disabled={busy} />
          <SourceButton label={t('upload.camera')} onPress={() => handleCamera('photo')} disabled={busy} />
          <SourceButton label="Video" onPress={() => handleCamera('video')} disabled={busy} />
        </View>

        {/* Hızlı etiketler: gönderi her konuda olabilir, #kombin sadece biri */}
        <Text style={styles.label}>{t('upload.quickTags')}</Text>
        <View style={styles.chips}>
          {SUGGESTED_TAGS.map((tag) => {
            const on = tags.includes(tag);
            return (
              <TouchableOpacity key={tag} onPress={() => toggleTag(tag)} disabled={busy}
                style={[styles.chip, on && styles.chipActive]}>
                <Text style={[styles.chipText, on && styles.chipTextActive]}>#{tag}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Kimin için: her gönderide isteğe bağlı, küçük bir seçim (varsayılan Herkes). Keşfet'teki Kadın/Erkek süzgeci bunu kullanır. */}
        <View style={styles.audienceRow}>
          <Text style={styles.audienceLabel}>{t('upload.audience')}</Text>
          {audienceTabs.map((tab) => {
            const selected = audience === tab.key;
            return (
              <TouchableOpacity key={tab.key} onPress={() => setAudience(tab.key)} disabled={busy}
                style={[styles.audienceChip, selected && styles.audienceChipOn]}>
                <Text style={[styles.audienceChipText, selected && styles.audienceChipTextOn]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Input
          label={t('upload.description')}
          placeholder={t('upload.descriptionPlaceholder')}
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={RULES.posts.descriptionMaxLength}
          editable={!busy}
        />
        <Text style={styles.counter}>
          {t('upload.descriptionCounter', { count: description.length, max: RULES.posts.descriptionMaxLength })}
        </Text>

        <Input
          label={t('upload.tags')}
          placeholder={t('upload.tagsPlaceholder')}
          value={tagInput}
          onChangeText={setTagInput}
          editable={!busy}
          error={tags.length > RULES.posts.maxTags ? t('upload.tooManyTags', { max: RULES.posts.maxTags }) : undefined}
        />
        {tags.length > 0 ? (
          <View style={styles.chips}>
            {tags.map((tag) => (
              <View key={tag} style={styles.tagChip}>
                <Text style={styles.tagChipText}>#{tag}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* İlerleme */}
        {busy ? (
          <View style={styles.progressBox}>
            <View style={styles.progressHeader}>
              <ActivityIndicator size="small" color={AppColors.primary} />
              <Text style={styles.progressText}>{statusText}</Text>
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${Math.max(4, percent)}%` }]} />
            </View>
            <TouchableOpacity onPress={handleCancelUpload} style={styles.cancelUploadBtn}>
              <Text style={styles.cancelUploadText}>{t('upload.cancelUpload')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <Button
            title={phase === 'error' ? t('upload.retry') : t('upload.publish')}
            onPress={handlePublish}
            disabled={!media}
            style={styles.publishBtn}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const SourceButton: React.FC<{ label: string; onPress: () => void; disabled?: boolean }> = ({ label, onPress, disabled }) => (
  <TouchableOpacity activeOpacity={0.8} onPress={onPress} disabled={disabled} style={[styles.sourceBtn, disabled && styles.disabled]}>
    <Text style={styles.sourceBtnText}>{label}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  audienceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 14 },
  audienceLabel: { fontSize: 12, color: '#6B7280', marginRight: 2 },
  audienceChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  audienceChipOn: { borderColor: '#0F8B7E', backgroundColor: '#E8F5F3' },
  audienceChipText: { fontSize: 12, color: '#6B7280' },
  audienceChipTextOn: { color: '#0F8B7E', fontWeight: '700' },
  safeArea: { flex: 1, backgroundColor: AppColors.background },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppColors.border,
  },
  headerSide: { width: 72 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: AppColors.ink },
  cancelText: { fontSize: 15, fontWeight: '600', color: AppColors.textMuted },
  disabled: { opacity: 0.4 },
  content: { padding: 16, paddingBottom: 48 },
  preview: {
    width: '100%',
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: AppColors.surfaceMuted,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  emptyPreview: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: AppColors.ink },
  emptyHint: { fontSize: 13, color: AppColors.textMuted, textAlign: 'center' },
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
  row: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 8 },
  sourceBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: AppColors.surface,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  sourceBtnText: { fontSize: 14, fontWeight: '700', color: AppColors.ink },
  label: { fontSize: 13, fontWeight: '800', color: AppColors.inkSoft, marginTop: 16, marginBottom: 8, letterSpacing: 0.3 },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  chipActive: { backgroundColor: AppColors.ink, borderColor: AppColors.ink },
  chipText: { fontSize: 13, fontWeight: '700', color: AppColors.inkSoft },
  chipTextActive: { color: '#FFFFFF' },
  tagChip: { backgroundColor: AppColors.primarySoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tagChipText: { color: AppColors.primaryDark, fontSize: 12, fontWeight: '700' },
  counter: { alignSelf: 'flex-end', fontSize: 11, color: AppColors.textSubtle, marginTop: -8, marginBottom: 8 },
  progressBox: {
    marginTop: 20,
    padding: 16,
    borderRadius: 16,
    backgroundColor: AppColors.surface,
    borderWidth: 1,
    borderColor: AppColors.border,
    gap: 12,
  },
  progressHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressText: { fontSize: 14, fontWeight: '700', color: AppColors.ink },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: AppColors.surfaceMuted, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: AppColors.primary },
  cancelUploadBtn: { alignSelf: 'center', paddingVertical: 4 },
  cancelUploadText: { fontSize: 13, fontWeight: '700', color: AppColors.danger },
  publishBtn: { marginTop: 24 },
});
