// Precyzyjny dobór stacji Radio Browser do gatunku. Samo `tag=jazz` zwraca każdą stację, która ma „jazz” wśród kilkudziesięciu
// tagów (świąteczne, newsowe, regionalne…), więc po pobraniu filtrujemy lokalnie:
//  1. stacja musi mieć szukany tag jako CAŁY tag (nie fragment, np. „k-pop” ≠ „pop”),
//  2. musi być „skupiona”: niewiele tagów i co najwyżej jeden tag innego gatunku aplikacji,
//  3. odrzucamy znaczniki niezwiązane z gatunkiem (święta, wiadomości, religia, muzyka arabska/orientalna itp.),
//  4. kolejność: najpierw stacje, w których szukany gatunek jest „czysty”, potem głosy społeczności.

/** Tagi akceptowane jako dany gatunek (cały tag). Klucze = klucze z genres.js. */
export const GENRE_TAGS = {
  pop: ['pop', 'pop music', 'top 40', 'hits'],
  rock: ['rock', 'classic rock', 'hard rock', 'alternative rock'],
  hiphop: ['hip hop', 'hiphop', 'hip-hop', 'rap'],
  electronic: ['electronic', 'electronica', 'electro', 'techno', 'house'],
  dance: ['dance', 'edm', 'club', 'eurodance'],
  lofi: ['lofi', 'lo-fi', 'chillhop', 'chill', 'chillout'],
  metal: ['metal', 'heavy metal', 'death metal', 'black metal'],
  jazz: ['jazz', 'smooth jazz', 'classic jazz', 'jazz music', 'swing', 'bebop'],
  classical: ['classical', 'classical music', 'klassik', 'baroque', 'orchestral', 'opera'],
  reggae: ['reggae', 'roots reggae', 'dancehall', 'ska'],
  latino: ['latin', 'latino', 'salsa', 'bachata', 'reggaeton', 'latin pop', 'merengue'],
  indie: ['indie', 'indie rock', 'indie pop', 'alternative'],
};

/** Tagi, które w tle muzyki „do ćwiczeń” są niepożądane niezależnie od gatunku. */
export const BAD_TAGS = new Set([
  'christmas', 'xmas', 'holiday', 'holidays', 'weihnachten', 'noël', 'navidad', 'carols', 'advent',
  'news', 'talk', 'talk radio', 'sports', 'sport', 'podcast', 'religion', 'religious', 'gospel', 'christian', 'quran', 'islamic', 'islam', 'bible',
  'arabic', 'arab', 'arabic music', 'oriental', 'middle east', 'maqam', 'mizrahi', 'khaleeji', 'bollywood', 'bhangra',
  'kids', 'children', 'audiobook', 'comedy',
]);
const BAD_LANGUAGES = ['arabic', 'persian', 'farsi', 'pashto', 'dari', 'kurdish', 'urdu'];
// Kraje arabskie + Iran/Afganistan: tagi „classical”, „pop” itd. oznaczają tam lokalną muzykę (np. klasyczną arabską), a nie
// zachodni gatunek. Zostawiamy stację tylko, gdy deklaruje język angielski (np. międzynarodowe stacje z Dubaju).
const REGION_EXCLUDE = new Set(['DZ', 'EG', 'MA', 'TN', 'LY', 'SD', 'SA', 'AE', 'QA', 'KW', 'BH', 'OM', 'YE', 'IQ', 'JO', 'LB', 'SY', 'PS', 'MR', 'IR', 'AF']);

const MAX_TAGS = 10;     // stacja „wszystko-grająca” ma dziesiątki tagów
const MAX_OTHER = 1;     // tyle innych gatunków aplikacji dopuszczamy obok szukanego

const tagsOf = (s) => String(s.tags || '').toLowerCase().split(',').map((t) => t.trim()).filter(Boolean);
const OTHER_KEYS = Object.keys(GENRE_TAGS);
const wholeSet = (key) => new Set(GENRE_TAGS[key]);

/**
 * Zwraca stacje pasujące do gatunku, od najlepszych. `genre` — klucz z genres.js.
 * Gdy po filtrze zostaje za mało stacji (< minKeep), poluzowuje tylko limit liczby tagów — nigdy listy odrzuconych znaczników.
 */
export function pickStations(list, genre, { limit = 60, minKeep = 8 } = {}) {
  const want = wholeSet(genre);
  if (!want.size) return list.slice(0, limit);
  const others = OTHER_KEYS.filter((k) => k !== genre).map((k) => wholeSet(k));

  const scored = [];
  for (const s of list) {
    const tags = tagsOf(s);
    if (!tags.some((t) => want.has(t))) continue;
    if (tags.some((t) => BAD_TAGS.has(t))) continue;
    const lang = String(s.language || '').toLowerCase();
    if (BAD_LANGUAGES.some((l) => lang.includes(l))) continue;
    if (REGION_EXCLUDE.has(String(s.countrycode || '').toUpperCase()) && !lang.includes('english')) continue;
    if (/[؀-ۿ]/.test(s.name || '')) continue; // nazwa w alfabecie arabskim/perskim
    const otherHits = others.filter((set) => tags.some((t) => set.has(t) && !want.has(t))).length;
    scored.push({ s, n: tags.length, otherHits, votes: Number(s.votes) || 0 });
  }
  const strict = scored.filter((x) => x.n <= MAX_TAGS && x.otherHits <= MAX_OTHER);
  const pool = strict.length >= minKeep ? strict : scored.filter((x) => x.otherHits <= MAX_OTHER + 1);
  pool.sort((a, b) => (a.otherHits - b.otherHits) || (a.n - b.n) || (b.votes - a.votes));
  // „Czyste” stacje (0 innych gatunków) idą pierwsze, ale w obrębie grup kolejność jest po popularności, żeby nie grać zawsze tego samego.
  return pool.slice(0, limit).map((x) => x.s);
}
