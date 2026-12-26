import { create } from 'zustand';
import { i18n } from '@/localization/i18n';

export type AlertType = 'error' | 'warning' | 'success' | 'info';

export interface AlertOptions {
  type?: AlertType;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

interface AlertState {
  visible: boolean;
  type: AlertType;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;

  showAlert: (options: AlertOptions) => void;
  showError: (message: string, title?: string, onConfirm?: () => void) => void;
  showSuccess: (message: string, title?: string, onConfirm?: () => void) => void;
  showWarning: (message: string, title?: string, onConfirm?: () => void) => void;
  showInfo: (message: string, title?: string, onConfirm?: () => void) => void;
  hideAlert: () => void;
}

export const useAlertStore = create<AlertState>((set, get) => ({
  visible: false,
  type: 'info',
  title: undefined,
  message: '',
  confirmText: undefined,
  cancelText: undefined,
  onConfirm: undefined,
  onCancel: undefined,

  showAlert: (options: AlertOptions) => {
    set({
      visible: true,
      type: options.type || 'info',
      title: options.title,
      message: options.message,
      confirmText: options.confirmText,
      cancelText: options.cancelText,
      onConfirm: options.onConfirm,
      onCancel: options.onCancel,
    });
  },

  showError: (message: string, title?: string, onConfirm?: () => void) => {
    get().showAlert({
      type: 'error',
      title,
      message,
      onConfirm,
    });
  },

  showSuccess: (message: string, title?: string, onConfirm?: () => void) => {
    get().showAlert({
      type: 'success',
      title,
      message,
      onConfirm,
    });
  },

  showWarning: (message: string, title?: string, onConfirm?: () => void) => {
    get().showAlert({
      type: 'warning',
      title,
      message,
      onConfirm,
    });
  },

  showInfo: (message: string, title?: string, onConfirm?: () => void) => {
    get().showAlert({
      type: 'info',
      title,
      message,
      onConfirm,
    });
  },

  hideAlert: () => {
    set({ visible: false });
  },
}));

// Global alertService for use outside React components (interceptors, services, etc.)
export const alertService = {
  show: (options: AlertOptions) => useAlertStore.getState().showAlert(options),
  error: (message: string, title?: string, onConfirm?: () => void) =>
    useAlertStore.getState().showError(message, title, onConfirm),
  success: (message: string, title?: string, onConfirm?: () => void) =>
    useAlertStore.getState().showSuccess(message, title, onConfirm),
  warning: (message: string, title?: string, onConfirm?: () => void) =>
    useAlertStore.getState().showWarning(message, title, onConfirm),
  info: (message: string, title?: string, onConfirm?: () => void) =>
    useAlertStore.getState().showInfo(message, title, onConfirm),
  confirm: (options: {
    title?: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    type?: AlertType;
    onConfirm: () => void;
    onCancel?: () => void;
  }) =>
    useAlertStore.getState().showAlert({
      type: options.type || 'warning',
      title: options.title,
      message: options.message,
      confirmText: options.confirmText || i18n.t('common.yes'),
      cancelText: options.cancelText || i18n.t('common.cancel'),
      onConfirm: options.onConfirm,
      onCancel: options.onCancel,
    }),
  hide: () => useAlertStore.getState().hideAlert(),
};
