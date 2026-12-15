// Warstwa abstrakcji MusicProvider (§9.1): getQueue(genre), next(), prev(), current().
// Utwór: { id, title, artist, cover, src, license, licenseUrl, live }.
export class MusicProvider {
  name = 'base';
  queue = [];
  index = 0;
  genre = null;

  /** Do zaimplementowania: pobiera listę utworów/stacji dla gatunku. */
  // eslint-disable-next-line no-unused-vars
  async fetchTracks(genre, signal) { throw new Error('fetchTracks() niezaimplementowane'); }

  async getQueue(genre, { signal } = {}) {
    this.genre = genre;
    const tracks = shuffle(await this.fetchTracks(genre, signal));
    if (!tracks.length) throw new Error('Brak utworów dla tego gatunku');
    this.queue = tracks;
    this.index = 0;
    return this.queue;
  }

  setQueue(tracks, index = 0) { this.queue = tracks; this.index = index; }
  current() { return this.queue[this.index] || null; }
  next() { if (!this.queue.length) return null; this.index = (this.index + 1) % this.queue.length; return this.current(); }
  prev() { if (!this.queue.length) return null; this.index = (this.index - 1 + this.queue.length) % this.queue.length; return this.current(); }
}

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export async function fetchJson(url, signal) {
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
