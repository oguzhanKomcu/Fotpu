import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  TouchableWithoutFeedback,
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { useAlertStore, AlertType } from '@/store/alertStore';
import { useTranslation } from '@/store/languageStore';

const { width } = Dimensions.get('window');

const ALERT_CONFIG: Record<
  AlertType,
  {
    iconBg: string;
    iconColor: string;
    btnBg: string;
    btnTextColor: string;
  }
> = {
  error: {
    iconBg: '#FEE2E2',
    iconColor: '#EF4444',
    btnBg: '#EF4444',
    btnTextColor: '#FFFFFF',
  },
  warning: {
    iconBg: '#FEF3C7',
    iconColor: '#D97706',
    btnBg: '#F59E0B',
    btnTextColor: '#FFFFFF',
  },
  success: {
    iconBg: '#D1FAE5',
    iconColor: '#10B981',
    btnBg: '#10B981',
    btnTextColor: '#FFFFFF',
  },
  info: {
    iconBg: '#EFEBFF',
    iconColor: '#6C4CF5',
    btnBg: '#6C4CF5',
    btnTextColor: '#FFFFFF',
  },
};

const RenderIcon: React.FC<{ type: AlertType }> = ({ type }) => {
  const config = ALERT_CONFIG[type];

  if (type === 'error') {
    return (
      <Svg width="28" height="28" viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="12" r="10" stroke={config.iconColor} strokeWidth="2" />
        <Path
          d="M15 9l-6 6M9 9l6 6"
          stroke={config.iconColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  if (type === 'warning') {
    return (
      <Svg width="28" height="28" viewBox="0 0 24 24" fill="none">
        <Path
          d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
          stroke={config.iconColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M12 9v4M12 17h.01"
          stroke={config.iconColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  if (type === 'success') {
    return (
      <Svg width="28" height="28" viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="12" r="10" stroke={config.iconColor} strokeWidth="2" />
        <Path
          d="M8 12l3 3 5-5"
          stroke={config.iconColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  // Info
  return (
    <Svg width="28" height="28" viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="10" stroke={config.iconColor} strokeWidth="2" />
      <Path
        d="M12 16v-4M12 8h.01"
        stroke={config.iconColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};

export const CustomAlertModal: React.FC = () => {
  const { t } = useTranslation();
  const {
    visible,
    type,
    title,
    message,
    confirmText,
    cancelText,
    onConfirm,
    onCancel,
    hideAlert,
  } = useAlertStore();

  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 8,
          tension: 65,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start();
      scaleAnim.setValue(0.85);
    }
  }, [visible, opacityAnim, scaleAnim]);

  if (!visible) return null;

  const currentConfig = ALERT_CONFIG[type] || ALERT_CONFIG.info;

  const getDefaultTitle = () => {
    switch (type) {
      case 'error':
        return t('common.error');
      case 'success':
        return t('common.success');
      case 'warning':
        return t('common.error') === 'Error' ? 'Warning' : 'Uyarı';
      case 'info':
      default:
        return t('common.error') === 'Error' ? 'Information' : 'Bilgilendirme';
    }
  };

  const resolvedTitle = title !== undefined ? title : getDefaultTitle();
  const resolvedConfirmText = confirmText || t('common.ok');
  const resolvedCancelText = cancelText;

  const handleConfirm = () => {
    hideAlert();
    if (onConfirm) {
      setTimeout(() => onConfirm(), 100);
    }
  };

  const handleCancel = () => {
    hideAlert();
    if (onCancel) {
      setTimeout(() => onCancel(), 100);
    }
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleCancel}
    >
      <TouchableWithoutFeedback onPress={resolvedCancelText ? handleCancel : handleConfirm}>
        <Animated.View style={[styles.backdrop, { opacity: opacityAnim }]}>
          <TouchableWithoutFeedback>
            <Animated.View
              style={[
                styles.modalCard,
                {
                  transform: [{ scale: scaleAnim }],
                  opacity: opacityAnim,
                },
              ]}
            >
              {/* Icon Container */}
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: currentConfig.iconBg },
                ]}
              >
                <RenderIcon type={type} />
              </View>

              {/* Title & Message */}
              {resolvedTitle ? <Text style={styles.titleText}>{resolvedTitle}</Text> : null}
              <Text style={styles.messageText}>{message}</Text>

              {/* Action Buttons */}
              <View style={styles.buttonRow}>
                {resolvedCancelText ? (
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={handleCancel}
                    style={styles.cancelButton}
                  >
                    <Text style={styles.cancelButtonText}>{resolvedCancelText}</Text>
                  </TouchableOpacity>
                ) : null}

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleConfirm}
                  style={[
                    styles.confirmButton,
                    { backgroundColor: currentConfig.btnBg },
                    !resolvedCancelText && styles.fullWidthButton,
                  ]}
                >
                  <Text
                    style={[
                      styles.confirmButtonText,
                      { color: currentConfig.btnTextColor },
                    ]}
                  >
                    {resolvedConfirmText}
                  </Text>
                </TouchableOpacity>
              </View>
            </Animated.View>
          </TouchableWithoutFeedback>
        </Animated.View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: Math.min(width - 48, 360),
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 10,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  titleText: {
    fontSize: 19,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.2,
  },
  messageText: {
    fontSize: 14.5,
    lineHeight: 21,
    color: '#4B5563',
    textAlign: 'center',
    marginBottom: 24,
    paddingHorizontal: 4,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
  },
  cancelButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#4B5563',
  },
  confirmButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  fullWidthButton: {
    flex: 1,
    width: '100%',
  },
  confirmButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
