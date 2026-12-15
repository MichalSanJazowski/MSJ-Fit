// Media Session API: tytuł, wykonawca, okładka i przyciski na ekranie blokady / w powiadomieniu.
export function bindMediaSession(player) {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  const safe = (fn) => { try { fn(); } catch { /* nieobsługiwane */ } };
  safe(() => ms.setActionHandler('play', () => player.play()));
  safe(() => ms.setActionHandler('pause', () => player.pause()));
  safe(() => ms.setActionHandler('previoustrack', () => player.prev()));
  safe(() => ms.setActionHandler('nexttrack', () => player.next()));

  const update = () => {
    const t = player.track;
    if (!t) return;
    ms.metadata = new MediaMetadata({
      title: t.title, artist: t.artist, album: 'MSJ Fit',
      artwork: t.cover ? [{ src: t.cover, sizes: '200x200' }] : [],
    });
    ms.playbackState = player.playing ? 'playing' : 'paused';
  };
  player.addEventListener('state', update);
  update();
}
