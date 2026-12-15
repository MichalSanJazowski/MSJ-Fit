import { isValidEan } from '@shared/nutrition-calc.js';

/** Rozwija UPC-E (8 cyfr) do UPC-A (12 cyfr). */
export function expandUpcE(code) {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [n, x1, x2, x3, x4, x5, x6, c] = code.split('');
  let body;
  if ('012'.includes(x6)) body = `${n}${x1}${x2}${x6}0000${x3}${x4}${x5}`;
  else if (x6 === '3') body = `${n}${x1}${x2}${x3}00000${x4}${x5}`;
  else if (x6 === '4') body = `${n}${x1}${x2}${x3}${x4}00000${x5}`;
  else body = `${n}${x1}${x2}${x3}${x4}${x5}0000${x6}`;
  return body + c;
}

/**
 * Normalizuje odczyt z dekodera. Zwraca { code } (poprawny EAN/UPC), { invalid: true } (zła suma kontrolna)
 * albo null (nie jest kodem produktu).
 */
export function normalizeBarcode(text, format = '') {
  const digits = String(text).replace(/\D/g, '');
  const f = String(format).toLowerCase().replace(/[-_]/g, '');
  if (f === 'upce' || (digits.length === 8 && f.includes('upc'))) {
    const a = expandUpcE(digits);
    return a && isValidEan(a) ? { code: a } : { invalid: true };
  }
  if (![8, 12, 13].includes(digits.length)) return null;
  return isValidEan(digits) ? { code: digits } : { invalid: true };
}
