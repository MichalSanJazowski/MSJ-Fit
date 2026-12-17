# MSJ Fit

A calorie-counting app (web + installable PWA for Android/iOS), similar in spirit to MyFitnessPal: food diary, macros,
barcode scanner, statistics, goals and weight tracking, activity tracking (manual or via Garmin Connect), a music player,
and offline support. The UI is in Polish.

**Stack:** frontend — vanilla JS (ES modules) + Web Components + Vite · backend — Node.js + Express 5 ·
database — PostgreSQL 16 (`pg_trgm`, `unaccent`, `citext`); local development uses an installed PostgreSQL (or the embedded PGlite, so no Docker is required).

## Architecture

```
shared/        pure functions (calorie calculator, activity/MET helpers, constants) used by both client and server
server/        routes/ (thin HTTP layer) → services/ (business logic) → db/ ; lib/, middleware/, scripts/
client/src/    lib/ (utilities) → store / api / offline / router (core) → components/ + ui/ → views/ (lazy-loaded)
               music/ (swappable MusicProvider: Jamendo / Radio Browser), scanner/ (BarcodeDetector + WASM in a worker)
tests/         unit tests (node:test)
tools/         dev database, icon and avatar generators
```

Principles: views are separate modules loaded on demand; music providers are swappable (`MUSIC_PROVIDER`);
calculation logic is shared and unit-tested; SQL migrations live in `server/db/migrations/`.

## Local development

```bash
npm run install:all
npm run dev                     # API on :3000 + Vite on :5173 (needs a running PostgreSQL, see DATABASE_URL in .env)
npm run migrate && npm run seed:basic && npm run seed:dev   # first run only
# No PostgreSQL installed? Use `npm run dev:pglite` (embedded PGlite on :5432, needs DB_POOL_MAX=1;
# migrations and basic foods are applied automatically).
```

Create a `.env` file in the project root (see [Environment variables](#environment-variables)); at minimum set
`SESSION_SECRET` to any long random string. Migrations are applied automatically by the dev database; to run them
manually use `npm run migrate`.

Demo account (after `seed:dev`): `demo@msjfit.local` / `demo-haslo-12345`.

Any PostgreSQL works: a local install (`createdb msjfit`, `DATABASE_URL=postgres://postgres:<password>@127.0.0.1:5432/msjfit`, URL-encode
special characters in the password, e.g. `@` → `%40`) or Docker (`docker compose up -d db`,
`DATABASE_URL=postgres://msjfit:msjfit@localhost:5432/msjfit`). The PGlite fallback (`npm run dev:pglite`) needs port 5432
free and `DB_POOL_MAX=1`.

Music: Radio Browser works without any key. For Jamendo set `VITE_JAMENDO_CLIENT_ID` (non-commercial use only).

## Themes

Appearance = mode (system / light / dark) × palette. Default is the wood family — Orzech (walnut + brass, default), Bór (pine), Dąb (oak + clay), Brzoza (birch + sage) — with a grain texture on the app frame and paper noise on cards; classic colour palettes (Fiolet, Ocean, Szmaragd, Zachód, Róża, Grafit) are also available. Typography: Fraunces (headings, numerals) + Figtree (text), self-hosted via @fontsource. The single source of truth is `shared/themes.js`; the CSS in `client/src/styles/themes.css` is generated — after changing a palette run `node tools/build-themes.js` (`--report` prints WCAG contrast ratios; the build fails if a palette drops below the thresholds, and a unit test checks the file is up to date). The choice is stored in `profiles.theme` / `profiles.palette` (migration 008) and in localStorage; `client/public/theme-init.js` applies it before first paint (CSP forbids inline scripts). Switching uses a circular View Transition (fallback: colour fade; both disabled with `prefers-reduced-motion`).

## Training plans and calculators

`/plans`: 9 ready-made running and gym plans (`shared/training-plans.js`) and calculators (pace, race prediction, 1RM, plates, heart-rate zones) in `shared/training.js`. Strength levels use bodyweight-ratio tables from strengthlevel.com (five tiers, Beginner → Elite); they are indicative norms, not medical advice.

## Voice notifications

After a newly logged strength workout the narrator adds a flirty compliment (`shared/praise.js`). By default the narrator's gender is the opposite of the user's sex (female voice for men, male voice for women; overridable in Profile).

New badges, level-ups and the “Piona od Michała” award are announced (default style “Zmysłowy”: female Polish voice, slower, lower, softer, sentence-by-sentence with pauses; styles selectable in Profile) with a chime and a Polish text-to-speech voice (browser Web Speech API — runs on the device, nothing is sent to a server; text from `shared/announce.js`). It can be switched off in Profile → Powiadomienia (`profiles.voice_notifications`, migration 010). If the OS has no Polish voice the browser falls back to its default.

### Studio-quality voices (ElevenLabs, optional)

Only pre-generated studio clips are played (browser/system voices were removed — they sound artificial). Generate the MP3 clips once: put `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_FEMALE`, `ELEVENLABS_VOICE_MALE` in `.env` (see `.env.example`), check size with `npm run voice:list`, then `npm run voice:generate -- --pack sultry` (one pack = both genders ≈ 8.8k characters). Clips land in `client/public/voice/` with a `manifest.json`; the app plays them per sentence (no API key and no network calls at runtime) and skips any sentence without a clip; Profile lists only the styles that have clips for the chosen narrator. Packs correspond to the voice styles in Profile (`shared/voice-packs.js`); per-pack voices come from `ELEVENLABS_VOICE_<GENDER>_<PACK>` (e.g. `ELEVENLABS_VOICE_FEMALE_HUSKY`). After a new manual activity the narrator plays a compliment matched to the activity type (strength, run, ride, swim, walk, yoga, cardio — `shared/praise.js`); after adding texts, re-run `voice:generate` (existing clips are reused).

## Tests

```bash
npm test            # unit tests (node:test)
```

## Avatar

The 3D avatar (three.js, `client/src/components/avatar3d.js`) renders textured human models from
`client/public/avatars/3d/{male,female}-{slim,average,athletic,heavy}.glb` (~2.6–3 MB each: 200k triangles, WebP textures, meshopt
compression). If WebGL is unavailable
the app falls back to the 72-frame WebP sprite strips in `client/public/avatars/`.

Source models (Meshy GLB, ~45 MB each) live in `Body models/` (git-ignored). To regenerate the web versions after adding or
replacing a source model:

```bash
node tools/avatar-generator/optimize-glb.js            # all models; options: --tris=200000 --color=2048 --normal=2048 --uvw=12 --only=male-slim
```

Then bump `MODEL_VERSION` in `avatar3d.js` to bypass the service-worker cache. Users can change their body type from the
Home screen (button under the avatar) or from Profile.

## Product data

- `npm run seed:basic` — ~200 basic foods (approximate values based on USDA data).
- **Live search:** when a query returns fewer than 8 local results, the server queries Open Food Facts
  (Search-a-licious) and stores the results in the database, so branded products (e.g. Polish brands) are found like in MFP.
  Disable with `OFF_LIVE_SEARCH=0`.
- `npm run import:brands` — warm-up: ~200 popular Polish brands and products (resumable, safe to run repeatedly).
- `npm run import:off-api` — full import of products sold in Poland via the Open Food Facts API (~40k products,
  resumable; the API sometimes answers 503/401, the script retries with backoff).
- `npm run import:off --prefix server -- --download` — Open Food Facts full data dump (several GB).

Open Food Facts data is licensed under the ODbL.

## Activity and Garmin Connect

The Activity panel on the Home screen works **without Garmin**: steps and workouts can be entered manually, and calories
are estimated from MET values. Optionally, connect Garmin Connect: Profile → Activity & Garmin Connect → paste your
**Personal API key** (Garmin Connect → Settings → Integrations → Personal API key).

Synced data: workouts (distance, pace, heart rate, elevation, training effect), daily steps with your step goal, calories,
resting heart rate, Body Battery, intensity minutes, stress, floors climbed and VO₂ max. The key is stored encrypted
(AES-256-GCM, derived from `ENCRYPTION_KEY` or `SESSION_SECRET`) and is never sent back to the browser. Garmin only
returns what your device records (for example sleep, weight or HRV may be empty). Keys expire; Garmin sends a reminder
by e-mail shortly before.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string (for PGlite use the URL printed by `dev:pglite`) |
| `DB_POOL_MAX`, `DB_IDLE_MS` | Connection pool size / idle timeout (PGlite: `DB_POOL_MAX=1`) |
| `SESSION_SECRET` | Secret for signing sessions (required) |
| `ENCRYPTION_KEY` | Optional; encrypts stored Garmin API keys (falls back to `SESSION_SECRET`) |
| `PROXY_SECRET` | Shared secret between the Cloudflare proxy and the API |
| `APP_ORIGIN` | Public URL of the app (CORS, links in e-mails) |
| `OFF_USER_AGENT` | User-Agent sent to Open Food Facts |
| `OFF_LIVE_SEARCH` | `0` disables live Open Food Facts lookups |
| `EMAIL_API_KEY`, `EMAIL_FROM` | Transactional e-mail (password reset) |
| `GARMIN_PERSONAL_API_BASE_URL` | Garmin API base URL override (rarely needed) |
| `VITE_JAMENDO_CLIENT_ID` | Optional Jamendo client id for the music player |

## Deployment

Neon (database) → Render (API, `render.yaml`) → Cloudflare Pages (root `client`, build `npm ci && npm run build`,
output directory `dist`, variables `API_ORIGIN` and `PROXY_SECRET`). Run migrations against the production database with
`DATABASE_URL=... npm run migrate`.

### Alternative: Vercel instead of Cloudflare Pages

Import the repo, set **Root Directory** to `client` (keep "Include source files outside of the Root Directory" enabled — `shared/` lives above it).
Framework preset Vite; build and output come from `client/vercel.json` (`npm run build` → `dist`). The same file carries the security headers
(equivalent of `client/public/_headers`) and the SPA fallback. `client/api/proxy.js` (reached through a rewrite) is the `/api/*` proxy (equivalent of the Cloudflare function).
Project env vars: `API_ORIGIN` (e.g. `https://msj-fit-api.onrender.com`) and `PROXY_SECRET` (same value as on the backend); set the backend's `APP_ORIGIN` to the Vercel URL.

### Backend on Vercel (instead of Render)

The Express API can run as a single Vercel Function: create a **second Vercel project** from the same repo with **Root Directory** `server`
(keep "Include source files outside of the Root Directory" enabled — the server imports `shared/`). `server/api/index.js` exports the app and
`server/vercel.json` rewrites every path to it. Env vars: `DATABASE_URL` (Neon **pooled** string), `PROXY_SECRET`, `APP_ORIGIN` (frontend URL),
`SESSION_SECRET` (long random string), `OFF_USER_AGENT`. Then point the frontend project's `API_ORIGIN` at this project's production URL.
`/api/healthz` (through the frontend) confirms that the proxy secret matches.

## Disclaimer

Nutrition and calorie figures are estimates and not medical advice.
