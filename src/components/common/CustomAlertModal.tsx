import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAlertStore, AlertType } from '@/store/alertStore';
import { useTranslation } from '@/store/languageStore';
import { AppColors } from '@/theme/colors';

/**
 * Uygulamanın tek bildirim katmanı. İki biçimi var:
 * - Onay (vazgeç seçeneği olan): ortada sade bir pencere; ikon yok, eylemler alt alta, yıkıcı eylem kırmızı.
 * - Bildirim (tek tuşlu hata/başarı/uyarı): üstten kayan koyu bir şerit; kendiliğinden kaybolur, ekranı kilitlemez.
 */

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const TOAST_DURATION_MS = 3600;

const ACCENT: Record<AlertType, string> = {
  error: '#FF6B6B',
  warning: '#FFB547',
  success: '#3DD68C',
  info: '#A994FF',
};

const ToastGlyph: React.FC<{ type: AlertType }> = ({ type }) => {
  const color = ACCENT[type];
  const stroke = { stroke: '#14161A', strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <View style={[styles.glyph, { backgroundColor: color }]}>
      <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
        {type === 'success' ? <Path d="M5 12.5l4.5 4.5L19 7.5" {...stroke} /> : null}
        {type === 'error' ? <Path d="M7 7l10 10M17 7L7 17" {...stroke} /> : null}
        {type === 'warning' ? <Path d="M12 5v9M12 19h.01" {...stroke} /> : null}
        {type === 'info' ? <Path d="M12 11v8M12 5h.01" {...stroke} /> : null}
      </Svg>
    </View>
  );
};

type Snapshot = {
  type: AlertType;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
};

export const CustomAlertModal: React.FC = () => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const alert = useAlertStore();
  const { visible, cancelText, hideAlert } = alert;

  // Kapanış animasyonu sürerken içerik boşalmasın diye son içeriği tutarız
  const [shown, setShown] = useState<Snapshot | null>(null);
  const [mode, setMode] = useState<'dialog' | 'toast' | null>(null);

  const dialogAnim = useRef(new Animated.Value(0)).current;
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDialog = Boolean(cancelText);

  useEffect(() => {
    if (!visible) {
      if (mode === 'dialog') {
        Animated.timing(dialogAnim, { toValue: 0, duration: 140, useNativeDriver: true }).start(() => {
          setMode(null);
          setShown(null);
        });
      }
      return;
    }

    const snapshot: Snapshot = {
      type: alert.type,
      title: alert.title,
      message: alert.message,
      confirmText: alert.confirmText,
      cancelText: alert.cancelText,
      onConfirm: alert.onConfirm,
      onCancel: alert.onCancel,
    };
    setShown(snapshot);

    if (isDialog) {
      setMode('dialog');
      dialogAnim.setValue(0);
      Animated.spring(dialogAnim, { toValue: 1, damping: 18, stiffness: 260, mass: 0.8, useNativeDriver: true }).start();
      return;
    }

    // Bildirim: kuyruk yok, yenisi eskisinin yerini alır. Ekranı kilitlemediği için store'u hemen boşaltırız.
    setMode('toast');
    hideAlert();
    snapshot.onConfirm?.();
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastAnim.setValue(0);
    Animated.spring(toastAnim, { toValue: 1, damping: 16, stiffness: 220, mass: 0.9, useNativeDriver: true }).start();
    toastTimer.current = setTimeout(dismissToast, TOAST_DURATION_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, alert.message, alert.type]);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  function dismissToast() {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    Animated.timing(toastAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(({ finished }) => {
      if (finished) {
        setMode((m) => (m === 'toast' ? null : m));
      }
    });
  }

  if (!shown || !mode) return null;

  if (mode === 'toast') {
    // 'Hata' / 'Başarılı' gibi genel başlıklar ikonla zaten anlatılıyor; şeritte sadece anlamlı başlık gösterilir
    const generic = [t('common.error'), t('common.success')];
    const toastTitle = shown.title && !generic.includes(shown.title) ? shown.title : undefined;
    const translateY = toastAnim.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] });
    return (
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.toastLayer, { paddingTop: insets.top + 8 }]}>
        <Animated.View style={{ opacity: toastAnim, transform: [{ translateY }] }}>
          <Pressable onPress={dismissToast} style={styles.toast} accessibilityRole="alert">
            <ToastGlyph type={shown.type} />
            <View style={styles.toastBody}>
              {toastTitle ? (
                <Text style={styles.toastTitle} numberOfLines={1}>
                  {toastTitle}
                </Text>
              ) : null}
              <Text style={styles.toastMessage} numberOfLines={3}>
                {shown.message}
              </Text>
            </View>
          </Pressable>
        </Animated.View>
      </View>
    );
  }

  const destructive = shown.type === 'error' || shown.type === 'warning';
  const scale = dialogAnim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });

  const close = (cb?: () => void) => {
    hideAlert();
    if (cb) setTimeout(cb, 120);
  };

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => close(shown.onCancel)}>
      <Animated.View style={[styles.backdrop, { opacity: dialogAnim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close(shown.onCancel)} />
        <Animated.View style={[styles.dialog, { opacity: dialogAnim, transform: [{ scale }] }]}>
          <View style={styles.dialogText}>
            {shown.title ? <Text style={styles.dialogTitle}>{shown.title}</Text> : null}
            <Text style={styles.dialogMessage}>{shown.message}</Text>
          </View>

          <Pressable
            onPress={() => close(shown.onConfirm)}
            style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
          >
            <Text style={[styles.actionText, destructive ? styles.actionDestructive : styles.actionPrimary]}>
              {shown.confirmText || t('common.ok')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => close(shown.onCancel)}
            style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
          >
            <Text style={[styles.actionText, styles.actionCancel]}>{shown.cancelText}</Text>
          </Pressable>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  // Onay penceresi
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 10, 20, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dialog: {
    width: Math.min(SCREEN_WIDTH - 72, 320),
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
  },
  dialogText: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: AppColors.ink,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  dialogMessage: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: AppColors.textMuted,
    textAlign: 'center',
  },
  action: {
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#DCDAE5',
  },
  actionPressed: { backgroundColor: '#F4F3F8' },
  actionText: { fontSize: 15.5 },
  actionDestructive: { color: '#E5484D', fontWeight: '700' },
  actionPrimary: { color: AppColors.primary, fontWeight: '700' },
  actionCancel: { color: AppColors.ink, fontWeight: '400' },

  // Üst bildirim şeridi
  toastLayer: {
    alignItems: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: SCREEN_WIDTH - 32,
    minWidth: Math.min(SCREEN_WIDTH - 32, 280),
    backgroundColor: '#14161A',
    borderRadius: 16,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 12,
  },
  glyph: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  toastBody: { flexShrink: 1 },
  toastTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', marginBottom: 1 },
  toastMessage: { color: 'rgba(255,255,255,0.78)', fontSize: 13.5, lineHeight: 18 },
});
