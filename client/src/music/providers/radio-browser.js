// Radio Browser API — tysiące stacji internetowych, bez klucza. „Następny” = następna stacja.
// Stacje po http odrzucamy (mixed content na HTTPS).
import { MusicProvider, fetchJson } from './base.js';
import { genreByKey } from '../genres.js';

const HOSTS = ['de1.api.radio-browser.info', 'nl1.api.radio-browser.info', 'at1.api.radio-browser.info'];

export class RadioBrowserProvider extends MusicProvider {
  name = 'radio-browser';

  async fetchTracks(genre, signal) {
    const tag = genreByKey(genre)?.radio || genre;
    const params = new URLSearchParams({
      tag, hidebroken: 'true', order: 'clickcount', reverse: 'true', limit: '80', is_https: 'true',
    });
    let lastErr;
    for (const host of HOSTS) {
      try {
        const list = await fetchJson(`https://${host}/json/stations/search?${params}`, signal);
        const seen = new Set();
        return list
          .filter((s) => s.url_resolved?.startsWith('https://') && !seen.has(s.name.trim().toLowerCase()) && seen.add(s.name.trim().toLowerCase()))
          .map((s) => ({
            id: `radio:${s.stationuuid}`,
            title: s.name.trim(),
            artist: [s.country, s.codec].filter(Boolean).join(' · ') || 'Stacja radiowa',
            cover: s.favicon?.startsWith('https://') ? s.favicon : '',
            src: s.url_resolved,
            license: '',
            licenseUrl: '',
            live: true,
          }));
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error('Radio Browser niedostępne');
  }
}
