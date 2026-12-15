const env = process.env;
const isProd = env.NODE_ENV === 'production';

export const config = {
  isProd,
  port: Number(env.PORT) || 3000,
  databaseUrl: env.DATABASE_URL || 'postgres://msjfit:msjfit@localhost:5432/msjfit',
  sessionSecret: env.SESSION_SECRET || (isProd ? '' : 'dev-only-secret-change-me'),
  proxySecret: env.PROXY_SECRET || '',
  appOrigin: env.APP_ORIGIN || '',
  encryptionKey: env.ENCRYPTION_KEY || '', // szyfrowanie kluczy Garmin w bazie; domyślnie wyprowadzane z SESSION_SECRET
  garminBaseUrl: env.GARMIN_PERSONAL_API_BASE_URL || 'https://personal.connectapi.garmin.com',
  offLiveSearch: env.OFF_LIVE_SEARCH !== '0', // dociąganie produktów z Open Food Facts przy braku wyników lokalnych
  offUserAgent: env.OFF_USER_AGENT || 'MSJFit/0.1 (kontakt@twojadomena.pl)',
  emailApiKey: env.EMAIL_API_KEY || '',
  emailFrom: env.EMAIL_FROM || 'MSJ Fit <no-reply@twojadomena.pl>',
  cookieName: 'msj_sid',
  sessionDays: 30,
};

if (isProd && !config.sessionSecret) {
  throw new Error('SESSION_SECRET jest wymagany w produkcji');
}
