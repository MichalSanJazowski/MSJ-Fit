// Jamendo API (utwory na licencjach Creative Commons). Wymaga client_id; darmowe tylko do zastosowań niekomercyjnych.
import { MusicProvider, fetchJson } from './base.js';
import { JAMENDO_CLIENT_ID } from '../../config.js';
import { genreByKey } from '../genres.js';

export class JamendoProvider extends MusicProvider {
  name = 'jamendo';

  async fetchTracks(genre, signal) {
    const tag = genreByKey(genre)?.jamendo || genre;
    const params = new URLSearchParams({
      client_id: JAMENDO_CLIENT_ID, format: 'json', limit: '50', tags: tag, audioformat: 'mp32',
      order: 'popularity_week', imagesize: '200', include: 'licenses', audiodlallowed: 'false',
      offset: String(Math.floor(Math.random() * 50)),
    });
    const data = await fetchJson(`https://api.jamendo.com/v3.0/tracks/?${params}`, signal);
    return (data.results || []).filter((t) => t.audio).map((t) => ({
      id: `jamendo:${t.id}`,
      title: t.name,
      artist: t.artist_name,
      cover: t.image || t.album_image || '',
      src: t.audio,
      license: t.license_ccurl ? licenseName(t.license_ccurl) : 'Creative Commons',
      licenseUrl: t.license_ccurl || '',
      live: false,
    }));
  }
}

function licenseName(url) {
  const m = /licenses\/([a-z-]+)\/([\d.]+)/i.exec(url);
  return m ? `CC ${m[1].toUpperCase()} ${m[2]}` : 'Creative Commons';
}
