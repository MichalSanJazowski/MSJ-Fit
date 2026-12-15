// Polityka prywatności i „O aplikacji” (licencje: ODbL, MakeHuman CC0, Creative Commons).
import { html, el } from '../lib/dom.js';
import { APP_NAME } from '../config.js';
import { DISCLAIMER } from '../lib/labels.js';

const privacy = html`
  <h1>Polityka prywatności</h1>
  <p class="muted small">Wersja robocza — uzupełnij dane administratora przed publicznym uruchomieniem.</p>
  <section class="card stack"><h2>Kto przetwarza dane</h2><p>Administratorem danych jest <b>[imię i nazwisko / nazwa podmiotu, adres, e-mail kontaktowy]</b>.</p></section>
  <section class="card stack"><h2>Jakie dane zbieramy</h2>
    <p>Adres e-mail, imię, hasło (przechowywane wyłącznie jako skrót argon2id), płeć, data urodzenia, wzrost, waga i jej historia, cel, poziom aktywności, typ sylwetki, dziennik żywieniowy, ulubiony gatunek muzyczny oraz ustawienia aplikacji.</p>
    <p><b>Waga i dieta to dane o zdrowiu</b> — szczególna kategoria danych (art. 9 RODO). Przetwarzamy je wyłącznie na podstawie Twojej <b>wyraźnej zgody</b> (art. 9 ust. 2 lit. a), udzielonej w trakcie rejestracji.</p></section>
  <section class="card stack"><h2>Cel i podstawa</h2><p>Dane służą wyłącznie do działania aplikacji: liczenia zapotrzebowania, prowadzenia dziennika i statystyk. Nie sprzedajemy ich i nie używamy do reklam.</p></section>
  <section class="card stack"><h2>Gdzie są przechowywane</h2><p>Baza danych: Neon (region UE, Frankfurt). Serwer aplikacji: Render (Frankfurt). Frontend: Cloudflare Pages. Muzyka i zdjęcia produktów ładowane są bezpośrednio z serwisów Jamendo / Radio Browser / Open Food Facts, które mogą widzieć Twój adres IP.</p></section>
  <section class="card stack"><h2>Twoje prawa</h2><p>Możesz w każdej chwili <b>pobrać wszystkie swoje dane</b> (Profil → „Pobierz moje dane”) oraz <b>usunąć konto</b> razem ze wszystkimi danymi (Profil → „Usuń konto”). Masz też prawo do sprostowania danych, ograniczenia przetwarzania i skargi do Prezesa UODO. Zgodę możesz wycofać, usuwając konto.</p></section>
  <section class="card stack"><h2>Ciasteczka</h2><p>Używamy jednego ciasteczka sesyjnego (HttpOnly, Secure) niezbędnego do logowania. Nie stosujemy ciasteczek analitycznych ani reklamowych. Aplikacja zapisuje też dane w pamięci przeglądarki (IndexedDB/localStorage) na potrzeby pracy offline.</p></section>
  <section class="card stack"><h2>Zastrzeżenie</h2><p>${DISCLAIMER} Aplikacja jest przeznaczona dla osób pełnoletnich.</p></section>`;

const about = html`
  <h1>O aplikacji</h1>
  <section class="card stack"><h2>${APP_NAME}</h2><p>Licz kalorie i makroskładniki, skanuj kody kreskowe, śledź wagę i postępy. ${DISCLAIMER}</p></section>
  <section class="card stack"><h2>Dane i licencje</h2>
    <p><b>Dane produktów: Open Food Facts, licencja ODbL.</b> Baza produktów pochodna od Open Food Facts pozostaje otwarta na tej samej licencji. <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">openfoodfacts.org</a></p>
    <p>Produkty podstawowe: USDA FoodData Central (domena publiczna).</p>
    <p>Muzyka: utwory na licencjach Creative Commons (Jamendo) — autor i licencja widoczne w odtwarzaczu — oraz stacje z katalogu Radio Browser.</p>
    <p>Model sylwetki: MakeHuman (licencja CC0).</p></section>
  <p><a href="/privacy">Polityka prywatności</a></p>`;

export default function legal(ctx) {
  return el(ctx.path === '/privacy' ? privacy : about, 'div', 'page');
}
