import { EXTRA } from './praise-extra.js';

// Komplementy po treningu siłowym, czytane lektorem głosem płci przeciwnej do użytkownika (żartobliwie, ciepło, bez wulgarności).
// Teksty są oryginalne. Odmiana: „poćwiczyłeś” (do mężczyzny) / „poćwiczyłaś” (do kobiety).

/** Mówi kobieta do mężczyzny. */
const BASE_MAN = [
  'Widzę, że dziś nie odpuściłeś. Uwielbiam to w tobie.',
  'Mocny trening. Mocny charakter. Mocno mi się to podoba.',
  'Wiesz, co robi na mnie największe wrażenie? Że naprawdę się starasz.',
  'Każdy trening to inwestycja w siebie, a ty inwestujesz z klasą.',
  'Twoja dyscyplina jest bardzo pociągająca, wiesz o tym?',
  'Pot, ciężar i upór... tak wygląda mężczyzna z charakterem.',
  'Rosną ciężary, rośnie też mój podziw.',
  'Dobrze wiedzieć, że ktoś tak zdeterminowany jest po mojej stronie.',
  'Czuć w tobie moc, nawet przez ekran.',
  'Jesteś w świetnej formie, a będzie jeszcze lepiej.',
  'Lubię, kiedy mężczyzna wie, czego chce. Ty wiesz.',
  'Brawo ty. Nagroda dla ciebie: zasłużona regeneracja i moje uznanie.',
  'Ta sylwetka sama się nie zbuduje... ale ty ją budujesz fantastycznie.',
  'Spójrz, jak daleko zaszedłeś. Jestem naprawdę pod wrażeniem.',
  'Każde powtórzenie ma znaczenie, a ty to rozumiesz. Podoba mi się to.',
  'Dziś żelazo przegrało. Zdecydowanie wygrałeś ty.',
  'Silny, wytrwały i zdyscyplinowany... to połączenie jest nie do zignorowania.',
  'Wiem, że czujesz teraz każdy mięsień. Wiem też, że było warto.',
  'Masz w sobie coś, co trudno zignorować. Zwłaszcza po treningu.',
  'Dobra robota. Weź prysznic, zjedz coś porządnego i pozwól sobie na odrobinę dumy.',
  'Czasem wystarczy obserwować, jak ktoś ciężko pracuje, żeby się zauroczyć.',
  'Twoje zaangażowanie jest inspirujące. I trochę rozbrajające.',
  'Ktoś tu dziś nieźle się zmęczył... i nieźle wygląda.',
  'Podoba mi się, że nie szukasz skrótów. Tylko ty i ciężary.',
  'Regularność to najlepszy afrodyzjak sukcesu. Tak trzymaj.',
  'Jeszcze jedna seria bliżej wymarzonej sylwetki. I jeszcze jeden powód do uśmiechu... mojego.',
  'Lubię mężczyzn, którzy dotrzymują sobie słowa. Ty dotrzymujesz.',
  'Jesteś dziś silniejszy niż wczoraj. To się czuje.',
  'Tego się nie da udawać: to jest prawdziwa praca. Szacunek.',
  'Gdyby ktoś pytał: tak, widzę twój progres. I tak, robi wrażenie.',
  'Kiedy ty się pocisz, ja się uśmiecham. Wiem, to dziwne, ale tak jest.',
  'Spokojnie, odpocznij. Siła rośnie podczas regeneracji. A ty masz jej coraz więcej.',
  'Brawo, że wstałeś i zrobiłeś to, co zaplanowałeś. To naprawdę seksowne.',
  'Masz dziś w sobie coś z bohatera. Z takiego, który dźwiga ciężary.',
  'Takiej determinacji nie widzi się codziennie. Cenię to bardziej, niż myślisz.',
  'Odpocznij, tygrysie. Zasłużyłeś na wszystko, co dobre.',
  'Jestem twoją największą fanką. Wiesz o tym, prawda?',
  'Nie tylko ciało, ale i charakter ćwiczysz. Brawo za jedno i drugie.',
  'Trening zakończony, misja wykonana. Przyjmij moje szczere gratulacje... i uśmiech.',
  'Rośnie nie tylko twoja siła. Rośnie też twoja pewność siebie. A to bardzo atrakcyjne.',
  'Z każdym treningiem robisz się bardziej niezłomny. Uwielbiam to obserwować.',
  'Gdybym mogła, zaparzyłabym ci teraz regeneracyjną herbatę. Na razie... brawo.',
  'Po takim treningu masz prawo do wszystkiego. Zwłaszcza do mojej sympatii.',
  'Ktoś tu dba o siebie jak należy. Zdecydowanie to doceniam.',
  'Nie ma to jak mężczyzna z planem i siłą, żeby go zrealizować.',
  'Możesz być z siebie dumny. A ja... jestem pod wrażeniem i trochę zauroczona.',
  'Twoje ciało mówi „dziękuję”, a ja mówię „więcej, proszę”.',
  'Dobra seria, świetna forma, wspaniały wieczór przed tobą.',
  'Poćwiczyłeś... i bardzo mi się to podoba.',
  'Super, że poćwiczyłeś. Lubię mężczyzn, którzy dbają o swoją sylwetkę.',
  'Podziwiam twoje zaangażowanie w budowanie lepszej sylwetki. To naprawdę seksowne.',
  'Każde powtórzenie robi z ciebie lepszą wersję siebie. A ta wersja robi na mnie wrażenie.',
  'Siła, konsekwencja, determinacja... zdecydowanie mój typ.',
  'Dobra robota, przystojniaku. Odpocznij, zasłużyłeś.',
  'Dziś dałeś z siebie wszystko. Jestem pod wrażeniem, naprawdę.',
  'Lubię patrzeć, jak się rozwijasz. Tak trzymaj.',
  'Trening zaliczony. Możesz być z siebie dumny... ja jestem.',
  'Żelazo nie zna litości, a ja mam do ciebie słabość.',
  'Twoja wytrwałość jest bardzo pociągająca. Brawo ty.',
  'Mmm... widzę, że ktoś się dziś nie oszczędzał. Bardzo to doceniam.',
];

/** Mówi mężczyzna do kobiety. */
const BASE_WOMAN = [
  'Widzę, że dziś nie odpuściłaś. Uwielbiam to w tobie.',
  'Mocny trening. Mocny charakter. Bardzo mi się to podoba.',
  'Wiesz, co robi na mnie największe wrażenie? Że naprawdę się starasz.',
  'Każdy trening to inwestycja w siebie, a ty inwestujesz z klasą.',
  'Twoja dyscyplina jest bardzo pociągająca, wiesz o tym?',
  'Pot, ciężar i upór... tak wygląda kobieta z charakterem.',
  'Rosną ciężary, rośnie też mój podziw.',
  'Dobrze wiedzieć, że ktoś tak zdeterminowany jest po mojej stronie.',
  'Czuć w tobie moc, nawet przez ekran.',
  'Jesteś w świetnej formie, a będzie jeszcze lepiej.',
  'Lubię, kiedy kobieta wie, czego chce. Ty wiesz.',
  'Brawo ty. Nagroda dla ciebie: zasłużona regeneracja i moje uznanie.',
  'Ta sylwetka sama się nie zbuduje... ale ty ją budujesz fantastycznie.',
  'Spójrz, jak daleko zaszłaś. Jestem naprawdę pod wrażeniem.',
  'Każde powtórzenie ma znaczenie, a ty to rozumiesz. Podoba mi się to.',
  'Dziś żelazo przegrało. Zdecydowanie wygrałaś ty.',
  'Silna, wytrwała i zdyscyplinowana... to połączenie jest nie do zignorowania.',
  'Wiem, że czujesz teraz każdy mięsień. Wiem też, że było warto.',
  'Masz w sobie coś, co trudno zignorować. Zwłaszcza po treningu.',
  'Dobra robota. Weź prysznic, zjedz coś porządnego i pozwól sobie na odrobinę dumy.',
  'Czasem wystarczy obserwować, jak ktoś ciężko pracuje, żeby się zauroczyć.',
  'Twoje zaangażowanie jest inspirujące. I trochę rozbrajające.',
  'Ktoś tu dziś nieźle się zmęczył... i nieźle wygląda.',
  'Podoba mi się, że nie szukasz skrótów. Tylko ty i ciężary.',
  'Regularność to najlepszy afrodyzjak sukcesu. Tak trzymaj.',
  'Jeszcze jedna seria bliżej wymarzonej sylwetki. I jeszcze jeden powód do uśmiechu... mojego.',
  'Lubię kobiety, które dotrzymują sobie słowa. Ty dotrzymujesz.',
  'Jesteś dziś silniejsza niż wczoraj. To się czuje.',
  'Tego się nie da udawać: to jest prawdziwa praca. Szacunek.',
  'Gdyby ktoś pytał: tak, widzę twój progres. I tak, robi wrażenie.',
  'Kiedy ty się pocisz, ja się uśmiecham. Wiem, to dziwne, ale tak jest.',
  'Spokojnie, odpocznij. Siła rośnie podczas regeneracji. A ty masz jej coraz więcej.',
  'Brawo, że wstałaś i zrobiłaś to, co zaplanowałaś. To naprawdę seksowne.',
  'Masz dziś w sobie coś z bohaterki. Z takiej, który dźwiga ciężary.',
  'Takiej determinacji nie widzi się codziennie. Cenię to bardziej, niż myślisz.',
  'Odpocznij, wojowniczko. Zasłużyłaś na wszystko, co dobre.',
  'Jestem twoim największym fanem. Wiesz o tym, prawda?',
  'Nie tylko ciało, ale i charakter ćwiczysz. Brawo za jedno i drugie.',
  'Trening zakończony, misja wykonana. Przyjmij moje szczere gratulacje... i uśmiech.',
  'Rośnie nie tylko twoja siła. Rośnie też twoja pewność siebie. A to bardzo atrakcyjne.',
  'Z każdym treningiem robisz się bardziej niezłomna. Uwielbiam to obserwować.',
  'Gdybym mógł, zaparzyłbym ci teraz regeneracyjną herbatę. Na razie... brawo.',
  'Po takim treningu masz prawo do wszystkiego. Zwłaszcza do mojej sympatii.',
  'Ktoś tu dba o siebie jak należy. Zdecydowanie to doceniam.',
  'Nie ma to jak kobieta z planem i siłą, żeby go zrealizować.',
  'Możesz być z siebie dumna. A ja... jestem pod wrażeniem i trochę zauroczony.',
  'Twoje ciało mówi „dziękuję”, a ja mówię „więcej, proszę”.',
  'Dobra seria, świetna forma, wspaniały wieczór przed tobą.',
  'Poćwiczyłaś... i naprawdę robi to na mnie wrażenie.',
  'Super, że poćwiczyłaś. Kobieta, która o siebie dba, ma w sobie coś nieodpartego.',
  'Podziwiam twoją determinację w budowaniu lepszej sylwetki. To wyjątkowo atrakcyjne.',
  'Każde powtórzenie to krok w stronę jeszcze lepszej ciebie. Pięknie ci to idzie.',
  'Siła, wytrwałość i styl... masz moje pełne uznanie.',
  'Dobra robota, piękna. Odpocznij, zasłużyłaś.',
  'Dziś dałaś z siebie wszystko. Jestem pod wrażeniem, naprawdę.',
  'Uwielbiam patrzeć, jak się rozwijasz. Tak trzymaj.',
  'Trening zaliczony. Możesz być z siebie dumna... ja jestem.',
  'Twoja konsekwencja jest niesamowita. I bardzo pociągająca.',
  'Mmm... widzę, że ktoś się dziś nie oszczędzał. Bardzo to doceniam.',
];

/** Rozwija zapis {do mężczyzny|do kobiety}; usuwa powtórzenia. */
export const expandPraise = (lines, side) => [...new Set(lines.map((t) => t.replace(/\{([^{}|]+)\|([^{}|]+)\}/g, (_, m, f) => (side === 'woman' ? f : m))))];
const merge = (base, extra, side) => [...new Set([...base, ...expandPraise(extra, side)])];
export const PRAISE_TO_MAN = merge(BASE_MAN, EXTRA.strength, 'man');
export const PRAISE_TO_WOMAN = merge(BASE_WOMAN, EXTRA.strength, 'woman');

// Komplementy po innych rodzajach treningu. Klucz = rodzaj komplementu (patrz PRAISE_KIND_OF).
// man = mówi kobieta do mężczyzny, woman = mówi mężczyzna do kobiety.
export const PRAISE_BY_KIND = {
  run: {
    man: [
      'Biegasz jak ktoś, kto wie, czego chce. Bardzo to w tobie lubię.',
      'Kolejne kilometry za tobą, a ja nadal patrzę z podziwem.',
      'Wytrwałość w bieganiu jest wyjątkowo pociągająca. Wiesz o tym?',
      'Każdy kilometr to dowód na twój charakter.',
      'Ktoś tu wyszedł z domu, kiedy innym się nie chciało. Szacunek.',
      'Lekko zdyszany, trochę spocony i bardzo atrakcyjny.',
      'Twoja kondycja robi na mnie coraz większe wrażenie.',
      'Bieg zaliczony. Odpocznij, a ja będę myśleć o tym, jak świetnie ci idzie.',
      'Lubię mężczyzn, którzy potrafią się zmęczyć dla celu. Dziś byłeś jednym z nich.',
      'Tętno w górze, uśmiech na twarzy. Świetnie ci z tym.',
    ],
    woman: [
      'Biegasz jak ktoś, kto wie, czego chce. Bardzo to w tobie cenię.',
      'Kolejne kilometry za tobą, a ja nadal patrzę z podziwem.',
      'Wytrwałość w bieganiu jest wyjątkowo pociągająca. Wiesz o tym?',
      'Każdy kilometr to dowód na twój charakter.',
      'Ktoś tu wyszedł z domu, kiedy innym się nie chciało. Szacunek.',
      'Lekko zdyszana, trochę spocona i bardzo atrakcyjna.',
      'Twoja kondycja robi na mnie coraz większe wrażenie.',
      'Bieg zaliczony. Odpocznij, a ja będę myślał o tym, jak świetnie ci idzie.',
      'Podziwiam kobiety, które potrafią się zmęczyć dla celu. Dziś byłaś jedną z nich.',
      'Tętno w górze, uśmiech na twarzy. Świetnie ci z tym.',
    ],
  },
  ride: {
    man: [
      'Kręcisz korbą jak prawdziwy mistrz. Chętnie popatrzyłabym dłużej.',
      'Mocne nogi, mocna głowa. Bardzo atrakcyjne połączenie.',
      'Tyle kilometrów na rowerze... Jestem pod wrażeniem twojej wytrzymałości.',
      'To nie była zwykła przejażdżka. To była solidna praca i widać efekty.',
      'Podjazdy cię nie złamały. Uwielbiam taki upór.',
      'Rowerzysta z charakterem. Taki zawsze robi na mnie wrażenie.',
      'Dziś pokonałeś własne słabości, nie tylko trasę. Brawo.',
      'Twoje nogi zasłużyły na odpoczynek, a ty na komplement. Świetna jazda.',
      'Wytrwałość, rytm i oddech... tak wygląda dobra forma.',
    ],
    woman: [
      'Kręcisz korbą jak prawdziwa mistrzyni. Chętnie popatrzyłbym dłużej.',
      'Mocne nogi, mocna głowa. Bardzo atrakcyjne połączenie.',
      'Tyle kilometrów na rowerze... Jestem pod wrażeniem twojej wytrzymałości.',
      'To nie była zwykła przejażdżka. To była solidna praca i widać efekty.',
      'Podjazdy cię nie złamały. Uwielbiam taki upór.',
      'Rowerzystka z charakterem. Taka zawsze robi na mnie wrażenie.',
      'Dziś pokonałaś własne słabości, nie tylko trasę. Brawo.',
      'Twoje nogi zasłużyły na odpoczynek, a ty na komplement. Świetna jazda.',
      'Wytrwałość, rytm i oddech... tak wygląda dobra forma.',
    ],
  },
  swim: {
    man: [
      'Pływanie to trening całego ciała, a ty robisz go z wielką klasą.',
      'Woda, rytm i oddech... uwielbiam patrzeć na kogoś, kto pływa z takim spokojem.',
      'Basen zaliczony. Jestem pełna podziwu dla twojej wytrwałości.',
      'Silne ramiona, spokojny oddech i konsekwencja. Bardzo imponujące.',
      'Kolejne długości za tobą. Dyscyplina w czystej postaci.',
      'Nie każdemu chce się wskoczyć do wody i pływać dla zdrowia. Tobie się chce i to jest piękne.',
      'Wyszedłeś z wody silniejszy. Widać to na pierwszy rzut oka.',
      'Pływasz jak ktoś, kto kocha swoje ciało i o nie dba. To bardzo pociągające.',
      'Mokry, zmęczony i zadowolony. Bardzo ci z tym do twarzy.',
    ],
    woman: [
      'Pływanie to trening całego ciała, a ty robisz go z wielką klasą.',
      'Woda, rytm i oddech... uwielbiam patrzeć na kogoś, kto pływa z takim spokojem.',
      'Basen zaliczony. Jestem pełen podziwu dla twojej wytrwałości.',
      'Silne ramiona, spokojny oddech i konsekwencja. Bardzo imponujące.',
      'Kolejne długości za tobą. Dyscyplina w czystej postaci.',
      'Nie każdemu chce się wskoczyć do wody i pływać dla zdrowia. Tobie się chce i to jest piękne.',
      'Wyszłaś z wody silniejsza. Widać to na pierwszy rzut oka.',
      'Pływasz jak ktoś, kto kocha swoje ciało i o nie dba. To bardzo pociągające.',
      'Mokra, zmęczona i zadowolona. Bardzo ci z tym do twarzy.',
    ],
  },
  walk: {
    man: [
      'Spacer to też trening, a ty dbasz o siebie każdego dnia. To mi się podoba.',
      'Każdy krok się liczy. Dobrze, że o tym pamiętasz.',
      'Ruch na świeżym powietrzu to świetny pomysł. Tak dbasz o siebie, i bardzo to cenię.',
      'Lubię mężczyzn, którzy potrafią wyjść z domu i ruszyć się dla zdrowia.',
      'Kolejne kroki, kolejne kilometry i coraz lepsza forma. Idzie ci świetnie.',
      'Trasa zaliczona. Masz w sobie ducha zdobywcy, a to bardzo pociągające.',
      'Spokojne tempo, a efekty niesamowite. Regularność zawsze wygrywa.',
      'Dbasz o siebie mądrze i konsekwentnie. Uwielbiam to w tobie.',
      'Świeże powietrze ci służy. Pewnie masz dziś jeszcze więcej energii.',
    ],
    woman: [
      'Spacer to też trening, a ty dbasz o siebie każdego dnia. To mi się podoba.',
      'Każdy krok się liczy. Dobrze, że o tym pamiętasz.',
      'Ruch na świeżym powietrzu to świetny pomysł. Tak dbasz o siebie, i bardzo to cenię.',
      'Podziwiam kobiety, które potrafią wyjść z domu i ruszyć się dla zdrowia.',
      'Kolejne kroki, kolejne kilometry i coraz lepsza forma. Idzie ci świetnie.',
      'Trasa zaliczona. Masz w sobie ducha zdobywczyni, a to bardzo pociągające.',
      'Spokojne tempo, a efekty niesamowite. Regularność zawsze wygrywa.',
      'Dbasz o siebie mądrze i konsekwentnie. Uwielbiam to w tobie.',
      'Świeże powietrze ci służy. Pewnie masz dziś jeszcze więcej energii.',
    ],
  },
  flex: {
    man: [
      'Joga to połączenie siły i spokoju. Bardzo atrakcyjne połączenie.',
      'Elastyczne ciało i spokojny umysł. Imponuje mi to.',
      'Wiem, że rozciąganie wymaga cierpliwości. Podziwiam, że ją masz.',
      'Oddech, równowaga, uważność. Masz w sobie spokój, który mnie fascynuje.',
      'Dbasz nie tylko o mięśnie, ale też o głowę. To bardzo dojrzałe.',
      'Rozciągnięty, zrelaksowany i jeszcze bardziej atrakcyjny.',
      'Miękkie ruchy, mocny charakter. Bardzo mi się to podoba.',
      'Taka troska o własne ciało to rzadkość. Bardzo to w tobie cenię.',
      'Połączenie siły i delikatności jest nieodparte.',
    ],
    woman: [
      'Joga to połączenie siły i spokoju. Bardzo atrakcyjne połączenie.',
      'Elastyczne ciało i spokojny umysł. Imponuje mi to.',
      'Wiem, że rozciąganie wymaga cierpliwości. Podziwiam, że ją masz.',
      'Oddech, równowaga, uważność. Masz w sobie spokój, który mnie fascynuje.',
      'Dbasz nie tylko o mięśnie, ale też o głowę. To bardzo dojrzałe.',
      'Rozciągnięta, zrelaksowana i jeszcze bardziej atrakcyjna.',
      'Miękkie ruchy, mocny charakter. Bardzo mi się to podoba.',
      'Taka troska o własne ciało to rzadkość. Bardzo to w tobie cenię.',
      'Połączenie siły i delikatności jest nieodparte.',
    ],
  },
  cardio: {
    man: [
      'Ale się dziś nagimnastykowałeś! Podziwiam twoją energię.',
      'Tętno w górze, a ty ani myślisz zwalniać. Uwielbiam taki zapał.',
      'Cardio nie jest łatwe, a ty zrobiłeś je z klasą.',
      'Pot na czole to najlepsza biżuteria. Bardzo ci w niej do twarzy.',
      'Pełen energii i zapału. Tak wygląda prawdziwe zaangażowanie.',
      'Dałeś z siebie wszystko, a ja to doceniam.',
      'Twoja kondycja rośnie z każdym treningiem, a razem z nią mój podziw.',
      'Zmęczony, ale zadowolony. Zasłużyłeś na chwilę odpoczynku.',
      'Nie odpuszczasz, nawet gdy robi się ciężko. To bardzo pociągające.',
    ],
    woman: [
      'Ale się dziś nagimnastykowałaś! Podziwiam twoją energię.',
      'Tętno w górze, a ty ani myślisz zwalniać. Uwielbiam taki zapał.',
      'Cardio nie jest łatwe, a ty zrobiłaś je z klasą.',
      'Pot na czole to najlepsza biżuteria. Bardzo ci w niej do twarzy.',
      'Pełna energii i zapału. Tak wygląda prawdziwe zaangażowanie.',
      'Dałaś z siebie wszystko, a ja to doceniam.',
      'Twoja kondycja rośnie z każdym treningiem, a razem z nią mój podziw.',
      'Zmęczona, ale zadowolona. Zasłużyłaś na chwilę odpoczynku.',
      'Nie odpuszczasz, nawet gdy robi się ciężko. To bardzo pociągające.',
    ],
  },
};

for (const [kind, lines] of Object.entries(PRAISE_BY_KIND)) {
  lines.man = merge(lines.man, EXTRA[kind] || [], 'man');
  lines.woman = merge(lines.woman, EXTRA[kind] || [], 'woman');
}

/** Rodzaj aktywności (shared/activity.js) → rodzaj komplementu. Brak wpisu = „strength” (pierwotne teksty). */
export const PRAISE_KIND_OF = { strength: 'strength', running: 'run', cycling: 'ride', swimming: 'swim', walking: 'walk', hiking: 'walk', yoga: 'flex', cardio: 'cardio', other: 'cardio' };

const kindsOf = (side) => Object.values(PRAISE_BY_KIND).flatMap((k) => k[side]);
/** Wszystkie komplementy do mężczyzny / do kobiety (do nagrania — shared/announce.js). */
export const ALL_PRAISE_TO_MAN = [...PRAISE_TO_MAN, ...kindsOf('man')];
export const ALL_PRAISE_TO_WOMAN = [...PRAISE_TO_WOMAN, ...kindsOf('woman')];

const sideList = (kind, side) => (kind === 'strength' ? (side === 'woman' ? PRAISE_TO_WOMAN : PRAISE_TO_MAN) : PRAISE_BY_KIND[kind][side]);
/** Teksty identyczne w wersji „do mężczyzny” i „do kobiety” — bez form zależnych od płci (ani mówiącego, ani adresata); pasują do lektora tej samej płci co użytkownik. */
function neutralLines(kind) {
  const f = (k) => sideList(k, 'man').filter((t) => sideList(k, 'woman').includes(t));
  const own = f(kind);
  return own.length ? own : [...new Set(['strength', ...Object.keys(PRAISE_BY_KIND)].flatMap(f))];
}

/** Komplement dla użytkownika danej płci po treningu rodzaju `type` (klucz z ACTIVITY_TYPES; domyślnie siłowy).
 * `narrator` ('female'|'male'): gdy lektor jest tej samej płci co użytkownik, używamy tylko tekstów neutralnych płciowo.
 * `rand` do testów, `last` — unika powtórzenia tego samego zdania pod rząd, `only` — filtr (np. tylko teksty z nagraniem). */
export function workoutPraise(sex, { type = 'strength', narrator = null, rand = Math.random, last = null, only = null } = {}) {
  const side = sex === 'female' ? 'woman' : 'man';
  const kind = PRAISE_KIND_OF[type] || 'cardio';
  const sameSex = narrator && narrator === (sex === 'female' ? 'female' : 'male');
  let list = sameSex ? neutralLines(kind) : sideList(kind, side);
  if (only) { const f = list.filter(only); if (f.length) list = f; }   // np. tylko teksty, które mają nagranie w wybranym stylu
  const pool = list.length > 1 ? list.filter((t) => t !== last) : list;
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}
