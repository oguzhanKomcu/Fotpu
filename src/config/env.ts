// Safe environment configuration that doesn't throw if native module is absent
let NativeConfig: Record<string, string> = {};
try {
  const RNC = require('react-native-config');
  NativeConfig = RNC?.default || RNC || {};
} catch (e) {
  NativeConfig = {};
}

// Geliştirmede backend'e her cihazdan localhost ile ulaşılır: emülatörde ve USB ile bağlı telefonda
// `adb reverse tcp:5041 tcp:5041` cihazın localhost:5041'ini bilgisayara yönlendirir.
const getDevApiBaseUrl = () => 'http://localhost:5041';

const resolveBaseUrl = () => {
  const configured = NativeConfig.API_BASE_URL;
  if (!configured || configured.includes('api-dev.fotpu.app')) {
    return __DEV__ ? getDevApiBaseUrl() : 'https://api.fotpu.app';
  }
  return configured;
};

/**
 * Google Cloud (proje fotpu-518915) "Web application" OAuth client ID'si; gizli değildir.
 * Backend aynı ID'yi Auth:Google:ClientIds'te bekler. react-native-config Android'de bağlı olmadığı için
 * .env'deki değer şu an okunmuyor; bu sabit kullanılıyor.
 */
const GOOGLE_WEB_CLIENT_ID = '104315381753-g9eosdon4ucr6e046mdvqj00echop2aj.apps.googleusercontent.com';

export const ENV = {
  API_BASE_URL: resolveBaseUrl(),
  API_TIMEOUT: Number(NativeConfig.API_TIMEOUT) || 20000,
  APP_NAME: NativeConfig.APP_NAME || 'Fotpu',
  GOOGLE_WEB_CLIENT_ID: NativeConfig.GOOGLE_WEB_CLIENT_ID || GOOGLE_WEB_CLIENT_ID,
};

export default ENV;
