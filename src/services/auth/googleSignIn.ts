import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { ENV } from '@/config/env';
import { i18n } from '@/localization/i18n';

export type GoogleSignInOutcome =
  | { kind: 'success'; idToken: string }
  | { kind: 'cancelled' }
  | { kind: 'notConfigured' }
  | { kind: 'playServicesMissing' };

let configured = false;

/**
 * Google hesabı seçtirir ve backend'e gönderilecek ID token'ı döner.
 * ID token'ın audience'ı GOOGLE_WEB_CLIENT_ID olur; backend aynı ID'yi Auth:Google:ClientIds'te bekler.
 * Android'de ayrıca paket adı + SHA-1 ile kayıtlı bir "Android" OAuth client'ı olmalı (koda girmez).
 */
export const signInWithGoogle = async (): Promise<GoogleSignInOutcome> => {
  if (!ENV.GOOGLE_WEB_CLIENT_ID) {
    return { kind: 'notConfigured' };
  }
  if (!configured) {
    GoogleSignin.configure({ webClientId: ENV.GOOGLE_WEB_CLIENT_ID });
    configured = true;
  }

  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Her seferinde hesap seçici çıksın (farklı hesapla girmek mümkün olsun)
    await GoogleSignin.signOut();
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) {
      return { kind: 'cancelled' };
    }
    const idToken = response.data.idToken;
    if (!idToken) {
      throw new Error(i18n.t('auth.googleSignInFailed'));
    }
    return { kind: 'success', idToken };
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) {
        return { kind: 'cancelled' };
      }
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return { kind: 'playServicesMissing' };
      }
    }
    throw error;
  }
};
