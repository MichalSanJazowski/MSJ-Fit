// Radio Browser API — tysiące stacji internetowych, bez klucza. „Następny” = następna stacja.
// Stacje po http odrzucamy (mixed content na HTTPS). Dobór do gatunku: dokładne tagi (tagExact) + lokalny filtr
// (station-filter.js), bo samo `tag=jazz` zwraca też stacje świąteczne, newsowe i regionalne z „jazz” w długiej liście tagów.
import { MusicProvider, fetchJson } from './base.js';
import { GENRE_TAGS, pickStations } from '../station-filter.js';

const HOSTS = ['de1.api.radio-browser.info', 'nl1.api.radio-browser.info', 'at1.api.radio-browser.info'];

export class RadioBrowserProvider extends MusicProvider {
  name = 'radio-browser';

  async #search(tag, signal) {
    const params = new URLSearchParams({
      tag, tagExact: 'true', hidebroken: 'true', order: 'votes', reverse: 'true', limit: '250', is_https: 'true',
    });
    let lastErr;
    for (const host of HOSTS) {
      try { return await fetchJson(`https://${host}/json/stations/search?${params}`, signal); } catch (err) {
        if (err.name === 'AbortError') throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error('Radio Browser niedostępne');
  }

  async fetchTracks(genre, signal) {
    const tags = (GENRE_TAGS[genre] || [genre]).slice(0, 2);
    const results = await Promise.allSettled(tags.map((t) => this.#search(t, signal)));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const lists = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (!lists.length) throw results[0]?.reason || new Error('Radio Browser niedostępne');

    const byId = new Map();
    for (const s of lists.flat()) byId.set(s.stationuuid, s);
    const seen = new Set();
    return pickStations([...byId.values()].filter((s) => s.url_resolved?.startsWith('https://')), genre)
      .filter((s) => { const k = s.name.trim().toLowerCase(); return !seen.has(k) && seen.add(k); })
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
  }
}
