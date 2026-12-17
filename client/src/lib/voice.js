// Powiadomienia dźwiękowe: krótki dzwonek + lektor. Głos to wyłącznie gotowe nagrania studyjne (ElevenLabs) z client/public/voice/
// — nic nie jest wysyłane do sieci w trakcie działania, a głosów systemowych/przeglądarkowych nie używamy (brzmią sztucznie).
// Włączane w Profil → Powiadomienia (profiles.voice_notifications, kopia w localStorage na czas ładowania).
import { store } from '../store.js';
import { splitSentences } from '@shared/announce.js';
import { workoutPraise } from '@shared/praise.js';
import { player } from '../music/player.js';

const LS = 'msj.voice';
export const voiceEnabled = () => {
  const p = store.profile?.voiceNotifications;
  if (typeof p === 'boolean') return p;
  return localStorage.getItem(LS) !== '0';
};
export const rememberVoice = (on) => localStorage.setItem(LS, on ? '1' : '0');

/** Płeć lektora: domyślnie mężczyzna (dla wszystkich); w ustawieniach można wybrać kobietę albo „automatycznie” = przeciwną do płci użytkownika. */
export const savedNarrator = () => { const n = localStorage.getItem('msj.narrator'); return n === 'female' || n === 'auto' ? n : 'male'; };
export const saveNarrator = (n) => (n === 'female' || n === 'auto' ? localStorage.setItem('msj.narrator', n) : localStorage.removeItem('msj.narrator'));
export const narratorGender = () => { const n = savedNarrator(); return n !== 'auto' ? n : store.profile?.sex === 'female' ? 'male' : 'female'; };

/** Delikatne „kliknięcie” przed komplementem (WebAudio, bez plików): krótki, cichy, matowy szum. */
function chime() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const len = Math.floor(ctx.sampleRate * 0.035);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const g = ctx.createGain(); g.gain.value = 0.12;
    src.connect(lp).connect(g).connect(ctx.destination); src.start();
  } catch { /* brak audio */ }
}

// Style głosu = paczki nagrań (klucze jak w shared/voice-packs.js). Na liście w ustawieniach pokazujemy tylko te, które mają nagrania.
// gap: pauza między zdaniami (ms); clipRate/clipLevel: tempo i głośność odtwarzania nagrań.
export const VOICE_STYLES = {
  sultry: { label: 'Zmysłowy — aksamit', hint: 'ciepły, niski, wolny', gap: 420, clipRate: 1.14, clipLevel: 1 },
  whisper: { label: 'Zmysłowy — szept', hint: 'cichszy, bardzo wolny, długie pauzy', gap: 560, clipRate: 1.12, clipLevel: 0.75 },
  husky: { label: 'Zmysłowy — chrypka', hint: 'niski, ciepły, lekko matowy', gap: 400, clipRate: 1.1, clipLevel: 1 },
  velvet: { label: 'Zmysłowy — jedwab', hint: 'gładki, miękki, rozmarzony', gap: 440, clipRate: 1.12, clipLevel: 1 },
  deep: { label: 'Zmysłowy — niski', hint: 'najniższy ton, spokojne tempo', gap: 380, clipRate: 1.06, clipLevel: 1 },
  natural: { label: 'Naturalny', gap: 150, clipRate: 1, clipLevel: 1 },
  bright: { label: 'Energiczny', gap: 100, clipRate: 1, clipLevel: 1 },
};
export const saveVoiceStyle = (s) => localStorage.setItem('msj.voiceStyle', s);
/** Domyślny styl lektora (gdy użytkownik nie wybrał innego). */
export const DEFAULT_VOICE_STYLE = 'husky';
/** Zapisany styl (domyślnie chrypka); gdy nie ma dla niego nagrań, announce() sięga po pierwszy dostępny. */
export const savedVoiceStyle = () => (VOICE_STYLES[localStorage.getItem('msj.voiceStyle')] ? localStorage.getItem('msj.voiceStyle') : DEFAULT_VOICE_STYLE);

let ctx;
// ——— Nagrania studyjne (AI) z client/public/voice/, generowane przez tools/generate-voice.js ———
let manifestP;
const loadManifest = () => (manifestP ||= fetch('/voice/manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));
/** Mapa zdanie → plik dla stylu i płci lektora albo null, gdy nagrań nie ma (wtedy czyta głos przeglądarki). */
export async function clipsFor(styleKey, gender = narratorGender()) {
  const m = await loadManifest();
  const map = m?.packs?.[styleKey]?.[gender];
  return map && Object.keys(map).length ? map : null;
}
/** Style, dla których są nagrania w danej płci lektora (kolejność jak w VOICE_STYLES). */
export async function availableStyles(gender = narratorGender()) {
  const m = await loadManifest();
  return Object.keys(VOICE_STYLES).filter((k) => m?.packs?.[k]?.[gender] && Object.keys(m.packs[k][gender]).length);
}
async function resolveStyle(key) {
  const list = await availableStyles();
  return list.includes(key) ? key : list[0] || null;
}
let audio = null;
// Nagrania AI mają różną głośność (część jest bardzo cicha) — przy pierwszym odtworzeniu mierzymy RMS i wyrównujemy do stałego poziomu.
// Tempo: playbackRate z zachowaniem wysokości głosu (preservesPitch), bo część nagrań jest za wolna.
const TARGET_RMS = 0.11;
const gains = new Map();
async function loudnessGain(url) {
  if (gains.has(url)) return gains.get(url);
  let g = 1;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const buf = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    const d = buf.getChannelData(0), win = 2048;
    const rms = [];
    for (let i = 0; i + win <= d.length; i += win) { let s = 0; for (let j = i; j < i + win; j += 1) s += d[j] * d[j]; rms.push(Math.sqrt(s / win)); }
    const loud = rms.filter((r) => r > 0.004).sort((a, b) => b - a).slice(0, Math.max(1, Math.round(rms.length * 0.6)));   // pomijamy ciszę
    const avg = loud.reduce((s, r) => s + r, 0) / (loud.length || 1);
    if (avg > 0) g = Math.min(8, Math.max(0.7, TARGET_RMS / avg));
  } catch { /* zostaje 1 */ }
  gains.set(url, g);
  return g;
}
let limiter;
const playClip = (url, style = {}) => new Promise(async (resolve) => {
  const a = new Audio(url);
  a.preservesPitch = true;
  a.playbackRate = style.clipRate || 1;
  audio = a;
  a.onended = a.onerror = () => resolve();
  a.onpause = () => { if (a.stopped) resolve(); };
  try {
    const g = (await loudnessGain(url)) * (style.clipLevel ?? 1);
    if (a.stopped) return resolve();
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    limiter ||= Object.assign(ctx.createDynamicsCompressor(), {});
    limiter.threshold.value = -8; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.15;
    limiter.connect(ctx.destination);
    const gain = ctx.createGain(); gain.gain.value = g;
    ctx.createMediaElementSource(a).connect(gain).connect(limiter);
  } catch { /* odtwarzamy bez wzmocnienia */ }
  a.play().catch(() => resolve());
});


let token = 0;
/** Zdania po kolei z gotowych nagrań; zdanie bez nagrania jest pomijane (nie czytamy go głosem przeglądarki). */
async function speakSentences(text, style, styleKey) {
  const my = ++token;
  const parts = splitSentences(text);
  const clips = await clipsFor(styleKey);
  if (!clips) return;
  for (let i = 0; i < parts.length; i += 1) {
    if (my !== token) return;
    const rel = clips[parts[i]];
    if (!rel) continue;
    await playClip(`/voice/${rel}`, style);
    if (my !== token) return;
    await new Promise((r) => setTimeout(r, Math.round(style.gap * 0.5 / (style.clipRate || 1))));
  }
}

let queue = Promise.resolve();
let epoch = 0, speaking = 0, pill;
export const isSpeaking = () => speaking > 0;
/** Pływający przycisk „Zatrzymaj”, widoczny w każdym widoku, dopóki lektor mówi (oraz klawisz Esc). */
function syncPill() {
  window.dispatchEvent(new Event('msj:voice-state'));
  player.duck(speaking > 0);   // muzyka ciszej, dopóki mówi lektor
  if (speaking > 0 && !pill) {
    pill = document.createElement('button');
    pill.type = 'button'; pill.className = 'voice-stop';
    pill.innerHTML = '<span aria-hidden="true">■</span> Zatrzymaj głos';
    pill.addEventListener('click', () => stopVoice());
    document.body.append(pill);
  } else if (speaking <= 0 && pill) { pill.remove(); pill = null; }
}
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && speaking > 0) stopVoice(); });

function halt() {
  epoch += 1; token += 1;
  try { if (audio) { audio.stopped = true; audio.pause(); } } catch { /* nic */ }
  audio = null;
}
/** Odczytuje tekst, jeśli powiadomienia są włączone (albo force dla próbki w ustawieniach). queue: czeka, aż skończy się poprzedni komunikat. */
export function announce(text, { force = false, bell = true, style: styleKey, queue: wait = false } = {}) {
  if (!text || (!force && !voiceEnabled())) return false;
  try {
    if (!wait) { halt(); queue = Promise.resolve(); }
    const my = epoch;
    const run = async () => {
      if (my !== epoch) return;                              // w międzyczasie ktoś kliknął „Zatrzymaj”
      speaking += 1; syncPill();
      try {
        if (bell) { chime(); await new Promise((r) => setTimeout(r, 160)); }   // po kliknięciu
        if (my !== epoch) return;
        const key = await resolveStyle(VOICE_STYLES[styleKey] ? styleKey : savedVoiceStyle());
        if (key && my === epoch) await speakSentences(text, VOICE_STYLES[key], key);
      } finally { speaking -= 1; syncPill(); }
    };
    queue = wait ? queue.then(run, run) : run();
    return true;
  } catch { return false; }
}
export function stopVoice() { halt(); queue = Promise.resolve(); }

let lastPraise = null;
/** Losowy komplement po treningu; gdy wybrany styl ma nagrania, losuje tylko spośród tekstów w pełni nagranych (reszta czytana byłaby głosem przeglądarki). */
export async function pickPraise(type = 'strength', styleKey) {
  const clips = await clipsFor(await resolveStyle(VOICE_STYLES[styleKey] ? styleKey : savedVoiceStyle()));
  const only = clips ? (line) => splitSentences(line).every((s) => clips[s]) : null;
  lastPraise = workoutPraise(store.profile?.sex, { type, narrator: narratorGender(), last: lastPraise, only });
  return lastPraise;
}
