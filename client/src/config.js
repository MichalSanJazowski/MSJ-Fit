// Konfiguracja frontendu. Nazwa aplikacji trzymana w jednym miejscu (shared/constants.js).
export { APP_NAME } from '@shared/constants.js';

const env = import.meta.env;

/** Klucz publiczny Jamendo (jawny z natury — trafia do adresu zapytania). Bez niego używamy Radio Browser. */
export const JAMENDO_CLIENT_ID = env.VITE_JAMENDO_CLIENT_ID || '';

/** 'jamendo' | 'radio-browser' — wybór dostawcy muzyki (SPEC §9.1). */
export const MUSIC_PROVIDER = env.VITE_MUSIC_PROVIDER || (JAMENDO_CLIENT_ID ? 'jamendo' : 'radio-browser');

export const SLOW_API_MS = 2000; // po tylu ms pokazujemy „Łączę z serwerem…”
export const OFFLINE_DIARY_DAYS = 14;
