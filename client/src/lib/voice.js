// Powiadomienia dźwiękowe: krótki dzwonek + lektor (Web Speech API, głos systemowy — nic nie jest wysyłane do sieci).
// Włączane w Profil → Powiadomienia (profiles.voice_notifications, kopia w localStorage na czas ładowania).
import { store } from '../store.js';
import { splitSentences } from '@shared/announce.js';
import { workoutPraise } from '@shared/praise.js';

const LS = 'msj.voice';
const supported = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

export const voiceEnabled = () => {
  const p = store.profile?.voiceNotifications;
  if (typeof p === 'boolean') return p;
  return localStorage.getItem(LS) !== '0';
};
export const rememberVoice = (on) => localStorage.setItem(LS, on ? '1' : '0');
export const voiceSupported = supported;

let voices = [];
const loadVoices = () => { if (supported()) { voices = speechSynthesis.getVoices(); window.dispatchEvent(new Event('msj:voices')); } };
if (supported()) { loadVoices(); speechSynthesis.addEventListener?.('voiceschanged', loadVoices); }

// Systemowe głosy nie mówią, czy są kobiece — rozpoznajemy po imionach najpopularniejszych polskich głosów.
const FEMALE = /zofia|zosia|paulina|agnieszka|ewa|maja|ola\b|google polski|female|kobiet/i;
const MALE = /marek|adam|krzysztof|jacek|jan\b|\bmale\b|m[eę]sk/i;
export const isFemaleVoice = (v) => FEMALE.test(v.name) && !MALE.test(v.name);

/** Wszystkie polskie głosy systemu, od najlepszego: kobiece i naturalne/online na górze. */
export function polishVoices() {
  if (!voices.length) loadVoices();
  const score = (v) => (isFemaleVoice(v) ? 4 : MALE.test(v.name) ? -2 : 0) + (/natural|neural|online/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
  return voices.filter((v) => /^pl(-|_|$)/i.test(v.lang)).sort((a, b) => score(b) - score(a));
}
export const savedVoiceName = () => localStorage.getItem('msj.voiceName') || '';
export const saveVoiceName = (n) => (n ? localStorage.setItem('msj.voiceName', n) : localStorage.removeItem('msj.voiceName'));

/** Płeć lektora: wybrana w ustawieniach, a „automatycznie” = przeciwna do płci użytkownika (kobieta do mężczyzny, mężczyzna do kobiety). */
export const savedNarrator = () => { const n = localStorage.getItem('msj.narrator'); return n === 'female' || n === 'male' ? n : 'auto'; };
export const saveNarrator = (n) => (n === 'female' || n === 'male' ? localStorage.setItem('msj.narrator', n) : localStorage.removeItem('msj.narrator'));
export const narratorGender = () => { const n = savedNarrator(); return n !== 'auto' ? n : store.profile?.sex === 'female' ? 'male' : 'female'; };
export const isMaleVoice = (v) => MALE.test(v.name) && !FEMALE.test(v.name);

/** Głos ręcznie wybrany w ustawieniach; bez wyboru — najlepszy głos „przeciwnej płci”; gdy takiego brak — dowolny polski. */
export function polishVoice() {
  const list = polishVoices();
  const picked = list.find((v) => v.name === savedVoiceName());
  if (picked) return picked;
  const want = narratorGender() === 'female' ? isFemaleVoice : isMaleVoice;
  return list.find(want) || list[0] || null;
}

/** Dwa miękkie dźwięki (WebAudio, bez plików). */
function chime() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const t0 = ctx.currentTime;
    [[659.25, 0], [880, 0.14]].forEach(([f, dt]) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.18, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.5);
      o.connect(g).connect(ctx.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.55);
    });
  } catch { /* brak audio */ }
}

// Style głosu. API przeglądarki pozwala tylko na tempo, wysokość i głośność (bez „chrypki”), więc „zmysłowość” budujemy z tego,
// co badania i lektorzy opisują jako sultry: ciepły, gładki, wolniejszy, niżej i ciszej, z wyraźną melodią zdań i pauzami.
export const VOICE_STYLES = {
  sultry: { label: 'Zmysłowy — aksamit', hint: 'ciepły, niski, wolny', rate: 0.84, pitch: 0.9, volume: 0.88, gap: 420, contour: 0.05, tail: 0.06, clipRate: 1.14, clipLevel: 1 },
  whisper: { label: 'Zmysłowy — szept', hint: 'cichszy, bardzo wolny, długie pauzy (wrażenie szeptu)', rate: 0.78, pitch: 0.93, volume: 0.62, gap: 560, contour: 0.04, tail: 0.05, clipRate: 1.12, clipLevel: 0.75 },
  deep: { label: 'Zmysłowy — niski', hint: 'najniższy ton, spokojne tempo', rate: 0.86, pitch: 0.78, volume: 0.95, gap: 380, contour: 0.04, tail: 0.07, clipRate: 1.06, clipLevel: 1 },
  husky: { label: 'Zmysłowy — chrypka', hint: 'niski, ciepły, lekko matowy', rate: 0.85, pitch: 0.85, volume: 0.92, gap: 400, contour: 0.04, tail: 0.07, clipRate: 1.1, clipLevel: 1 },
  velvet: { label: 'Zmysłowy — jedwab', hint: 'gładki, miękki, rozmarzony', rate: 0.84, pitch: 0.92, volume: 0.88, gap: 440, contour: 0.05, tail: 0.06, clipRate: 1.12, clipLevel: 1 },
  natural: { label: 'Naturalny', rate: 1, pitch: 1, volume: 1, gap: 150, contour: 0.02, tail: 0, clipRate: 1, clipLevel: 1 },
  bright: { label: 'Energiczny', rate: 1.1, pitch: 1.08, volume: 1, gap: 100, contour: 0.04, tail: 0, clipRate: 1, clipLevel: 1 },
};
export const savedVoiceStyle = () => (VOICE_STYLES[localStorage.getItem('msj.voiceStyle')] ? localStorage.getItem('msj.voiceStyle') : 'sultry');
export const saveVoiceStyle = (s) => localStorage.setItem('msj.voiceStyle', s);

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
const speakTts = (sentence, i, last, style, voice) => new Promise((resolve) => {
  const u = new SpeechSynthesisUtterance(sentence);
  u.lang = voice?.lang || 'pl-PL';
  if (voice) u.voice = voice;
  const female = voice && isFemaleVoice(voice);
  const wave = i % 2 === 0 ? 1 : -1;                       // naprzemiennie wyżej/niżej = „śpiewność” zdań
  u.rate = Math.max(0.5, style.rate - (last ? style.tail : 0));
  u.pitch = Math.min(2, Math.max(0.1, style.pitch * (female ? 1 : 1.05) + wave * style.contour - (last ? style.tail : 0)));
  u.volume = style.volume;
  u.onend = u.onerror = () => resolve();
  speechSynthesis.speak(u);
});

/** Zdania po kolei: gotowe nagranie, gdy jest; inaczej głos przeglądarki (melodia, pauzy, ostatnie zdanie wolniej i niżej). */
async function speakSentences(text, style, voice, styleKey) {
  const my = ++token;
  const parts = splitSentences(text);
  const clips = await clipsFor(styleKey);
  for (let i = 0; i < parts.length; i += 1) {
    if (my !== token) return;
    const rel = clips?.[parts[i]];
    if (rel) await playClip(`/voice/${rel}`, style);
    else if (supported()) await speakTts(parts[i], i, i === parts.length - 1, style, voice);
    if (my !== token) return;
    await new Promise((r) => setTimeout(r, rel ? Math.round(style.gap * 0.5 / (style.clipRate || 1)) : style.gap));
  }
}

let queue = Promise.resolve();
let epoch = 0, speaking = 0, pill;
export const isSpeaking = () => speaking > 0;
/** Pływający przycisk „Zatrzymaj”, widoczny w każdym widoku, dopóki lektor mówi (oraz klawisz Esc). */
function syncPill() {
  window.dispatchEvent(new Event('msj:voice-state'));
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
  try { if (supported()) speechSynthesis.cancel(); } catch { /* nic */ }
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
        if (bell) { chime(); await new Promise((r) => setTimeout(r, 500)); }   // po dzwonku
        if (my !== epoch) return;
        const key = VOICE_STYLES[styleKey] ? styleKey : savedVoiceStyle();
        await speakSentences(text, VOICE_STYLES[key], supported() ? polishVoice() : null, key);
      } finally { speaking -= 1; syncPill(); }
    };
    queue = wait ? queue.then(run, run) : run();
    return true;
  } catch { return false; }
}
export function stopVoice() { halt(); queue = Promise.resolve(); }

let lastPraise = null;
/** Losowy komplement po treningu; gdy wybrany styl ma nagrania, losuje tylko spośród tekstów w pełni nagranych (reszta czytana byłaby głosem przeglądarki). */
export async function pickPraise(type = 'strength') {
  const clips = await clipsFor(savedVoiceStyle());
  const only = clips ? (line) => splitSentences(line).every((s) => clips[s]) : null;
  lastPraise = workoutPraise(store.profile?.sex, { type, narrator: narratorGender(), last: lastPraise, only });
  return lastPraise;
}
