// Paczki nagrań lektora (ElevenLabs) — po jednej na każdy styl z ustawień (klucze = VOICE_STYLES w client/src/lib/voice.js).
// Parametry to ustawienia syntezy ElevenLabs: stability (niżej = bardziej ekspresyjnie), style (teatralność), speed (0,7–1,2).
// Identyfikatory głosów (voice_id) wybierasz sam w bibliotece ElevenLabs i wpisujesz do .env — patrz tools/generate-voice.js.
export const VOICE_PACKS = {
  sultry: { label: 'Zmysłowy — aksamit', settings: { stability: 0.42, similarity_boost: 0.8, style: 0.55, speed: 0.88, use_speaker_boost: true } },
  whisper: { label: 'Zmysłowy — szept', whisper: true, settings: { stability: 0.6, similarity_boost: 0.75, style: 0.35, speed: 0.82, use_speaker_boost: false } },
  deep: { label: 'Zmysłowy — niski', settings: { stability: 0.5, similarity_boost: 0.8, style: 0.4, speed: 0.9, use_speaker_boost: true } },
  husky: { label: 'Zmysłowy — chrypka', settings: { stability: 0.5, similarity_boost: 0.8, style: 0.45, speed: 0.88, use_speaker_boost: true } },
  velvet: { label: 'Zmysłowy — jedwab', settings: { stability: 0.42, similarity_boost: 0.8, style: 0.5, speed: 0.9, use_speaker_boost: true } },
  natural: { label: 'Naturalny', settings: { stability: 0.55, similarity_boost: 0.8, style: 0, speed: 1, use_speaker_boost: true } },
  bright: { label: 'Energiczny', settings: { stability: 0.35, similarity_boost: 0.8, style: 0.6, speed: 1.1, use_speaker_boost: true } },
};
export const PACK_KEYS = Object.keys(VOICE_PACKS);
