import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTranslation } from '@/store/languageStore';
import { AppColors } from '@/theme/colors';
import { RULES } from '@/constants/rules';
import { ChevronRightIcon, FlagIcon, LinkIcon, PencilIcon, SendIcon, TrashIcon } from '@/components/common/Icons';
import { REPORT_REASONS, ReportReason } from '@/types/post';
import { moderationMessage } from '@/utils/authErrorHelper';
import { TranslationKey } from '@/localization/types';

export type PostOption = 'edit' | 'report' | 'delete' | 'copyLink' | 'share';

const REASON_LABELS: { reason: ReportReason; label: TranslationKey }[] = [
  { reason: REPORT_REASONS.nudity, label: 'postOptions.reasonNudity' },
  { reason: REPORT_REASONS.violence, label: 'postOptions.reasonViolence' },
  { reason: REPORT_REASONS.harassment, label: 'postOptions.reasonHarassment' },
  { reason: REPORT_REASONS.hateSpeech, label: 'postOptions.reasonHateSpeech' },
  { reason: REPORT_REASONS.spam, label: 'postOptions.reasonSpam' },
  { reason: REPORT_REASONS.other, label: 'postOptions.reasonOther' },
];

interface PostOptionsSheetProps {
  visible: boolean;
  isOwnPost: boolean;
  description?: string | null;
  onClose: () => void;
  onSelect: (option: Exclude<PostOption, 'edit' | 'report'>) => void;
  /** Düzenleme kaydedilince çağrılır; hata olursa reddedilmeli (sayfa açık kalır). */
  onSaveDescription: (description: string) => Promise<void>;
  /** Şikayet gönderilince çağrılır; hata olursa reddedilmeli (sayfa açık kalır). */
  onReport: (reason: ReportReason) => Promise<void>;
}

type Row = { key: PostOption; label: string; icon: React.ReactNode; danger?: boolean };

/** Gönderi kartındaki ••• menüsü: sahibine düzenle/sil, başkalarına şikayet et, herkese bağlantı kopyala/paylaş. */
export const PostOptionsSheet: React.FC<PostOptionsSheetProps> = ({
  visible,
  isOwnPost,
  description,
  onClose,
  onSelect,
  onSaveDescription,
  onReport,
}) => {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'menu' | 'edit' | 'report'>('menu');
  const [reportingReason, setReportingReason] = useState<ReportReason | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [draft, setDraft] = useState(description ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setMode('menu');
      setDraft(description ?? '');
      setIsSaving(false);
      setSaveError(null);
      setReportingReason(null);
      setReportError(null);
    }
  }, [visible, description]);

  const rows: Row[] = [
    ...(isOwnPost
      ? [{ key: 'edit' as const, label: t('postOptions.edit'), icon: <PencilIcon size={20} color={AppColors.ink} strokeWidth={2} /> }]
      : []),
    { key: 'copyLink', label: t('postOptions.copyLink'), icon: <LinkIcon size={20} color={AppColors.ink} /> },
    { key: 'share', label: t('postOptions.share'), icon: <SendIcon size={20} color={AppColors.ink} /> },
    ...(isOwnPost
      ? [{ key: 'delete' as const, label: t('postOptions.delete'), icon: <TrashIcon size={20} color={AppColors.danger} />, danger: true }]
      : [{ key: 'report' as const, label: t('postOptions.report'), icon: <FlagIcon size={20} color={AppColors.danger} />, danger: true }]),
  ];

  const handleRow = (key: PostOption) => {
    if (key === 'edit' || key === 'report') {
      setMode(key);
      return;
    }
    onSelect(key);
  };

  const handleReport = async (reason: ReportReason) => {
    if (reportingReason !== null) return;
    setReportingReason(reason);
    setReportError(null);
    try {
      await onReport(reason);
      onClose();
    } catch {
      setReportingReason(null);
      setReportError(t('postOptions.reportError'));
    }
  };

  const isBusy = isSaving || reportingReason !== null;

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await onSaveDescription(draft.trim());
      onClose();
    } catch (error) {
      setIsSaving(false);
      setSaveError(moderationMessage(error) ?? t('postOptions.updateError'));
    }
  };

  const unchanged = draft.trim() === (description ?? '').trim();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={isBusy ? undefined : onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          {mode === 'menu' ? (
            <>
              {rows.map((row) => (
                <TouchableOpacity
                  key={row.key}
                  activeOpacity={0.6}
                  onPress={() => handleRow(row.key)}
                  style={styles.row}
                >
                  <View style={styles.rowIcon}>{row.icon}</View>
                  <Text style={[styles.rowText, row.danger && styles.rowTextDanger]}>{row.label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity activeOpacity={0.7} onPress={onClose} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
            </>
          ) : mode === 'report' ? (
            <View style={styles.editBox}>
              <Text style={styles.editTitle}>{t('postOptions.reportTitle')}</Text>
              <Text style={styles.reportSubtitle}>{t('postOptions.reportSubtitle')}</Text>
              {REASON_LABELS.map(({ reason, label }) => (
                <TouchableOpacity
                  key={reason}
                  activeOpacity={0.6}
                  disabled={reportingReason !== null}
                  onPress={() => handleReport(reason)}
                  style={styles.reasonRow}
                  accessibilityRole="button"
                >
                  <Text style={styles.reasonText}>{t(label)}</Text>
                  {reportingReason === reason ? (
                    <ActivityIndicator size="small" color={AppColors.textMuted} />
                  ) : (
                    <ChevronRightIcon size={18} color={AppColors.textMuted} />
                  )}
                </TouchableOpacity>
              ))}
              {reportError ? <Text style={styles.saveError}>{reportError}</Text> : null}
              <TouchableOpacity
                activeOpacity={0.7}
                disabled={reportingReason !== null}
                onPress={() => setMode('menu')}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.editBox}>
              <Text style={styles.editTitle}>{t('postOptions.editTitle')}</Text>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                multiline
                autoFocus
                maxLength={RULES.posts.descriptionMaxLength}
                placeholder={t('postOptions.descriptionPlaceholder')}
                placeholderTextColor={AppColors.textMuted}
                style={styles.input}
                textAlignVertical="top"
              />
              {saveError ? <Text style={styles.saveError}>{saveError}</Text> : null}
              <Text style={styles.counter}>
                {draft.length}/{RULES.posts.descriptionMaxLength}
              </Text>
              <View style={styles.editActions}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  disabled={isSaving}
                  onPress={() => setMode('menu')}
                  style={[styles.editBtn, styles.editBtnSecondary]}
                >
                  <Text style={styles.editBtnSecondaryText}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.8}
                  disabled={isSaving || unchanged}
                  onPress={handleSave}
                  style={[styles.editBtn, styles.editBtnPrimary, (isSaving || unchanged) && styles.editBtnDisabled]}
                >
                  {isSaving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.editBtnPrimaryText}>{t('postOptions.save')}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(17, 24, 39, 0.45)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: AppColors.border,
    marginBottom: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 8 },
  rowIcon: { width: 32, alignItems: 'flex-start' },
  rowText: { fontSize: 16, fontWeight: '600', color: AppColors.ink },
  rowTextDanger: { color: AppColors.danger },
  cancelBtn: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: AppColors.surfaceMuted,
    alignItems: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '700', color: AppColors.ink },
  editBox: { paddingHorizontal: 4, paddingTop: 4 },
  editTitle: { fontSize: 17, fontWeight: '700', color: AppColors.ink, marginBottom: 12 },
  reportSubtitle: { fontSize: 13, lineHeight: 18, color: AppColors.textMuted, marginTop: -6, marginBottom: 8 },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppColors.border,
  },
  reasonText: { fontSize: 15, fontWeight: '500', color: AppColors.ink },
  input: {
    minHeight: 110,
    maxHeight: 220,
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: 14,
    padding: 12,
    fontSize: 15,
    color: AppColors.ink,
    backgroundColor: AppColors.background,
  },
  saveError: { marginTop: 8, fontSize: 13, color: AppColors.danger },
  counter: { alignSelf: 'flex-end', fontSize: 12, color: AppColors.textMuted, marginTop: 6 },
  editActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  editBtn: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  editBtnSecondary: { backgroundColor: AppColors.surfaceMuted },
  editBtnSecondaryText: { fontSize: 15, fontWeight: '700', color: AppColors.ink },
  editBtnPrimary: { backgroundColor: AppColors.primary },
  editBtnPrimaryText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  editBtnDisabled: { opacity: 0.5 },
});
