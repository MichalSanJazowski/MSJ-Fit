// Generator nagrań lektora (ElevenLabs → pliki MP3 w client/public/voice/). Uruchamiasz RAZ (i po zmianie tekstów); w aplikacji nie ma
// klucza API — odtwarza gotowe pliki, a gdy ich brak, czyta głos przeglądarki.
//
//   node --env-file-if-exists=.env tools/generate-voice.js --list                 # ile zdań i znaków (nic nie wysyła, klucz niepotrzebny)
//   node --env-file-if-exists=.env tools/generate-voice.js --pack sultry          # wygeneruj jedną paczkę (obie płcie)
//   node --env-file-if-exists=.env tools/generate-voice.js --pack sultry,whisper --gender female --sample   # tylko 3 zdania na próbę
//   opcje: --format mp3_44100_32 (domyślnie mp3_44100_64)  --pack a,b,c (domyślnie wszystkie)  --gender female|male  --sample (3 zdania)  --sentences "Zdanie 1.|Zdanie 2." (tylko te zdania)  --force (nadpisz)  --list
//
// .env (NIGDY nie commitujemy; plik jest w .gitignore):
//   ELEVENLABS_API_KEY=...                     klucz z elevenlabs.io → Developers → API Keys
//   ELEVENLABS_VOICE_FEMALE=<voice_id>         głos kobiecy (mówi do mężczyzn) — wybierz w Voice Library, „Add to My Voices”, skopiuj ID
//   ELEVENLABS_VOICE_MALE=<voice_id>           głos męski (mówi do kobiet)
//   opcjonalnie dla konkretnej paczki:  ELEVENLABS_VOICE_FEMALE_WHISPER=...  ELEVENLABS_VOICE_MALE_DEEP=...  (nazwa paczki wielkimi literami)
//   opcjonalnie: ELEVENLABS_MODEL=eleven_multilingual_v2 (domyślnie; dla „eleven_v3” szept dostaje znacznik [whispers])
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allSentences } from '../shared/announce.js';
import { VOICE_PACKS, PACK_KEYS } from '../shared/voice-packs.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'client/public/voice');
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? null : (process.argv[i + 1]?.startsWith('--') ? true : process.argv[i + 1] ?? true); };
const flag = (n) => process.argv.includes(`--${n}`);

const packs = (arg('pack') && arg('pack') !== true ? String(arg('pack')).split(',') : PACK_KEYS).filter((p) => VOICE_PACKS[p]);
const genders = arg('gender') && arg('gender') !== true ? [arg('gender')] : ['female', 'male'];
const format = arg('format') && arg('format') !== true ? arg('format') : 'mp3_44100_64';   // np. --format mp3_44100_32 (mniejsze pliki)
const model = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';
const isV3 = /v3/.test(model);
const key = process.env.ELEVENLABS_API_KEY;
const voiceFor = (gender, pack) => process.env[`ELEVENLABS_VOICE_${gender.toUpperCase()}_${pack.toUpperCase()}`] || process.env[`ELEVENLABS_VOICE_${gender.toUpperCase()}`];

const jobs = [];
for (const pack of packs) for (const gender of genders) {
  let list = allSentences(gender);
  if (arg('sentences') && arg('sentences') !== true) list = String(arg('sentences')).split('|').map((s) => s.trim()).filter(Boolean);   // tylko podane zdania (np. na próbę nowego głosu)
  else if (flag('sample')) list = list.slice(0, 3);
  jobs.push({ pack, gender, sentences: list, voice: voiceFor(gender, pack) });
}

if (flag('list')) {
  let total = 0;
  for (const j of jobs) { const chars = j.sentences.reduce((s, t) => s + t.length, 0); total += chars; console.log(`${j.pack}/${j.gender}: ${j.sentences.length} zdań, ${chars} znaków${j.voice ? '' : '  (brak voice_id w .env)'}`); }
  console.log(`RAZEM: ${total} znaków (≈ ${total} kredytów ElevenLabs; plan darmowy to 10 000 miesięcznie).`);
  process.exit(0);
}
if (!key) { console.error('Brak ELEVENLABS_API_KEY w .env — dopisz klucz i uruchom ponownie (podgląd bez klucza: --list).'); process.exit(1); }

let manifest = { model, packs: {} };
try { manifest = JSON.parse(await readFile(path.join(outDir, 'manifest.json'), 'utf8')); } catch { /* pierwszy raz */ }
manifest.packs ||= {};
const exists = (p) => access(p).then(() => true, () => false);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let made = 0, skipped = 0;
for (const j of jobs) {
  if (!j.voice) { console.warn(`POMIJAM ${j.pack}/${j.gender}: ustaw ELEVENLABS_VOICE_${j.gender.toUpperCase()} w .env`); continue; }
  const pack = VOICE_PACKS[j.pack];
  const dir = path.join(outDir, j.gender, j.pack);
  await mkdir(dir, { recursive: true });
  const map = (manifest.packs[j.pack] ||= {})[j.gender] ||= {};
  for (const text of j.sentences) {
    const spoken = isV3 && pack.whisper ? `[whispers] ${text}` : text;
    const id = createHash('sha1').update(JSON.stringify(format === 'mp3_44100_64' ? [spoken, j.voice, model, pack.settings] : [spoken, j.voice, model, pack.settings, format])).digest('hex').slice(0, 12);
    const rel = `${j.gender}/${j.pack}/${id}.mp3`;
    const file = path.join(outDir, rel);
    if (!flag('force') && await exists(file)) { map[text] = rel; skipped += 1; continue; }   // plik już jest (np. przerwany przebieg) — nie płacimy drugi raz
    const body = { text: spoken, model_id: model, voice_settings: pack.settings, ...(/v3|turbo|flash/.test(model) ? { language_code: 'pl' } : {}) };
    for (let attempt = 1; ; attempt += 1) {
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(j.voice)}?output_format=${format}`, {
        method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' }, body: JSON.stringify(body),
      });
      if (res.ok) { await writeFile(file, Buffer.from(await res.arrayBuffer())); map[text] = rel; made += 1; process.stdout.write('.'); break; }
      const msg = (await res.text()).slice(0, 300);
      if (res.status === 429 && attempt < 5) { await sleep(2000 * attempt); continue; }
      console.error(`\nBłąd ${res.status} dla ${j.pack}/${j.gender}: ${msg}`);
      await writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
      process.exit(1);
    }
    await sleep(150);
  }
  await writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));   // zapis po każdej paczce — można wznowić
  console.log(`\n${j.pack}/${j.gender}: gotowe`);
}
manifest.model = model;
await writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log(`\nNowych nagrań: ${made}, bez zmian: ${skipped}. Plik: client/public/voice/manifest.json`);
