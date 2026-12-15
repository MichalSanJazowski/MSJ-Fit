# MSJ Fit

Aplikacja do liczenia kalorii (web + PWA na Android/iOS): dziennik, makroskładniki, skaner kodów kreskowych,
statystyki, cele i waga, odtwarzacz muzyki, praca offline. Specyfikacja: [SPEC.md](SPEC.md).

**Stack:** frontend — czysty JS (ES modules) + Web Components + Vite · backend — Node.js + Express 5 · baza — PostgreSQL 16 (`pg_trgm`, `unaccent`, `citext`).

## Architektura

```
shared/        czyste funkcje (kalkulator kalorii, stałe) — używane przez client i server
server/        routes/ (HTTP, cienkie) → services/ (logika) → db/ ; lib/, middleware/, scripts/
client/src/    lib/ (narzędzia) → store/api/offline/router (rdzeń) → components/ + ui/ → views/ (leniwie ładowane)
               music/ (MusicProvider: Jamendo / Radio Browser), scanner/ (BarcodeDetector + WASM w workerze)
tests/         unit (node:test), api (prawdziwy Postgres przez PGlite), e2e (Playwright)
```
Zasady: widoki to osobne moduły ładowane na żądanie; dostawcy muzyki wymienialni (`MUSIC_PROVIDER`);
logika liczenia współdzielona i testowana; migracje SQL w `server/db/migrations/`.

## Uruchomienie lokalne

```bash
npm run install:all
cp .env.example .env            # uzupełnij SESSION_SECRET (dowolny losowy ciąg)
npm run dev                     # baza PGlite (bez Dockera) + API :3000 + Vite :5173
npm run migrate && npm run seed:basic && npm run seed:dev   # w drugim terminalu, gdy działa dev:db
```
Konto demo: `demo@msjfit.local` / `demo-haslo-12345`. Zamiast PGlite możesz użyć `docker compose up -d db`
(wtedy w `.env` ustaw `DATABASE_URL=postgres://msjfit:msjfit@localhost:5432/msjfit` i usuń `DB_POOL_MAX`).

Muzyka: bez klucza gra Radio Browser. Dla Jamendo ustaw `VITE_JAMENDO_CLIENT_ID` (tylko zastosowania niekomercyjne).

## Testy

```bash
npm test            # unit + API (PGlite)
npm run test:e2e    # Playwright (mobile + desktop); wymaga `npx playwright install chromium`
```

## Awatar

Sylwetki (ektomorfik / zwykła / mezomorfik / endomorfik, kobieta i mężczyzna) to 72-klatkowe paski WebP w `client/public/avatars/`,
wyrenderowane z siatki MakeHuman (CC0). Generator: `node tools/avatar-generator/build-avatars.js` (pobiera zasoby do
`tools/avatar-generator/.cache`, wymaga `sharp`). Typ sylwetki zmienisz na ekranie Start (przycisk pod awatarem) lub w Profilu.

## Dane produktów

- `npm run seed:basic` — ~200 produktów podstawowych (wartości przybliżone wg USDA).
- **Wyszukiwanie na żywo:** gdy fraza daje < 8 wyników lokalnych, serwer dopytuje Open Food Facts (Search-a-licious) i zapisuje
  wyniki w bazie (wyłączysz przez `OFF_LIVE_SEARCH=0`). Dzięki temu marki typu Mlekovita czy Bakalland działają jak w MFP.
- `npm run import:brands` — rozgrzewka: ~200 polskich marek i produktów (wznawialna, bezpieczna do wielokrotnego uruchamiania).
- `npm run import:off-api` — pełny import produktów sprzedawanych w Polsce przez API OFF (~40 tys., wznawialny; OFF czasem
  zwraca 503/401 — skrypt ponawia próby).
- `npm run import:off -- --download` — zrzut Open Food Facts (kilka GB). Dane OFF: licencja ODbL.

## Aktywność i Garmin Connect

Panel „Aktywność” na ekranie Start działa **bez Garmina** (ręczne kroki i treningi, kalorie szacowane z MET). Opcjonalnie:
Profil → Aktywność i Garmin Connect → wklej **Osobisty klucz API** (Garmin Connect → Ustawienia → Integracje → Osobisty klucz API).
Pobieramy treningi, kroki (z celem), kalorie, tętno spoczynkowe, Body Battery, minuty intensywne, stres, piętra i VO₂max.
Klucz jest szyfrowany w bazie (AES-256-GCM, klucz z `ENCRYPTION_KEY` lub `SESSION_SECRET`) i nigdy nie wraca do przeglądarki.
Garmin udostępnia te dane tylko, jeśli zegarek je zbiera (np. sen/waga/HRV mogą być puste). Klucz wygasa — Garmin przypomina e-mailem.

## Zmienne środowiskowe (dodatkowe)

`ENCRYPTION_KEY` (opcjonalny, szyfrowanie klucza Garmin), `OFF_LIVE_SEARCH` (`0` = wyłącz dopytywanie OFF),
`GARMIN_PERSONAL_API_BASE_URL` (zwykle niepotrzebne), `DB_POOL_MAX` / `DB_IDLE_MS` (pula połączeń; dev na PGlite: 1).

## Wdrożenie

Neon (baza) → Render (`render.yaml`) → Cloudflare Pages (root `client`, `npm ci && npm run build`, katalog `dist`,
zmienne `API_ORIGIN` i `PROXY_SECRET`). Szczegóły: SPEC §19. Migracje: `DATABASE_URL=... npm run migrate`.
