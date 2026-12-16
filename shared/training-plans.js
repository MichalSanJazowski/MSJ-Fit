// Plany treningowe (bieganie + siłownia). Dane statyczne — widok „Plany” tylko je wyświetla.
// Plany mają charakter ogólny i orientacyjny; nie zastępują porady trenera ani lekarza.

export const PLAN_DISCLAIMER = 'Plany są ogólne i orientacyjne. Przed rozpoczęciem treningów skonsultuj się z lekarzem, zwłaszcza jeśli długo nie ćwiczyłeś(-aś) lub masz choroby przewlekłe. Przerwij trening przy bólu w klatce piersiowej, zawrotach głowy lub ostrym bólu stawów.';

export const LEVELS = { beginner: 'Początkujący', intermediate: 'Średnio zaawansowany', advanced: 'Zaawansowany' };
export const KINDS = { run: 'Bieganie', gym: 'Siłownia' };
export const GOALS = { run: 'Bieganie', strength: 'Siła', mass: 'Masa mięśniowa' };

const w = (week, focus, sessions) => ({ week, focus, sessions });

// ——— Bieganie ———
const RUN_5K_START = {
  id: 'run-5k-start', kind: 'run', goal: 'run', level: 'beginner',
  title: 'Od zera do 5 km', subtitle: 'Marszobieg, który prowadzi do 30 minut ciągłego biegu',
  weeks: 8, perWeek: 3,
  summary: 'Dla osób, które zaczynają biegać lub wracają po przerwie. Odcinki biegu stopniowo się wydłużają, a marsz je przeplata. Każdy trening: 5 min szybkiego marszu na rozgrzewkę, część główna, 5 min marszu na wychłodzenie.',
  requirements: 'Brak. Wystarczy zdolność do 30 minut szybkiego marszu.',
  tips: [
    'Biegnij w tempie, w którym możesz swobodnie rozmawiać. Jeśli brakuje Ci tchu, zwolnij.',
    'Rób przerwę dzień między treningami (np. pon / śr / sob). Mięśnie i ścięgna adaptują się właśnie w dni odpoczynku.',
    'Gdy tydzień był za trudny, powtórz go. To nie porażka, tylko rozsądek.',
    'Dobre buty biegowe to jedyny istotny wydatek. Najlepiej dobrać je w sklepie z analizą kroku.',
  ],
  plan: [
    w(1, 'Pierwszy kontakt', ['8 × (1 min bieg + 2 min marsz)', '8 × (1 min bieg + 2 min marsz)', '8 × (1 min bieg + 90 s marsz)']),
    w(2, 'Dłuższe odcinki', ['6 × (2 min bieg + 2 min marsz)', '6 × (2 min bieg + 2 min marsz)', '6 × (2 min bieg + 90 s marsz)']),
    w(3, 'Trzy minuty', ['5 × (3 min bieg + 2 min marsz)', '5 × (3 min bieg + 2 min marsz)', '5 × (3 min bieg + 90 s marsz)']),
    w(4, 'Pięć minut', ['4 × (5 min bieg + 2 min marsz)', '4 × (5 min bieg + 2 min marsz)', '3 × (7 min bieg + 2 min marsz)']),
    w(5, 'Połowa drogi', ['3 × (8 min bieg + 2 min marsz)', '3 × (8 min bieg + 90 s marsz)', '2 × (12 min bieg + 2 min marsz)']),
    w(6, 'Długie odcinki', ['2 × (12 min bieg + 2 min marsz)', '2 × (15 min bieg + 2 min marsz)', '20 min ciągłego biegu']),
    w(7, 'Ciągły bieg', ['22 min ciągłego biegu', '25 min ciągłego biegu', '25 min ciągłego biegu']),
    w(8, 'Meta: 5 km', ['25 min ciągłego biegu', '28 min ciągłego biegu', 'Bieg próbny: 5 km w swoim tempie, bez presji na czas']),
  ],
};

const RUN_5K_FAST = {
  id: 'run-5k-fast', kind: 'run', goal: 'run', level: 'intermediate',
  title: '5 km szybciej', subtitle: 'Interwały, tempo progowe i długi bieg — 6 tygodni do życiówki',
  weeks: 6, perWeek: 3,
  summary: 'Dla osób, które przebiegną 5 km i chcą skrócić czas. W tygodniu: interwały (szybkie odcinki), bieg tempowy (komfortowo ciężki) i spokojny długi bieg. Przed każdym treningiem jakościowym rozgrzewka 10–15 min truchtu i kilka przebieżek.',
  requirements: 'Komfortowe bieganie przez 30 minut, 2–3 treningi tygodniowo od co najmniej miesiąca.',
  tips: [
    'Interwały biegnij w tempie około 5 km (lub minimalnie szybciej). Odcinki powinny być powtarzalne, nie coraz wolniejsze.',
    'Tempo „komfortowo ciężkie” to takie, w którym potrafisz powiedzieć pojedyncze słowa, ale nie całe zdania.',
    'Długi bieg ma być naprawdę spokojny. To baza, która pozwala utrzymać szybkie tempo na ostatnim kilometrze.',
    'Tydzień 4 jest lżejszy celowo — organizm w tym czasie „wchłania” trening.',
  ],
  plan: [
    w(1, 'Bazowy', ['Interwały: 6 × 400 m (przerwa 90 s truchtu)', 'Tempo: 20 min w tempie progowym', 'Długi spokojny: 6 km']),
    w(2, 'Dłuższe odcinki', ['Interwały: 5 × 600 m (przerwa 2 min truchtu)', 'Tempo: 2 × 10 min (przerwa 2 min truchtu)', 'Długi spokojny: 7 km']),
    w(3, 'Szczyt objętości', ['Interwały: 4 × 800 m (przerwa 2 min truchtu)', 'Tempo: 25 min w tempie progowym', 'Długi spokojny: 8 km']),
    w(4, 'Lżejszy tydzień', ['Interwały: 5 × 400 m (przerwa 90 s truchtu)', 'Tempo: 15 min w tempie progowym', 'Długi spokojny: 5 km']),
    w(5, 'Jakość', ['Interwały: 5 × 800 m (przerwa 2 min truchtu)', 'Tempo: 3 × 8 min (przerwa 90 s truchtu)', 'Długi spokojny: 8 km']),
    w(6, 'Zbijanie formy i start', ['Interwały: 4 × 400 m w tempie startowym (przerwa 90 s)', 'Spokojny bieg 4 km + 4 przebieżki po 80 m', 'Start: 5 km na maksimum']),
  ],
};

const RUN_10K = {
  id: 'run-10k', kind: 'run', goal: 'run', level: 'intermediate',
  title: '10 km w 8 tygodni', subtitle: 'Od 5 km do pewnego startu na dychę',
  weeks: 8, perWeek: 3,
  summary: 'Trzy treningi tygodniowo: spokojny, jakościowy (tempo lub interwały) i długi bieg, który z tygodnia na tydzień dochodzi do 10 km. Co czwarty tydzień objętość spada, żeby organizm się zregenerował.',
  requirements: 'Swobodne przebiegnięcie 5 km (ok. 30–35 min).',
  tips: [
    'Spokojne biegi są naprawdę spokojne: tempo, w którym prowadzisz rozmowę. Szybkość buduje się na treningach jakościowych.',
    'Nie zwiększaj objętości więcej niż o ok. 10% tygodniowo, nawet gdy czujesz się świetnie.',
    'Przed startem śpij dobrze dwie noce wcześniej (ostatnia noc bywa niespokojna) i nie testuj nowych butów ani żeli w dniu zawodów.',
  ],
  plan: [
    w(1, 'Budowanie bazy', ['Spokojny: 5 km', 'Jakość: 4 × 4 min tempem 10 km (przerwa 2 min truchtu)', 'Długi: 6 km']),
    w(2, 'Rozwój', ['Spokojny: 5 km', 'Jakość: 5 × 3 min szybciej (przerwa 2 min)', 'Długi: 7 km']),
    w(3, 'Tempo', ['Spokojny: 6 km', 'Jakość: 3 × 8 min tempem progowym (przerwa 2 min)', 'Długi: 8 km']),
    w(4, 'Rozładowanie', ['Spokojny: 5 km', 'Jakość: 6 × 2 min szybciej (przerwa 90 s)', 'Długi: 6 km']),
    w(5, 'Wydłużanie', ['Spokojny: 6 km', 'Jakość: 4 × 6 min tempem progowym (przerwa 2 min)', 'Długi: 9 km']),
    w(6, 'Szczyt', ['Spokojny: 7 km', 'Jakość: 3 × 10 min tempem progowym (przerwa 2 min)', 'Długi: 10 km, spokojnie']),
    w(7, 'Ostatnia jakość', ['Spokojny: 6 km', 'Jakość: 5 × 4 min tempem startowym (przerwa 2 min)', 'Długi: 8 km']),
    w(8, 'Zbijanie formy i start', ['Spokojny: 5 km', 'Jakość: 3 × 1 km tempem startowym (przerwa 2 min) + 15 min truchtu', 'Start: 10 km']),
  ],
};

const longRun = (km) => `Długi: ${km} km spokojnie`;
const RUN_HALF = {
  id: 'run-half', kind: 'run', goal: 'run', level: 'advanced',
  title: 'Półmaraton w 12 tygodni', subtitle: 'Cztery treningi tygodniowo, długi bieg do 19 km',
  weeks: 12, perWeek: 4,
  summary: 'Plan na pierwszy lub kolejny półmaraton (21,1 km). Cztery treningi: dwa spokojne, jeden jakościowy i długi bieg, który buduje wytrzymałość. Ostatnie dwa tygodnie to stopniowe zmniejszanie obciążeń (tapering).',
  requirements: 'Regularne bieganie od kilku miesięcy, dystans 10 km w dobrej formie, 3 treningi tygodniowo.',
  tips: [
    'Długie biegi trenuj z tym, co zjesz na starcie: napój, żele, ubranie.',
    'Co 3–4 tygodnie wypada tydzień lżejszy. Nie „nadrabiaj” go, bo właśnie w nim organizm się wzmacnia.',
    'Na starcie ruszaj wolniej, niż Ci się wydaje (pierwsze 3 km). Ostatnie kilometry będą wtedy należały do Ciebie.',
    'Jeśli opuścisz treningi przez chorobę, nie próbuj nadrabiać. Wróć do planu w miejscu, w którym jesteś, albo cofnij się o tydzień.',
  ],
  plan: [
    w(1, 'Start', ['Spokojny: 6 km', 'Jakość: 5 × 1 min szybciej (przerwa 90 s) w 6 km', 'Spokojny: 5 km', longRun(8)]),
    w(2, 'Rozwój', ['Spokojny: 6 km', 'Jakość: tempo 20 min (progowe)', 'Spokojny: 5 km', longRun(10)]),
    w(3, 'Objętość', ['Spokojny: 7 km', 'Jakość: 6 × 800 m (przerwa 2 min truchtu)', 'Spokojny: 6 km', longRun(12)]),
    w(4, 'Lżejszy tydzień', ['Spokojny: 5 km', 'Jakość: tempo 15 min', 'Spokojny: 5 km', longRun(9)]),
    w(5, 'Wydłużanie', ['Spokojny: 7 km', 'Jakość: 3 × 10 min tempem progowym (przerwa 2 min)', 'Spokojny: 6 km', longRun(14)]),
    w(6, 'Szczyt jakości', ['Spokojny: 7 km', 'Jakość: 5 × 1 km tempem 10 km (przerwa 2 min)', 'Spokojny: 6 km', longRun(15)]),
    w(7, 'Wytrzymałość', ['Spokojny: 8 km', 'Jakość: tempo 30 min', 'Spokojny: 6 km', longRun(16)]),
    w(8, 'Lżejszy tydzień', ['Spokojny: 6 km', 'Jakość: 5 × 600 m (przerwa 90 s)', 'Spokojny: 5 km', longRun(12)]),
    w(9, 'Szczyt objętości', ['Spokojny: 8 km', 'Jakość: 2 × 15 min tempem półmaratonu (przerwa 3 min)', 'Spokojny: 6 km', longRun(18)]),
    w(10, 'Ostatni długi', ['Spokojny: 7 km', 'Jakość: 4 × 1 km tempem 10 km (przerwa 2 min)', 'Spokojny: 6 km', longRun(19)]),
    w(11, 'Tapering I', ['Spokojny: 6 km', 'Jakość: tempo 20 min', 'Spokojny: 5 km', longRun(12)]),
    w(12, 'Tapering II i start', ['Spokojny: 5 km + 4 przebieżki', 'Jakość: 3 × 1 km tempem półmaratonu', 'Wolne lub 20 min truchtu', 'Start: półmaraton (21,1 km)']),
  ],
};

// ——— Siłownia ———
const ex = (name, sets, reps, rest, note) => ({ name, sets, reps, rest, ...(note ? { note } : {}) });

const GYM_FULLBODY = {
  id: 'gym-fullbody-start', kind: 'gym', goal: 'strength', level: 'beginner',
  title: 'Full Body 3× w tygodniu', subtitle: 'Bezpieczny start: technika i baza siłowa',
  weeks: 8, perWeek: 3,
  schedule: 'Pon A · Śr B · Pt A, w kolejnym tygodniu: B · A · B',
  summary: 'Trzy treningi całego ciała tygodniowo, na zmianę A i B. Podstawowe ćwiczenia wielostawowe, umiarkowana liczba serii i dużo miejsca na naukę techniki.',
  requirements: 'Brak. Pierwszy tydzień wykonaj z lekkimi ciężarami (technika ważniejsza niż kilogramy).',
  progression: [
    'Podwójna progresja: gdy w każdej serii wykonasz górną granicę powtórzeń, zwiększ ciężar o 2,5 kg (góra ciała) lub 5 kg (nogi).',
    'Zostaw 2 powtórzenia „w zapasie” (ciężar jest wymagający, ale technika nie siada).',
    'Co 8 tygodni zrób tydzień lżejszy (60–70% ciężarów) i zacznij nowy cykl.',
  ],
  tips: [
    'Rozgrzewka: 5–8 min lekkiego cardio + 2 serie rozgrzewkowe pierwszego ćwiczenia (50% i 75% ciężaru roboczego).',
    'Prowadź dziennik treningowy: zapisuj ciężar i powtórzenia. To najprostszy sposób na progres.',
    'Białko: ok. 1,6–2,2 g na kg masy ciała dziennie wspiera regenerację i budowę mięśni.',
  ],
  days: [
    { name: 'Trening A', exercises: [
      ex('Przysiad ze sztangą lub goblet', 3, '8–10', '2 min'),
      ex('Wyciskanie sztangi leżąc', 3, '8–10', '2 min'),
      ex('Wiosłowanie sztangą w opadzie', 3, '8–10', '90 s'),
      ex('Wykroki z hantlami', 2, '10 / nogę', '90 s'),
      ex('Plank', 3, '30–45 s', '60 s'),
    ] },
    { name: 'Trening B', exercises: [
      ex('Martwy ciąg rumuński', 3, '8–10', '2 min'),
      ex('Wyciskanie nad głowę (OHP)', 3, '8–10', '2 min'),
      ex('Ściąganie drążka górnego lub podciąganie', 3, '8–12', '90 s'),
      ex('Wypychanie nóg na suwnicy', 2, '12', '90 s'),
      ex('Unoszenie nóg w zwisie lub na ławce', 3, '10–12', '60 s'),
    ] },
  ],
};

const GYM_STRENGTH_5X5 = {
  id: 'gym-strength-5x5', kind: 'gym', goal: 'strength', level: 'beginner',
  title: 'Siła 5×5', subtitle: 'Liniowy progres na ćwiczeniach z wolnym ciężarem',
  weeks: 12, perWeek: 3,
  schedule: 'Pon A · Śr B · Pt A, w kolejnym tygodniu: B · A · B',
  summary: 'Klasyczny plan siłowy: mało ćwiczeń, ciężkie serie po 5 powtórzeń i stały progres obciążenia z treningu na trening. Najlepszy dla osób, które mają za sobą 2–3 miesiące nauki podstaw.',
  requirements: 'Opanowana technika przysiadu, wyciskania i martwego ciągu (np. po planie Full Body).',
  progression: [
    'Po każdym udanym treningu dodaj 2,5 kg do wyciskania, wiosłowania i OHP oraz 5 kg do przysiadu. Martwy ciąg: +5 kg.',
    'Jeśli nie uda się zrobić 5×5, powtórz ten sam ciężar na kolejnym treningu. Po 3 porażkach z rzędu zmniejsz ciężar o 10% i buduj od nowa.',
    'Przysiad jest na każdym treningu, więc to on najszybciej „dochodzi do ściany”. To normalne.',
  ],
  tips: [
    'Odpoczywaj 3–5 minut między seriami ciężkich ćwiczeń. To plan siłowy, nie metaboliczny.',
    'Jedz w niewielkiej nadwyżce kalorycznej lub na poziomie utrzymania. Siła rośnie wolniej na dużym deficycie.',
    'Śpij 7–9 godzin. Regeneracja jest tu równie ważna jak trening.',
  ],
  days: [
    { name: 'Trening A', exercises: [
      ex('Przysiad ze sztangą', 5, 5, '3–5 min'),
      ex('Wyciskanie sztangi leżąc', 5, 5, '3 min'),
      ex('Wiosłowanie sztangą w opadzie', 5, 5, '3 min'),
    ] },
    { name: 'Trening B', exercises: [
      ex('Przysiad ze sztangą', 5, 5, '3–5 min'),
      ex('Wyciskanie nad głowę (OHP)', 5, 5, '3 min'),
      ex('Martwy ciąg', 1, 5, '5 min', 'Jedna ciężka seria po 5 powtórzeń'),
    ] },
  ],
};

const GYM_STRENGTH_UL = {
  id: 'gym-strength-ul', kind: 'gym', goal: 'strength', level: 'intermediate',
  title: 'Siła: Góra / Dół 4×', subtitle: 'Cztery dni, ciężkie wielostawowe + praca uzupełniająca',
  weeks: 10, perWeek: 4,
  schedule: 'Pon: Dół (ciężki) · Wt: Góra (ciężka) · Czw: Dół (wariant) · Pt: Góra (wariant)',
  summary: 'Dla osób po fazie liniowego progresu. Dwa dni na górę i dwa na dół ciała: dzień ciężki (4–6 powtórzeń) i dzień wariantowy (6–8), z ćwiczeniami uzupełniającymi, które wzmacniają słabsze punkty.',
  requirements: 'Staż 6+ miesięcy i znajomość techniki podstawowych bojów.',
  progression: [
    'Ćwiczenia główne: pracuj w zakresie RPE 7–8 (zostaw 2–3 powtórzenia w zapasie). Gdy wszystkie serie wchodzą lekko, dodaj 2,5 kg.',
    'Ćwiczenia uzupełniające: podwójna progresja (górna granica powtórzeń → +2,5 kg).',
    'Co 5. tydzień: lżejszy tydzień (ciężary −10%, mniej serii).',
  ],
  tips: [
    'RPE 8 oznacza, że zostały Ci ok. 2 powtórzenia do upadku. Nie trenuj każdej serii „do odcięcia”.',
    'Tydzień lekki to nie strata czasu. Po nim zwykle bije się rekordy.',
  ],
  days: [
    { name: 'Dół (ciężki)', exercises: [
      ex('Przysiad ze sztangą', 4, '4–6', '3 min'),
      ex('Martwy ciąg rumuński', 3, '6–8', '2 min'),
      ex('Wypychanie nóg na suwnicy', 3, '8–10', '2 min'),
      ex('Uginanie nóg leżąc', 3, '10–12', '90 s'),
      ex('Wspięcia na palce', 4, '10–15', '60 s'),
    ] },
    { name: 'Góra (ciężka)', exercises: [
      ex('Wyciskanie sztangi leżąc', 4, '4–6', '3 min'),
      ex('Wiosłowanie sztangą w opadzie', 4, '5–8', '2 min'),
      ex('Wyciskanie nad głowę (OHP)', 3, '6–8', '2 min'),
      ex('Podciąganie nachwytem', 3, 'max', '2 min', 'Z obciążeniem, gdy 10+ powtórzeń'),
      ex('Francuskie wyciskanie / prostowanie ramion', 3, '8–12', '90 s'),
    ] },
    { name: 'Dół (wariant)', exercises: [
      ex('Martwy ciąg', 3, '3–5', '3–4 min'),
      ex('Przysiad przedni', 3, '6–8', '2 min'),
      ex('Wykroki bułgarskie', 3, '8–10 / nogę', '90 s'),
      ex('Hip thrust', 3, '8–12', '90 s'),
      ex('Plank z obciążeniem', 3, '30–45 s', '60 s'),
    ] },
    { name: 'Góra (wariant)', exercises: [
      ex('Wyciskanie skośne hantlami', 4, '6–8', '2 min'),
      ex('Ściąganie drążka górnego', 4, '8–10', '90 s'),
      ex('Wyciskanie żołnierskie hantlami', 3, '8–10', '90 s'),
      ex('Wiosłowanie hantlą', 3, '8–10 / rękę', '90 s'),
      ex('Uginanie ramion ze sztangą', 3, '8–12', '60 s'),
    ] },
  ],
};

const GYM_MASS_UL = {
  id: 'gym-mass-ul', kind: 'gym', goal: 'mass', level: 'intermediate',
  title: 'Masa: Góra / Dół 4×', subtitle: 'Hipertrofia: 8–12 powtórzeń, każda partia dwa razy w tygodniu',
  weeks: 12, perWeek: 4,
  schedule: 'Pon: Góra A · Wt: Dół A · Czw: Góra B · Pt: Dół B',
  summary: 'Plan hipertroficzny: umiarkowane ciężary, 8–12 powtórzeń, częstotliwość dwa razy w tygodniu na partię. Dobra równowaga objętości i regeneracji dla osób trenujących od kilku miesięcy.',
  requirements: 'Podstawowa znajomość ćwiczeń, staż minimum 3–4 miesiące.',
  progression: [
    'Podwójna progresja: gdy zrobisz górną granicę powtórzeń we wszystkich seriach, dodaj 2,5 kg (nogi: 5 kg).',
    'Ostatnia seria każdego ćwiczenia: blisko upadku mięśniowego (0–1 powtórzenia w zapasie), reszta: 1–2 w zapasie.',
    'Co 6. tydzień: tydzień deload (o połowę mniej serii, te same ciężary).',
  ],
  tips: [
    'Aby budować masę, jedz w nadwyżce ok. 200–300 kcal ponad zapotrzebowanie i 1,6–2,2 g białka na kg masy ciała.',
    'Kontroluj ruch: 2 s w dół, krótka pauza, dynamicznie w górę. Zakres ruchu ważniejszy od ciężaru.',
    'Mierz obwody i masę co 2 tygodnie. Waga bywa „szumem”, trend jest ważniejszy.',
  ],
  days: [
    { name: 'Góra A', exercises: [
      ex('Wyciskanie sztangi leżąc', 4, '6–10', '2 min'),
      ex('Wiosłowanie sztangą w opadzie', 4, '8–10', '2 min'),
      ex('Wyciskanie nad głowę hantlami', 3, '8–12', '90 s'),
      ex('Ściąganie drążka górnego', 3, '10–12', '90 s'),
      ex('Uginanie ramion z hantlami', 3, '10–12', '60 s'),
      ex('Prostowanie ramion na wyciągu', 3, '10–12', '60 s'),
    ] },
    { name: 'Dół A', exercises: [
      ex('Przysiad ze sztangą', 4, '6–10', '2–3 min'),
      ex('Martwy ciąg rumuński', 3, '8–10', '2 min'),
      ex('Wypychanie nóg na suwnicy', 3, '10–12', '90 s'),
      ex('Uginanie nóg leżąc', 3, '10–12', '90 s'),
      ex('Wspięcia na palce stojąc', 4, '10–15', '60 s'),
    ] },
    { name: 'Góra B', exercises: [
      ex('Wyciskanie skośne hantlami', 4, '8–12', '2 min'),
      ex('Podciąganie lub ściąganie z neutralnym chwytem', 4, '8–10', '2 min'),
      ex('Rozpiętki na bramie lub z hantlami', 3, '12–15', '60 s'),
      ex('Wiosłowanie siedząc na wyciągu', 3, '10–12', '90 s'),
      ex('Unoszenie bokiem hantli', 4, '12–15', '60 s'),
      ex('Uginanie młotkowe', 3, '10–12', '60 s'),
    ] },
    { name: 'Dół B', exercises: [
      ex('Przysiad bułgarski', 3, '8–10 / nogę', '90 s'),
      ex('Hip thrust', 3, '8–12', '90 s'),
      ex('Prostowanie nóg na maszynie', 3, '12–15', '60 s'),
      ex('Uginanie nóg siedząc', 3, '10–12', '60 s'),
      ex('Unoszenie nóg w zwisie', 3, '10–15', '60 s'),
    ] },
  ],
};

const GYM_MASS_PPL = {
  id: 'gym-mass-ppl', kind: 'gym', goal: 'mass', level: 'advanced',
  title: 'Masa: Push / Pull / Legs 6×', subtitle: 'Duża objętość, sześć treningów tygodniowo',
  weeks: 12, perWeek: 6,
  schedule: 'Pon: Push · Wt: Pull · Śr: Legs · Czw: Push · Pt: Pull · Sob: Legs · Nd: wolne',
  summary: 'Dla zaawansowanych: wyciskające, ciągnące i nogi — dwa pełne cykle tygodniowo. Wysoka objętość daje silny bodziec wzrostu, ale wymaga dobrej diety i snu.',
  requirements: 'Staż 1+ rok, dobra regeneracja i czas na 6 treningów tygodniowo (ok. 60–75 min).',
  progression: [
    'Pierwsze ćwiczenie dnia: progres ciężaru co tydzień (+1–2,5 kg), gdy zakres powtórzeń jest osiągnięty we wszystkich seriach.',
    'Ćwiczenia izolowane: dodawaj powtórzenia aż do górnej granicy, potem ciężar.',
    'Co 5–6 tygodni: tydzień deload (50% objętości). Jeśli ciągle jesteś zmęczony(-a) — zmniejsz do 5 treningów.',
  ],
  tips: [
    'Przy sześciu treningach jedzenie jest równie ważne jak ćwiczenia: nadwyżka 250–400 kcal i 1,8–2,2 g białka na kg.',
    'Dzień wolny to nie lenistwo. Jeśli sen lub tętno spoczynkowe się pogarszają, zrób dodatkowy odpoczynek.',
  ],
  days: [
    { name: 'Push', exercises: [
      ex('Wyciskanie sztangi leżąc', 4, '6–10', '2 min'),
      ex('Wyciskanie skośne hantlami', 3, '8–12', '90 s'),
      ex('Wyciskanie nad głowę', 3, '8–10', '2 min'),
      ex('Unoszenie bokiem hantli', 4, '12–15', '60 s'),
      ex('Rozpiętki na wyciągu', 3, '12–15', '60 s'),
      ex('Prostowanie ramion na wyciągu', 3, '10–12', '60 s'),
    ] },
    { name: 'Pull', exercises: [
      ex('Podciąganie nachwytem', 4, '6–10', '2 min'),
      ex('Wiosłowanie sztangą w opadzie', 4, '8–10', '2 min'),
      ex('Wiosłowanie siedząc na wyciągu', 3, '10–12', '90 s'),
      ex('Face pull', 3, '12–15', '60 s'),
      ex('Uginanie ramion ze sztangą', 3, '8–12', '60 s'),
      ex('Uginanie młotkowe', 3, '10–12', '60 s'),
    ] },
    { name: 'Legs', exercises: [
      ex('Przysiad ze sztangą', 4, '6–10', '3 min'),
      ex('Martwy ciąg rumuński', 3, '8–10', '2 min'),
      ex('Wypychanie nóg na suwnicy', 3, '10–12', '90 s'),
      ex('Uginanie nóg leżąc', 3, '10–12', '60 s'),
      ex('Prostowanie nóg na maszynie', 3, '12–15', '60 s'),
      ex('Wspięcia na palce stojąc', 4, '12–15', '60 s'),
    ] },
  ],
};

export const PLANS = [RUN_5K_START, RUN_5K_FAST, RUN_10K, RUN_HALF, GYM_FULLBODY, GYM_STRENGTH_5X5, GYM_STRENGTH_UL, GYM_MASS_UL, GYM_MASS_PPL];
export const planById = (id) => PLANS.find((p) => p.id === id) || null;
