# MSJ Fit — specyfikacja aplikacji (MVP)

> Dokument dla Claude Code. Opisuje aplikację do liczenia kalorii w stylu MyFitnessPal, z animowaną sylwetką użytkownika i odtwarzaczem muzyki wybranego gatunku.
> Jedna baza kodu: **aplikacja webowa + PWA** (Android/iOS instalowane z przeglądarki). Interfejs po polsku.
> Nazwa aplikacji: **MSJ Fit** (trzymana w jednym miejscu — `APP_NAME` w configu).

---

## 0. Zasady dla implementacji

- **Frontend: czysty JavaScript (ES modules), HTML, CSS.** Bez frameworków (React/Vue/Angular). Dozwolone małe biblioteki do konkretnych zadań: dekoder kodów kreskowych (WASM), wykresy (Chart.js lub własne SVG), ewentualnie Three.js dla avatara 3D (etap późniejszy).
- Narzędzie budujące: **Vite** (tylko do dev-servera i bundlowania; kod aplikacji to vanilla JS).
- **Backend: Node.js (LTS) + Express**, `pg` (node-postgres), walidacja `zod`, hasła `argon2` (argon2id).
- **Baza: PostgreSQL 16+** z rozszerzeniami `pg_trgm` i `unaccent` (wyszukiwanie produktów po polsku, odporne na literówki i brak ogonków).
- Całość działa wyłącznie po **HTTPS** (wymagane przez kamerę i Service Worker). Lokalnie: `localhost` jest traktowany jako bezpieczny.
- Mobile-first. Ten sam kod renderuje układ mobilny (< 900 px) i webowy (≥ 900 px, z bocznym menu).
- Wszystkie wartości odżywcze w bazie przechowujemy **na 100 g (lub 100 ml)**; wartości wpisu liczymy z gramatury.
- Testy: `node:test` dla logiki (kalkulator kalorii, przeliczanie makro), Playwright dla kilku ścieżek E2E.

---

## 1. Przegląd funkcji (MVP)

1. Rejestracja / logowanie (e-mail + hasło), sesja w ciasteczku.
2. Onboarding (kreator kilku kroków) — dane ciała, cel, gatunek muzyczny.
3. Wyliczenie dziennego zapotrzebowania kalorii i makroskładników.
4. Strona główna: mini-odtwarzacz u góry, obracająca się sylwetka, pierścień kalorii, paski makro, skrót posiłków.
5. Dziennik żywieniowy: Śniadanie / Obiad / Kolacja / Przekąski, produkty z gramaturą, kalorie i makro.
6. Dodawanie produktów: wyszukiwarka (własna baza + Open Food Facts), ostatnie, ulubione, własne produkty, **skaner kodów kreskowych** (mobile).
7. Statystyki z filtrami **Dzień / Tydzień / Miesiąc**.
8. Zakładka **Cele**: zmiana celu (schudnąć / utrzymać / przytyć, ile kg, tempo), dziennik wagi, wykres postępu.
9. Odtwarzacz muzyki wybranego gatunku: play/pauza, poprzedni/następny, głośność, wyłączenie muzyki.
10. PWA: instalacja na ekranie głównym, działanie offline (podgląd dziennika, kolejka zmian do synchronizacji).

Poza MVP (później): rozpoznawanie posiłków ze zdjęcia, przepisy, woda, aktywności/kroki, powiadomienia push, tryb społecznościowy.

---

## 2. Onboarding (pierwsze logowanie)

Kreator z paskiem postępu, jeden temat na ekran, przycisk „Dalej” aktywny dopiero po poprawnym wypełnieniu. Dane zapisywane na serwerze po ostatnim kroku (wcześniej w `sessionStorage`, żeby odświeżenie strony ich nie gubiło).

| Krok | Pole | Typ / wartości | Uwagi |
|---|---|---|---|
| 1 | Płeć | `female` / `male` | Potrzebna do wzoru BMR i wyboru sylwetki avatara. |
| 2 | Data urodzenia | data | Lepsza niż „wiek”, bo wiek aktualizuje się sam. Wymagane **18+** (patrz §13). |
| 2 | **Wzrost** (cm) | 120–230 | **Dodane względem pomysłu** — bez wzrostu nie da się policzyć BMR. |
| 2 | Waga (kg) | 35–300, krok 0,1 | |
| 3 | Rodzaj sylwetki | `slim` (szczupła), `average` (zwykła), `athletic` (atletyczna), `heavy` (z nadwagą / masywna) | Wpływa na avatar i na zapotrzebowanie na białko. Kafelki z ilustracją sylwetki. |
| 4 | **Poziom aktywności** | `sedentary`, `light`, `moderate`, `active`, `very_active` | **Dodane** — bez tego wynik może się mylić o kilkaset kcal. Opis każdego poziomu prostym językiem. |
| 5 | Cel | `lose` (schudnąć), `maintain` (utrzymać), `gain` (przytyć) | |
| 5 | Ile kg | 0,5–100 | Ukryte przy `maintain`. Pokazujemy wagę docelową na żywo: „85 kg → 75 kg”. |
| 5 | Tempo | `0.25`, `0.5`, `0.75`, `1.0` kg/tydz. | Przy `gain` maks. `0.5`. Domyślnie `0.5` (schudnąć) i `0.25` (przytyć). Pod spodem szacowana data osiągnięcia celu. |
| 6 | Ulubiony gatunek muzyczny | lista (§9) + **„Nie chcę słuchać muzyki”** | Kafelki z ikonami. Wybór „nie chcę” ukrywa odtwarzacz. |
| 7 | Podsumowanie | — | Pokazuje wyliczony cel kcal i makro, przycisk „Zaczynamy”. Zgoda na przetwarzanie danych o zdrowiu (§13). |

Po zakończeniu → przekierowanie na stronę główną. Użytkownik, który przerwał onboarding, po zalogowaniu wraca do kroku, na którym skończył.

---

## 3. Wyliczenia kalorii i makroskładników

Moduł `shared/nutrition-calc.js` — czyste funkcje, bez zależności, używane **i na backendzie, i na frontendzie**. Pokryte testami jednostkowymi.

### 3.1 BMR — wzór Mifflin-St Jeor

```
mężczyzna: BMR = 10 × waga[kg] + 6,25 × wzrost[cm] − 5 × wiek + 5
kobieta:   BMR = 10 × waga[kg] + 6,25 × wzrost[cm] − 5 × wiek − 161
```

### 3.2 TDEE (całkowite dzienne zapotrzebowanie)

`TDEE = BMR × współczynnik aktywności`

| Poziom | Współczynnik | Opis dla użytkownika |
|---|---|---|
| sedentary | 1,2 | Praca siedząca, prawie bez ruchu |
| light | 1,375 | Lekki ruch, trening 1–3× w tygodniu |
| moderate | 1,55 | Trening 3–5× w tygodniu |
| active | 1,725 | Trening 6–7× w tygodniu lub praca fizyczna |
| very_active | 1,9 | Ciężka praca fizyczna + trening |

### 3.3 Cel kaloryczny

- 1 kg tkanki tłuszczowej ≈ 7700 kcal.
- `zmiana_dzienna = tempo[kg/tydz.] × 7700 / 7`  (0,5 kg/tydz. → 550 kcal/dzień)
- `lose`: `cel = TDEE − zmiana_dzienna`
- `gain`: `cel = TDEE + zmiana_dzienna`
- `maintain`: `cel = TDEE`
- **Bezpieczne minimum:** `cel ≥ 1200 kcal` (kobiety) / `1500 kcal` (mężczyźni). Jeśli wyliczony cel jest niższy, ustawiamy minimum i pokazujemy komunikat, że tempo zostało ograniczone, wraz z nową szacowaną datą.
- Zaokrąglenie celu do 10 kcal.
- Szacowana data celu: `dziś + (ile_kg / rzeczywiste_tempo) tygodni`.

### 3.4 Makroskładniki

| Składnik | Reguła | kcal/g |
|---|---|---|
| Białko | `slim` 1,8 g/kg, `average` 1,6 g/kg, `athletic` 2,0 g/kg, `heavy` 1,6 g/kg **wagi docelowej** (przy `heavy` liczymy od wagi docelowej, żeby nie zawyżać) | 4 |
| Tłuszcz | 27% kalorii celu, ale nie mniej niż 0,8 g/kg | 9 |
| Węglowodany | reszta kalorii | 4 |
| Błonnik | 14 g na 1000 kcal celu (cel informacyjny) | — |
| Cukry | < 10% kalorii (limit informacyjny) | — |
| Sól | < 5 g (limit informacyjny) | — |

Gramy zaokrąglamy do pełnych gramów. Użytkownik może w ustawieniach ręcznie zmienić podział procentowy (później).

### 3.5 Przykład kontrolny (do testu jednostkowego)

Mężczyzna, 30 lat, 180 cm, 85 kg, sylwetka `average`, aktywność `moderate`, cel `lose` 10 kg w tempie 0,5 kg/tydz.

- BMR = 850 + 1125 − 150 + 5 = **1830 kcal**
- TDEE = 1830 × 1,55 = **2836,5 kcal**
- Cel = 2836,5 − 550 = 2286,5 → **2290 kcal**
- Białko = 1,6 × 85 = **136 g** (544 kcal)
- Tłuszcz = 27% × 2290 = 618,3 kcal → **69 g** (min. 0,8 × 85 = 68 g — spełnione)
- Węglowodany = (2290 − 544 − 69×9) / 4 = (2290 − 544 − 621) / 4 = **281 g**
- Szacowany czas: 10 / 0,5 = **20 tygodni**

### 3.6 Przeliczanie przy zmianach

Cele przeliczamy automatycznie, gdy zmieni się: waga (nowy wpis w dzienniku wagi), cel, tempo, aktywność, sylwetka albo wiek (urodziny). Każda zmiana tworzy **nowy wiersz w `goals`** z datą `valid_from`, żeby historyczne dni w statystykach porównywały się z celem, który obowiązywał wtedy.

> W aplikacji widoczna informacja: wyliczenia są szacunkowe i nie zastępują porady lekarza ani dietetyka.

---

## 4. Strona główna

Elementy od góry (mobile):

1. **Mini-odtwarzacz** (stały pasek u góry, §9). Ukryty, jeśli użytkownik wybrał „Nie chcę słuchać muzyki”.
2. Nagłówek: „Cześć, {imię}” + przełącznik daty (‹ Dziś ›).
3. **Obracająca się sylwetka** (§5) — po lewej, a obok **pierścień kalorii**:
   - w środku: „Pozostało **1 240** kcal”,
   - pod spodem: Cel 2290 − Jedzenie 1050 = Pozostało 1240.
   - Po przekroczeniu celu pierścień i liczba zmieniają kolor na ostrzegawczy („Przekroczono o 120 kcal”).
4. **Paski makro**: Białko / Węglowodany / Tłuszcz — zjedzone / cel w gramach + pasek postępu w stałych kolorach (§11).
5. **Skrót posiłków**: 4 karty (Śniadanie, Obiad, Kolacja, Przekąski) z sumą kcal i przyciskiem „+”.
6. Na mobile: dolna nawigacja: **Start, Dziennik, [+] (środkowy, duży), Statystyki, Cele**. Profil/ustawienia — ikona w nagłówku.
7. Środkowy przycisk „+” otwiera arkusz: „Skanuj kod”, „Szukaj produktu”, „Szybko dodaj kalorie”.

Web (≥ 900 px): boczne menu po lewej, odtwarzacz w górnym pasku, na stronie głównej układ dwukolumnowy: lewa kolumna — sylwetka + pierścień + makro, prawa — dziennik dnia i mini-wykres tygodnia.

---

## 5. Animowana sylwetka (avatar)

Cel: **realistyczna postać 3D przypominająca człowieka** (nie płaska ikona), dopasowana do płci i typu sylwetki użytkownika, w stroju sportowym, powoli obracająca się wokół własnej osi.

**8 wariantów:** `{female, male} × {slim, average, athletic, heavy}`.

**Grafiki są już gotowe** — w paczce `msj-fit-avatars.zip`:
- `sprites/{male,female}-{slim,average,athletic,heavy}.webp` — każdy plik to pasek **36 klatek obok siebie** (obrót co 10°), klatka **200 × 400 px**, cały plik 7200 × 400 px, przezroczyste tło, ok. 200 KB. Wyrenderowane z modelu ciała **MakeHuman** (licencja **CC0** — można używać bez ograniczeń, także komercyjnie).
- `generator/` — skrypty, którymi je zrobiono (`build_mesh.py` buduje 8 kształtów ciała z modelu bazowego MakeHuman i celów kształtu, `raster.c` renderuje obrót). Pozwalają zmienić kolor stroju, oświetlenie, rozdzielczość lub liczbę klatek.

Skopiuj pliki z `sprites/` do `client/public/avatars/`.

Odtwarzanie (zero bibliotek) — komponent `<msj-avatar sex="male" body="average">`:
- element z `background-image` ustawionym na pasek klatek, `background-size: (36 × szerokość) × wysokość`, animacja CSS `background-position` z `steps(36)`, 1 obrót na ~8 s:
  ```css
  .avatar { width:100px; height:200px; background: url(/avatars/male-average.webp) 0 0 / 3600px 200px no-repeat;
            animation: turn 8s steps(36) infinite; }
  @keyframes turn { to { background-position: -3600px 0; } }
  ```
- Przeciągnięcie palcem/myszką (`pointer events`) zatrzymuje animację i wybiera klatkę wg przesunięcia (`frame = round(dx / 8) mod 36`); po puszczeniu auto-obrót wraca po 2 s.
- `prefers-reduced-motion: reduce` → klatka 0 (przodem), bez animacji.
- Animacja wstrzymana, gdy karta jest niewidoczna (`document.visibilityState`).
- Pod postacią etykieta „Sylwetka: zwykła”, kliknięcie → zmiana w profilu.
- Kafelki wyboru sylwetki w onboardingu używają klatki nr 2 (lekki skos 3/4) z pliku danego wariantu (płeć z kroku 1).

Etap późniejszy (opcjonalnie): Three.js + model glTF z celami kształtu (morph targets), żeby sylwetka płynnie zmieniała się wraz z postępem wagi („Ty za 20 tygodni”).

---

## 6. Dziennik żywieniowy

- Widok jednego dnia, przełączanie dat (‹ ›, kalendarz po kliknięciu w datę).
- Sekcje posiłków: **Śniadanie, Obiad, Kolacja, Przekąski** (domyślnie). W ustawieniach można włączyć „Drugie śniadanie” i „Podwieczorek” oraz zmienić nazwy.
- Nagłówek sekcji: nazwa, suma kcal, suma B/W/T.
- Wpis: nazwa produktu (+ marka małym drukiem), gramatura, kcal, B/W/T w gramach.
  - Kliknięcie → edycja gramatury (pole liczbowe + szybkie przyciski: porcja z opakowania, 50 g, 100 g, 150 g), zmiana posiłku, usunięcie.
  - Na mobile: przesunięcie w lewo → „Usuń”.
- Pod sekcją: „+ Dodaj produkt”.
- Akcje dnia: „Kopiuj posiłek z wczoraj”, „Szybko dodaj kalorie” (sama liczba kcal + opcjonalnie makro, bez produktu).
- Podsumowanie dnia na dole: tabela wszystkich składników: **kcal, białko, węglowodany (w tym cukry), tłuszcz (w tym nasycone), błonnik, sól** — zjedzone / cel / pozostało.

Wartości wpisu są **kopiowane do `diary_entries` w momencie dodania** (snapshot), żeby późniejsza poprawka produktu w bazie nie zmieniała historii.

---

## 7. Dodawanie produktów i baza produktów

### 7.1 Ekran „Dodaj produkt” (do konkretnego posiłku)

- Pole wyszukiwania na górze (z ikoną skanera po prawej na urządzeniach z kamerą).
- Zakładki: **Ostatnie**, **Ulubione**, **Moje produkty**.
- Wyniki wyszukiwania: nazwa, marka, kcal/100 g, znaczek „✓ zweryfikowany” dla produktów z zaufanego źródła.
- Kliknięcie produktu → karta produktu: gramatura (domyślnie ostatnio używana albo porcja z opakowania), podgląd kcal i makro dla tej gramatury na żywo, wybór posiłku, przycisk „Dodaj”. Gwiazdka = ulubione.
- Na dole listy: „Nie ma? **Utwórz produkt**”.

### 7.2 Skaner kodów kreskowych (mobile; na desktopie tylko jeśli jest kamera)

- Pełnoekranowy podgląd z tylnej kamery (`getUserMedia({ video: { facingMode: 'environment' } })`), ramka celownika, przycisk latarki (jeśli `torch` jest obsługiwany), przycisk „Wpisz kod ręcznie”.
- Dekodowanie:
  1. Jeśli `'BarcodeDetector' in window` i obsługuje `ean_13` → natywny `BarcodeDetector` (szybki; działa m.in. w Chrome na Androidzie).
  2. W przeciwnym razie (**Safari/iOS — brak wsparcia**, Firefox) → dekoder WASM (np. `zxing-wasm` lub `@zxing/browser`) uruchomiony w **Web Workerze**, analizujący ~8–10 klatek/s.
- Formaty: EAN-13, EAN-8, UPC-A, UPC-E.
- Po odczycie: wibracja (`navigator.vibrate`, jeśli jest), zatrzymanie kamery, zapytanie `GET /api/products/barcode/:code`.
  - Znaleziono → karta produktu (jak w 7.1).
  - Nie znaleziono → formularz „Dodaj nowy produkt” z wpisanym kodem.
- Obsługa błędów: brak zgody na kamerę (instrukcja jak włączyć), brak kamery, niepoprawna suma kontrolna EAN.

### 7.3 Skąd pochodzą dane

Kolejność wyszukiwania po stronie serwera:

1. **Własna tabela `products`** w PostgreSQL (wyszukiwanie `pg_trgm` + `unaccent`).
2. Przy kodzie kreskowym, którego nie ma lokalnie → **Open Food Facts API v2** (`GET https://world.openfoodfacts.org/api/v2/product/{kod}.json`), wynik zapisujemy w `products` (cache).
3. Brak wyniku → użytkownik dodaje produkt sam (widoczny od razu dla niego; dla innych po weryfikacji, §7.4).

**Import startowy:**
- **Open Food Facts** — pobranie oficjalnego zrzutu bazy (dump) i import produktów z `countries_tags` zawierającym `en:poland` (plus opcjonalnie sąsiednie kraje). Skrypt `server/scripts/import-off.js`, uruchamiany np. raz w tygodniu (aktualizacja po `last_modified_t`).
- **Produkty podstawowe bez kodu** (jabłko, ryż, pierś z kurczaka, jajko…) — ok. 300–500 pozycji z **USDA FoodData Central** (dane w domenie publicznej), z polskimi nazwami. Skrypt `server/scripts/import-basic-foods.js` z pliku `data/basic-foods.pl.json`.
- Limity Open Food Facts: 100 zapytań/min dla odczytu produktu, 10/min dla wyszukiwania. Dlatego **wyszukiwanie po nazwie zawsze idzie po lokalnej bazie**, a do API OFF sięgamy tylko przy nieznanym kodzie. Każde zapytanie do OFF z własnym nagłówkiem `User-Agent: MSJFit/0.1 (kontakt@twojadomena.pl)`.

**Licencja (ważne):** dane Open Food Facts są na licencji **ODbL** — w aplikacji musi być widoczna informacja „Dane produktów: Open Food Facts, licencja ODbL” (stopka + ekran „O aplikacji”), a baza produktów pochodna od OFF musi pozostać otwarta na tej samej licencji. Zalecenie: produkty dodane przez użytkowników (z kodem kreskowym) **opcjonalnie wysyłać też do Open Food Facts** (ich API pozwala dodawać produkty) — etap późniejszy.

### 7.4 Jakość danych

- Pole `source`: `off`, `usda`, `user`, `admin`.
- Pole `verified` (boolean): `true` dla `usda`, `admin` oraz produktów OFF z kompletem wartości odżywczych.
- Produkty dodane przez użytkownika: widoczne dla autora od razu; dla wszystkich po spełnieniu warunku (np. 3 niezależnych użytkowników dodało ten produkt z tymi samymi wartościami ±5%) albo po zatwierdzeniu w prostym panelu admina (później).
- Walidacja przy dodawaniu: kcal ≈ 4×B + 4×W + 9×T (±15%), inaczej ostrzeżenie „Wartości się nie zgadzają — sprawdź etykietę”.
- Przycisk „Zgłoś błąd” na karcie produktu.

---

## 8. Statystyki i filtry

Zakładka **Statystyki** z przełącznikiem: **Dzień | Tydzień | Miesiąc** + strzałki do przesuwania okresu.

- **Dzień:** podział kalorii na posiłki (wykres kołowy/donut), makro: zjedzone vs cel, tabela wszystkich składników.
- **Tydzień:** wykres słupkowy kcal dla 7 dni z linią celu (dni powyżej celu innym kolorem), średnia dzienna, średni podział makro (% kalorii z B/W/T vs cel), liczba dni w celu.
- **Miesiąc:** to samo dla dni miesiąca + wykres wagi (z dziennika wagi), najczęściej jedzone produkty (top 10), produkty z największą liczbą kalorii.
- Przełącznik „Kalorie / Makroskładniki / Składnik: [lista]”.
- Dane z endpointu `GET /api/stats?range=day|week|month&date=YYYY-MM-DD` — agregacja po stronie bazy (`GROUP BY entry_date`).
- Tydzień zaczyna się w poniedziałek; strefa czasowa użytkownika zapisana w profilu (domyślnie `Europe/Warsaw`), daty dziennika to daty lokalne użytkownika.

---

## 9. Odtwarzacz muzyki

### 9.1 Źródło muzyki — ważna decyzja

Spotify, YouTube, Apple Music, Tidal **nie nadają się** do prostego osadzenia w takiej aplikacji (wymagają kont premium użytkownika, osobnych SDK lub zabraniają takiego użycia w regulaminie). Realne darmowe opcje:

| Dostawca | Co daje | Ograniczenia |
|---|---|---|
| **Jamendo API** | Prawdziwe utwory (licencje Creative Commons), wyszukiwanie po tagach gatunku, okładki, „następny utwór” | Darmowe tylko do **zastosowań niekomercyjnych** (ok. 35 000 zapytań/mies.); do aplikacji komercyjnej potrzebna licencja od Jamendo. Wymaga `client_id`. |
| **Radio Browser API** | Ponad 30 tys. internetowych stacji radiowych, filtrowanie po tagu gatunku, bez klucza API | To radio, nie playlisty: „następny” = następna stacja, brak przewijania. Część stacji nadaje po `http` — odrzucamy je (blokada mixed content na HTTPS). |

**Rekomendacja:** w kodzie warstwa abstrakcji `MusicProvider` (interfejs: `getQueue(genre)`, `next()`, `prev()`, `current()`), z dwiema implementacjami: `JamendoProvider` (domyślny, gdy aplikacja jest niekomercyjna) i `RadioBrowserProvider`. Wybór w konfiguracji frontendu (`MUSIC_PROVIDER` w `client/src/config.js`).

**Muzyka działa bez naszego backendu:** telefon pobiera listę utworów/stacji **bezpośrednio od dostawcy** i odtwarza strumień prosto z jego serwerów. Dzięki temu muzyka startuje od razu, nawet gdy darmowy backend jest uśpiony (§19), i nie obciąża naszych limitów. Radio Browser nie wymaga klucza; `client_id` Jamendo i tak jest jawny (przekazywany w adresie zapytania), więc może być w kodzie frontendu. Ostatnią kolejkę utworów zapisujemy w `localStorage`, żeby po otwarciu aplikacji od razu było co grać.

Lista utworów pokazuje autora i licencję utworu (wymóg Creative Commons — uznanie autorstwa).

### 9.2 Gatunki

Pop, Rock, Hip-hop / Rap, Elektroniczna, Dance / EDM, Lo-fi / Chill, Metal, Jazz, Klasyczna, Reggae, Latino, Indie — plus **„Nie chcę słuchać muzyki”**. Mapowanie nazw na tagi dostawcy w `client/src/music/genres.js`.

### 9.3 Interfejs

- **Mobile:** pasek u góry (wys. ~52 px): okładka 36 px, tytuł + wykonawca (przewijany tekst przy długich nazwach), ⏮ ⏯ ⏭, ikona głośnika. Kliknięcie w pasek → rozwinięty panel: większa okładka, gatunek (zmiana), suwak głośności, przycisk „Wyłącz muzykę”.
- **Web:** w górnym pasku: okładka, tytuł, ⏮ ⏯ ⏭, suwak głośności na stałe, wybór gatunku.
- Element `<audio>` żyje **poza widokiem routera**, więc muzyka gra ciągle przy przechodzeniu między ekranami.
- **Autoplay:** przeglądarki blokują dźwięk bez gestu użytkownika — muzyka startuje dopiero po kliknięciu ⏯ (po zalogowaniu pokazujemy delikatną podpowiedź „Włącz muzykę”).
- **iOS:** głośności nie da się ustawić z JavaScriptu (właściwość `volume` jest na iOS tylko do odczytu) — na iOS zamiast suwaka pokazujemy przycisk wyciszenia, a głośność reguluje się przyciskami telefonu. Wykrywanie przez test: ustawić `audio.volume = 0.5` i sprawdzić, czy się zmieniło.
- **Media Session API:** tytuł, wykonawca, okładka i przyciski na ekranie blokady / w powiadomieniu (Android, iOS).
- Głośność i stan (wł./wył., gatunek) zapisywane w profilu użytkownika na serwerze oraz lokalnie.
- „Wyłącz muzykę” = pauza + zwinięcie odtwarzacza do małej ikony; „Nie chcę muzyki” w ustawieniach = całkowite ukrycie.

---

## 10. Zakładka „Cele”

- Karta „Obecny cel”: typ (schudnąć / utrzymać / przytyć), waga start → obecna → docelowa, pasek postępu (% drogi), tempo, szacowana data.
- Przycisk „Zmień cel” → ten sam formularz co w onboardingu (krok 5) + podgląd nowego dziennego celu kcal i makro przed zapisaniem.
- **Dziennik wagi:** „+ Dodaj pomiar” (waga, data), lista pomiarów, wykres wagi (tydzień / miesiąc / 3 mies. / rok) z linią wagi docelowej.
- Sekcja „Moje dane”: wzrost, aktywność, sylwetka — edycja przelicza cele (§3.6).
- Po osiągnięciu wagi docelowej: komunikat gratulacyjny i propozycja przejścia na „utrzymać”.

---

## 11. Wygląd (UI)

- Makiety: canvas „MSJ Fit — makiety i specyfikacja aplikacji” (link od użytkownika). Odwzoruj układ, kolory i komponenty z makiet.
- Motyw jasny i ciemny (wg ustawień systemu + przełącznik w ustawieniach). Makiety pokazują motyw ciemny.
- Zmienne CSS (`:root`):
  - tło `#0F1115`, karty `#181B22`, obramowania `#262A33`, tekst `#F2F4F7`, tekst drugorzędny `#9AA3B2`
  - kolor główny (akcent) `#7C5CFF`
  - **Białko `#3DD6C6`**, **Węglowodany `#FFB547`**, **Tłuszcz `#FF6B8B`** — te same kolory wszędzie (paski, wykresy, legendy)
  - sukces `#4ADE80`, ostrzeżenie/przekroczenie `#F87171`
- Czcionka: systemowa (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`) — zero pobierania.
- Zaokrąglenia: karty 16 px, przyciski 12 px. Minimalny rozmiar celu dotyku 44 × 44 px.
- Liczby w polskim formacie (`Intl.NumberFormat('pl-PL')`): `1 240 kcal`, `72,5 kg`.
- Dostępność: kontrast WCAG AA, etykiety `aria-label` na przyciskach ikonowych odtwarzacza i skanera, obsługa klawiatury na webie.

---

## 12. PWA i offline

- `manifest.webmanifest`: nazwa, ikony (192, 512, maskable), `display: standalone`, `theme_color`, `start_url: /`.
- Service Worker (`sw.js`, pisany ręcznie albo z Workbox):
  - cache „app shell” (HTML/CSS/JS/ikony/avatary) — strategia *cache first*,
  - zapytania API — *network first* z fallbackiem do ostatniej odpowiedzi dla dziennika i celów,
  - **strumieni audio nie cache'ujemy.**
- Offline: dziennik ostatnich 14 dni i produkty „Ostatnie/Ulubione” trzymane w **IndexedDB**. Dodanie wpisu offline → kolejka w IndexedDB → wysłanie przy zdarzeniu `online` / przy starcie aplikacji (Background Sync nie działa na iOS, więc nie polegamy na nim).
- Ekran/baner „Zainstaluj aplikację”: na Androidzie przez zdarzenie `beforeinstallprompt`, na iOS instrukcja „Udostępnij → Do ekranu początkowego”.
- iOS: przetestować kamerę i odtwarzanie dźwięku w trybie zainstalowanej PWA (zachowanie w tle bywa ograniczone).

---

## 13. Konta, bezpieczeństwo, RODO

- Rejestracja: e-mail, hasło (min. 10 znaków), imię. Hasła hashowane **argon2id**.
- Logowanie → sesja w tabeli `sessions`, identyfikator w ciasteczku `HttpOnly; Secure; SameSite=Lax`, ważność 30 dni, odnawiana przy aktywności. Wylogowanie usuwa sesję.
- Ochrona CSRF: `SameSite=Lax` + wymagany nagłówek `X-Requested-With: fetch` dla metod zmieniających dane.
- Limit prób logowania (np. 5 / 15 min na IP + e-mail).
- Reset hasła e-mailem (wymaga SMTP — może być etap późniejszy; w MVP zostawić endpoint i szablon).
- **Dane o zdrowiu (waga, dieta) to szczególna kategoria danych w RODO:** wymagana wyraźna zgoda (osobny checkbox przy onboardingu, niezaznaczony domyślnie), polityka prywatności, możliwość **eksportu danych (JSON)** i **usunięcia konta** razem ze wszystkimi danymi.
- Aplikacja tylko dla osób **18+** (prostsze wymogi prawne i bez planów odchudzania dla nieletnich).
- Nagłówki bezpieczeństwa: CSP (ustawiana w pliku `client/_headers` na Cloudflare Pages) — `connect-src 'self' https://api.jamendo.com https://*.api.radio-browser.info`, `media-src https:` (strumienie radiowe pochodzą z różnych serwerów), `img-src 'self' https://images.openfoodfacts.org https://*.jamendo.com data:`.
- Reset hasła i e-maile wysyłamy przez **HTTP API** dostawcy e-mail (np. Brevo, Resend), nie przez SMTP — darmowy Render blokuje porty SMTP.

---

## 14. Schemat bazy danych (PostgreSQL)

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pgcrypto; -- gen_random_uuid()

CREATE TABLE users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email           citext UNIQUE NOT NULL,          -- CREATE EXTENSION citext
  password_hash   text NOT NULL,
  display_name    text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  health_consent_at timestamptz,                   -- zgoda RODO
  onboarding_step smallint NOT NULL DEFAULT 0      -- 0..7, 7 = ukończony
);

CREATE TABLE sessions (
  id          text PRIMARY KEY,                    -- losowy token 32 bajty, base64url
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  user_agent  text
);

CREATE TABLE profiles (
  user_id        uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  sex            text NOT NULL CHECK (sex IN ('female','male')),
  birth_date     date NOT NULL,
  height_cm      numeric(5,1) NOT NULL,
  body_type      text NOT NULL CHECK (body_type IN ('slim','average','athletic','heavy')),
  activity_level text NOT NULL CHECK (activity_level IN ('sedentary','light','moderate','active','very_active')),
  music_genre    text,                             -- NULL = nie chce muzyki
  music_volume   numeric(3,2) NOT NULL DEFAULT 0.6,
  music_enabled  boolean NOT NULL DEFAULT true,
  timezone       text NOT NULL DEFAULT 'Europe/Warsaw',
  meal_config    jsonb NOT NULL DEFAULT '["breakfast","lunch","dinner","snacks"]',
  theme          text NOT NULL DEFAULT 'system',
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE weight_logs (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date   date NOT NULL,
  weight_kg  numeric(5,1) NOT NULL,
  UNIQUE (user_id, log_date)
);

CREATE TABLE goals (
  id              bigserial PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  valid_from      date NOT NULL,
  goal_type       text NOT NULL CHECK (goal_type IN ('lose','maintain','gain')),
  start_weight_kg numeric(5,1) NOT NULL,
  target_weight_kg numeric(5,1) NOT NULL,
  pace_kg_week    numeric(3,2) NOT NULL DEFAULT 0,
  kcal_target     integer NOT NULL,
  protein_g       integer NOT NULL,
  carbs_g         integer NOT NULL,
  fat_g           integer NOT NULL,
  fiber_g         integer NOT NULL,
  bmr             integer NOT NULL,
  tdee            integer NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON goals (user_id, valid_from DESC);

CREATE TABLE products (
  id             bigserial PRIMARY KEY,
  barcode        text UNIQUE,                      -- EAN/UPC, NULL dla produktów bez kodu
  name           text NOT NULL,
  brand          text,
  -- wartości na 100 g / 100 ml
  kcal           numeric(6,1) NOT NULL,
  protein_g      numeric(6,2) NOT NULL DEFAULT 0,
  carbs_g        numeric(6,2) NOT NULL DEFAULT 0,
  sugars_g       numeric(6,2),
  fat_g          numeric(6,2) NOT NULL DEFAULT 0,
  saturated_fat_g numeric(6,2),
  fiber_g        numeric(6,2),
  salt_g         numeric(6,3),
  unit           text NOT NULL DEFAULT 'g' CHECK (unit IN ('g','ml')),
  serving_g      numeric(6,1),                     -- porcja z opakowania
  serving_label  text,                             -- np. "1 baton", "1 szklanka"
  image_url      text,
  source         text NOT NULL CHECK (source IN ('off','usda','user','admin')),
  source_id      text,
  verified       boolean NOT NULL DEFAULT false,
  visibility     text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','private')),
  created_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  search_text    text GENERATED ALWAYS AS (lower(name || ' ' || coalesce(brand,''))) STORED,
  updated_at     timestamptz NOT NULL DEFAULT now()
);
-- unaccent nie jest IMMUTABLE, więc indeks trigramowy robimy na funkcji-wrapperze:
-- CREATE FUNCTION f_unaccent(text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT public.unaccent('public.unaccent', $1) $$;
-- CREATE INDEX products_search_trgm ON products USING gin (f_unaccent(search_text) gin_trgm_ops);

CREATE TABLE diary_entries (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date  date NOT NULL,                       -- data lokalna użytkownika
  meal        text NOT NULL,                       -- breakfast|lunch|dinner|snacks|...
  product_id  bigint REFERENCES products(id) ON DELETE SET NULL,
  -- snapshot w chwili dodania (dla podanej gramatury):
  name        text NOT NULL,
  brand       text,
  amount_g    numeric(7,1),                        -- NULL dla "szybko dodaj"
  kcal        numeric(7,1) NOT NULL,
  protein_g   numeric(7,2) NOT NULL DEFAULT 0,
  carbs_g     numeric(7,2) NOT NULL DEFAULT 0,
  sugars_g    numeric(7,2),
  fat_g       numeric(7,2) NOT NULL DEFAULT 0,
  saturated_fat_g numeric(7,2),
  fiber_g     numeric(7,2),
  salt_g      numeric(7,3),
  position    smallint NOT NULL DEFAULT 0,
  client_id   uuid UNIQUE,                         -- idempotencja przy synchronizacji offline
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON diary_entries (user_id, entry_date);

CREATE TABLE favorites (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE product_reports (
  id          bigserial PRIMARY KEY,
  product_id  bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  message     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
```

„Ostatnie produkty” = zapytanie po `diary_entries` (DISTINCT product_id, ostatnie 30 dni) — bez osobnej tabeli.

---

## 15. API (REST, JSON, prefiks `/api`)

| Metoda | Ścieżka | Opis |
|---|---|---|
| POST | `/auth/register` | rejestracja |
| POST | `/auth/login` | logowanie, ustawia ciasteczko |
| POST | `/auth/logout` | wylogowanie |
| GET | `/me` | użytkownik + profil + aktualny cel + krok onboardingu |
| PUT | `/onboarding` | zapis całego onboardingu, zwraca wyliczony cel |
| PATCH | `/profile` | zmiana danych profilu (przelicza cel, jeśli trzeba) |
| GET | `/goals/current` | aktualny cel |
| POST | `/goals` | nowy cel (zwraca przeliczone kcal/makro) |
| POST | `/goals/preview` | podgląd wyliczeń bez zapisu |
| GET | `/weights?from&to` | pomiary wagi |
| POST | `/weights` | nowy pomiar (upsert po dacie) |
| DELETE | `/weights/:id` | usunięcie pomiaru |
| GET | `/diary?date=YYYY-MM-DD` | wpisy dnia + sumy + cel obowiązujący w tym dniu |
| POST | `/diary` | dodanie wpisu (`product_id` + `amount_g` lub „szybko dodaj”) |
| PATCH | `/diary/:id` | zmiana gramatury/posiłku |
| DELETE | `/diary/:id` | usunięcie |
| POST | `/diary/copy` | kopiowanie posiłku z innego dnia |
| POST | `/diary/sync` | wysłanie kolejki offline (tablica operacji z `client_id`) |
| GET | `/products/search?q=&limit=20` | wyszukiwanie (lokalna baza) |
| GET | `/products/barcode/:code` | po kodzie (lokalnie → Open Food Facts → 404) |
| GET | `/products/:id` | szczegóły |
| POST | `/products` | nowy produkt użytkownika |
| GET | `/products/recent` | ostatnio używane |
| GET/POST/DELETE | `/favorites[/:productId]` | ulubione |
| POST | `/products/:id/report` | zgłoszenie błędu |
| GET | `/stats?range=day\|week\|month&date=` | agregaty do statystyk |
| GET | `/account/export` | eksport danych (JSON) |
| DELETE | `/account` | usunięcie konta |

Błędy w formacie `{ "error": { "code": "VALIDATION", "message": "...", "fields": {...} } }`.

---

## 16. Struktura projektu

```
msj-fit/
├─ client/
│  ├─ functions/api/[[path]].js   # przekaźnik /api/* → Render (Cloudflare Pages Functions, §19)
│  ├─ index.html
│  ├─ manifest.webmanifest
│  ├─ sw.js
│  ├─ public/  (ikony, avatars/{female,male}-{slim,average,athletic,heavy}.webp — z paczki msj-fit-avatars.zip)
│  └─ src/
│     ├─ main.js              # start aplikacji, router, rejestracja SW
│     ├─ router.js            # prosty router History API
│     ├─ api.js               # fetch wrapper (cookies, błędy, offline queue)
│     ├─ store.js             # prosty stan + zdarzenia (EventTarget)
│     ├─ db/idb.js            # IndexedDB (offline)
│     ├─ components/          # Web Components: <msj-player>, <msj-avatar>, <msj-kcal-ring>, <msj-macro-bars>, <msj-scanner>, <msj-meal-card>
│     ├─ views/               # onboarding/, home.js, diary.js, add-food.js, product.js, stats.js, goals.js, profile.js, auth.js
│     ├─ music/               # player.js, media-session.js, genres.js, providers/jamendo.js, providers/radio-browser.js
│     ├─ scanner/             # scanner.js, decoder.worker.js
│     └─ styles/              # tokens.css, base.css, layout.css, components.css
├─ server/
│  ├─ index.js
│  ├─ routes/                 # auth, me, onboarding, goals, weights, diary, products, stats, music, account
│  ├─ services/               # off-client.js, email.js (wysyłka przez HTTP API)
│  ├─ middleware/             # auth, csrf, rate-limit, errors
│  ├─ db/                     # pool.js, migrations/*.sql
│  └─ scripts/                # import-off.js, import-basic-foods.js, seed-dev.js
├─ shared/
│  └─ nutrition-calc.js       # wzory z §3 (używane przez client i server)
├─ data/basic-foods.pl.json
├─ tests/                     # unit (node:test) + e2e (Playwright)
├─ .env.example               # DATABASE_URL, SESSION_SECRET, OFF_USER_AGENT, EMAIL_API_KEY, APP_ORIGIN
├─ render.yaml                # konfiguracja backendu na Renderze (§19)
└─ docker-compose.yml         # postgres do lokalnego developmentu
```

UI budowane jako **Web Components** (Custom Elements) — natywny sposób na komponenty bez frameworka.

---

## 17. Kolejność budowy (etapy dla Claude Code)

Każdy etap kończy się działającą aplikacją i testami.

1. **Fundament:** monorepo, Vite, Express, docker-compose z PostgreSQL, migracje, `.env.example`, tokeny CSS, layout mobile/web, router.
2. **Konta:** rejestracja, logowanie, sesje, wylogowanie, ochrona tras.
3. **Kalkulator + onboarding:** `shared/nutrition-calc.js` z testami (przykład z §3.5 musi dać 2290 / 136 / 281 / 69), kreator 7 kroków, zapis profilu i celu.
4. **Strona główna:** pierścień kalorii, paski makro, karty posiłków, obracająca się postać 3D.
5. **Dziennik + produkty:** import produktów podstawowych, wyszukiwanie `pg_trgm`, karta produktu, dodawanie/edycja/usuwanie wpisów, ulubione, ostatnie, własne produkty, szybkie dodawanie.
6. **Open Food Facts + skaner:** skrypt importu zrzutu OFF (Polska), endpoint po kodzie z fallbackiem do API, komponent `<msj-scanner>` (BarcodeDetector + WASM w workerze), formularz nowego produktu z kodem.
7. **Statystyki:** endpoint agregatów, widoki Dzień/Tydzień/Miesiąc z wykresami.
8. **Cele + waga:** zakładka Cele, dziennik wagi, wykres, przeliczanie celów, historia celów.
9. **Odtwarzacz:** `MusicProvider` + Jamendo/Radio Browser wywoływane bezpośrednio z frontendu, `<msj-player>` mobile/web, Media Session, zachowanie na iOS (głośność, odtwarzanie przy zablokowanym ekranie — przetestować na prawdziwym iPhonie).
10. **PWA i offline:** manifest, Service Worker, IndexedDB, kolejka synchronizacji, baner instalacji.
11. **Avatar:** komponent `<msj-avatar>` z gotowymi grafikami z `msj-fit-avatars.zip`, obrót przeciąganiem, `prefers-reduced-motion`. (Można zrobić wcześniej, razem z etapem 4.)
12. **RODO i wykończenie:** eksport/usuwanie konta, polityka prywatności, informacja o ODbL, motyw jasny, testy E2E, Lighthouse (PWA ≥ 90).
13. **Wdrożenie (§19):** Neon, Render, Cloudflare Pages z przekaźnikiem `/api`, migracje i import produktów na produkcję, sprawdzenie instalacji PWA na Androidzie i iPhonie.

> Wdrożenie testowe warto zrobić już po etapie 2 (konta) — wtedy od początku sprawdzamy, że logowanie przez przekaźnik działa na iPhonie.

---

## 18. Kryteria akceptacji (wybrane)

- Nowy użytkownik od rejestracji do strony głównej w ≤ 2 min; po onboardingu widzi cel kcal zgodny z §3.
- Dodanie produktu ze skanera: od otwarcia kamery do dodania wpisu ≤ 3 kliknięcia, gdy produkt jest w bazie.
- Wyszukiwanie „mleko lacia” i „mleko łaciate” zwraca ten sam produkt (unaccent + trigramy); odpowiedź < 200 ms przy 500 tys. produktów.
- Zmiana gramatury natychmiast aktualizuje kcal i makro wpisu, posiłku i dnia.
- Filtr Tydzień pokazuje 7 słupków (pon–niedz) z linią celu obowiązującego w danym dniu.
- Muzyka gra bez przerwy przy przechodzeniu między ekranami; „Nie chcę słuchać muzyki” całkowicie ukrywa odtwarzacz.
- Aplikacja instaluje się jako PWA na Androidzie (Chrome) i iOS (Safari) i otwiera dziennik offline.
- Na iPhonie skaner działa (fallback WASM), a zamiast suwaka głośności jest przycisk wyciszenia.


---

## 19. Wdrożenie (hosting — decyzja ostateczna)

Trzy darmowe usługi, wszystkie w **regionie UE (Frankfurt)** — ważne przy danych o zdrowiu (RODO):

| Część | Gdzie | Co tam działa |
|---|---|---|
| Frontend (PWA) | **Cloudflare Pages** | pliki z `client/` (zbudowane przez Vite), grafiki postaci, Service Worker + przekaźnik `/api/*` (Pages Functions) |
| Backend (API) | **Render** — Free Web Service, region Frankfurt | Node.js + Express z `server/` |
| Baza danych | **Neon** — Free plan, region AWS Frankfurt (eu-central-1) | PostgreSQL (pg_trgm, unaccent, citext, pgcrypto) |

Muzyka (Jamendo/Radio Browser) i zdjęcia produktów (Open Food Facts) idą bezpośrednio z telefonu do tych serwisów — nie przez nasz serwer.

### 19.1 Jeden adres dla aplikacji (przekaźnik `/api`)

Frontend i API muszą być widoczne dla przeglądarki pod **tym samym adresem**, inaczej Safari na iOS zablokuje ciasteczko sesji. Dlatego przeglądarka woła zawsze `https://<app>.pages.dev/api/...`, a Cloudflare Pages Function przekazuje zapytanie do Rendera:

```js
// client/functions/api/[[path]].js
export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const target = env.API_ORIGIN + url.pathname + url.search; // API_ORIGIN = https://msj-fit-api.onrender.com
  const headers = new Headers(request.headers);
  headers.set('X-Forwarded-Host', url.host);
  headers.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') || '');
  headers.set('X-Proxy-Secret', env.PROXY_SECRET);
  const init = { method: request.method, headers, redirect: 'manual' };
  if (!['GET', 'HEAD'].includes(request.method)) init.body = request.body;
  return fetch(target, init);
}
```

- Backend przyjmuje zapytania **tylko z nagłówkiem `X-Proxy-Secret`** (middleware; wyjątek: `GET /healthz`).
- Express: `app.set('trust proxy', true)`; limit prób logowania liczy po `X-Forwarded-For`.
- Ciasteczko sesji: `HttpOnly; Secure; SameSite=Lax; Path=/`, **bez atrybutu `Domain`** (należy do adresu Pages).
- Backend **nie serwuje** plików frontendu — tylko `/api/*` i `/healthz`.
- Jeśli kiedyś będzie własna domena (np. `msjfit.pl`), podpina się ją do Cloudflare Pages i nic więcej się nie zmienia.

### 19.0 Repozytorium Git (najpierw)

Całość trzymamy we **własnym repozytorium na GitHubie** (prywatne). Render i Cloudflare Pages wdrażają aplikację prosto z niego — każdy `git push` na gałąź `main` automatycznie aktualizuje backend i frontend.

1. Claude Code na starcie projektu: `git init`, pierwszy commit ze szkieletem (etap 1), gałąź `main`.
2. Na GitHubie: nowe **prywatne** repozytorium `msj-fit` → `git remote add origin ...` → `git push -u origin main`.
3. Praca: osobny commit (lub gałąź + pull request) na każdy etap z §17, z czytelnym opisem po polsku.
4. `.gitignore` musi zawierać co najmniej:
   ```
   node_modules/
   dist/
   .env
   .env.*
   !.env.example
   data/off-dump/        # zrzut Open Food Facts (kilka GB) — nie trafia do repo
   *.raw
   *.bin
   .DS_Store
   ```
5. **Sekrety nigdy w repo** (`DATABASE_URL`, `SESSION_SECRET`, `PROXY_SECRET`, `EMAIL_API_KEY`) — tylko w `.env` lokalnie i w ustawieniach Rendera/Cloudflare. W repo jest wyłącznie `.env.example` z pustymi wartościami.
6. Grafiki postaci (`client/public/avatars/*.webp`, ok. 1,6 MB łącznie) **są** w repo. Skrypty generatora z `msj-fit-avatars.zip` można dodać do `tools/avatar-generator/`.
7. Opcjonalnie GitHub Actions: przy każdym pushu `npm test` (testy kalkulatora i API) — wdrożenie na Renderze/Cloudflare startuje niezależnie.

### 19.2 Neon (baza)

1. Konto na neon.com → nowy projekt `msj-fit`, region **AWS Europe Central 1 (Frankfurt)**, Postgres 16+.
2. Skopiuj connection string (z `?sslmode=require`) → zmienna `DATABASE_URL`.
3. Migracje uruchamiamy **lokalnie** wskazując na Neon: `DATABASE_URL=... npm run migrate`.
4. Import produktów też lokalnie: `DATABASE_URL=... node server/scripts/import-off.js` i `import-basic-foods.js`.
   - Limit darmowego planu: **1 GB na projekt**. Import OFF ma zapisywać tylko kolumny z tabeli `products` (bez surowego JSON-a) i na końcu wypisać rozmiar bazy (`SELECT pg_size_pretty(pg_database_size(current_database()))`). Cel: produkty + indeksy < 600 MB, żeby zostało miejsce na dane użytkowników.
   - Po przekroczeniu limitu zapisy przestają działać — dodaj w backendzie log ostrzegawczy, gdy baza przekroczy 850 MB (sprawdzane raz dziennie).
5. Połączenia: pula `pg` z `max: 5`, `idleTimeoutMillis: 10000`; Neon usypia bazę po 5 min bezczynności — pierwsze zapytanie po uśpieniu jest wolniejsze, kod musi to tolerować (timeout połączenia 10 s, jedno ponowienie).

### 19.3 Render (backend)

`render.yaml` w katalogu głównym:

```yaml
services:
  - type: web
    name: msj-fit-api
    runtime: node
    plan: free
    region: frankfurt
    rootDir: server
    buildCommand: npm ci
    startCommand: node index.js
    healthCheckPath: /healthz
    envVars:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        sync: false
      - key: SESSION_SECRET
        generateValue: true
      - key: PROXY_SECRET
        sync: false
      - key: APP_ORIGIN
        sync: false        # np. https://msj-fit.pages.dev
      - key: OFF_USER_AGENT
        value: MSJFit/0.1 (kontakt@twojadomena.pl)
      - key: EMAIL_API_KEY
        sync: false
```

- Darmowa usługa **usypia się po 15 min bez ruchu**, wybudzenie trwa ok. minuty. Frontend musi to obsłużyć: przy pierwszym zapytaniu, które trwa > 2 s, pokazać pasek „Łączę z serwerem…”, a dane z IndexedDB wyświetlać od razu (§12).
- Pliki na dysku Rendera znikają przy restarcie — niczego tam nie zapisujemy (wszystko w Postgresie).
- Porty SMTP są zablokowane → e-maile przez HTTP API (§13).

### 19.4 Cloudflare Pages (frontend)

1. Cloudflare dashboard → Workers & Pages → Create → Pages → połącz to samo repozytorium z GitHuba.
2. Ustawienia buildu: root `client`, komenda `npm ci && npm run build`, katalog wyjściowy `dist`.
3. Zmienne środowiskowe (Settings → Variables): `API_ORIGIN` = adres usługi z Rendera, `PROXY_SECRET` = ta sama wartość co na Renderze.
4. `client/_headers` — CSP (§13) i `Cache-Control` (`/sw.js` bez cache; `/assets/*` i `/avatars/*` długi cache).
5. Adres aplikacji: `https://msj-fit.pages.dev` — ten link dostają użytkownicy; z niego instalują PWA.

### 19.5 Kolejność pierwszego wdrożenia

0. GitHub: prywatne repozytorium `msj-fit` z kodem (§19.0).
1. Neon: projekt + migracje + import produktów.
2. Render: New → Blueprint → wybierz repo z GitHuba (czyta `render.yaml`), uzupełnij sekrety, sprawdź `GET /healthz`.
3. Cloudflare Pages: deploy frontendu, ustawienie `API_ORIGIN` i `PROXY_SECRET`.
4. Test na telefonach: rejestracja i logowanie na iPhonie (Safari) i Androidzie (Chrome), instalacja PWA, skaner, muzyka, praca offline.

### 19.6 Kiedy przestanie wystarczać darmowy plan

- Uśpiony backend przeszkadza użytkownikom → płatny plan Rendera (bez usypiania).
- Baza zbliża się do 1 GB → płatny plan Neona (płatność za faktycznie zużyte miejsce).
- Zmiana planów nie wymaga zmian w kodzie.
