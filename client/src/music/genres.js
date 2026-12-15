// Gatunki (§9.2) i mapowanie na tagi dostawców. Klucze zgodne z shared/constants.js (GENRE_KEYS).
export const GENRES = [
  { key: 'pop', label: 'Pop', emoji: '🎤', jamendo: 'pop', radio: 'pop' },
  { key: 'rock', label: 'Rock', emoji: '🎸', jamendo: 'rock', radio: 'rock' },
  { key: 'hiphop', label: 'Hip-hop / Rap', emoji: '🎧', jamendo: 'hiphop', radio: 'hiphop' },
  { key: 'electronic', label: 'Elektroniczna', emoji: '🎛️', jamendo: 'electronic', radio: 'electronic' },
  { key: 'dance', label: 'Dance / EDM', emoji: '🪩', jamendo: 'dance', radio: 'edm' },
  { key: 'lofi', label: 'Lo-fi / Chill', emoji: '☕', jamendo: 'lofi', radio: 'lofi' },
  { key: 'metal', label: 'Metal', emoji: '🤘', jamendo: 'metal', radio: 'metal' },
  { key: 'jazz', label: 'Jazz', emoji: '🎷', jamendo: 'jazz', radio: 'jazz' },
  { key: 'classical', label: 'Klasyczna', emoji: '🎻', jamendo: 'classical', radio: 'classical' },
  { key: 'reggae', label: 'Reggae', emoji: '🌴', jamendo: 'reggae', radio: 'reggae' },
  { key: 'latino', label: 'Latino', emoji: '💃', jamendo: 'latin', radio: 'latin' },
  { key: 'indie', label: 'Indie', emoji: '🎶', jamendo: 'indie', radio: 'indie' },
];
export const genreByKey = (k) => GENRES.find((g) => g.key === k) || null;
