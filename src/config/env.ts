import { Platform } from 'react-native';

// Safe environment configuration that doesn't throw if native module is absent
let NativeConfig: Record<string, string> = {};
try {
  const RNC = require('react-native-config');
  NativeConfig = RNC?.default || RNC || {};
} catch (e) {
  NativeConfig = {};
}

const getDevApiBaseUrl = () => {
  const host = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
  return `http://${host}:5041`;
};

const resolveBaseUrl = () => {
  const configured = NativeConfig.API_BASE_URL;
  if (!configured || configured.includes('api-dev.fotpu.app')) {
    return __DEV__ ? getDevApiBaseUrl() : 'https://api.fotpu.app';
  }
  if (Platform.OS === 'android' && (configured.includes('localhost') || configured.includes('127.0.0.1'))) {
    return configured.replace('localhost', '10.0.2.2').replace('127.0.0.1', '10.0.2.2');
  }
  return configured;
};

export const ENV = {
  API_BASE_URL: resolveBaseUrl(),
  API_TIMEOUT: Number(NativeConfig.API_TIMEOUT) || 20000,
  APP_NAME: NativeConfig.APP_NAME || 'Fotpu',
};

export default ENV;
