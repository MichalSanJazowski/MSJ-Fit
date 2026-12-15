import { config } from '../config.js';

/** Wysyłka przez HTTP API (Resend) — darmowy Render blokuje SMTP. Bez klucza: tylko log (dev). */
export async function sendEmail({ to, subject, text, html }) {
  if (!config.emailApiKey) {
    console.log(`[e-mail:dev] do: ${to}\n  temat: ${subject}\n  ${text}`);
    return { ok: true, dev: true };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.emailApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: config.emailFrom, to, subject, text, html }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Wysyłka e-mail nie powiodła się: HTTP ${res.status}`);
  return { ok: true };
}

export function resetPasswordEmail(link) {
  const text = `Cześć!\n\nAby ustawić nowe hasło w MSJ Fit, otwórz ten link (ważny 1 godzinę):\n${link}\n\nJeśli to nie Ty, zignoruj tę wiadomość.`;
  const html = `<p>Cześć!</p><p>Aby ustawić nowe hasło w MSJ Fit, kliknij: <a href="${link}">ustaw nowe hasło</a> (link ważny 1 godzinę).</p><p>Jeśli to nie Ty, zignoruj tę wiadomość.</p>`;
  return { subject: 'MSJ Fit — ustaw nowe hasło', text, html };
}
