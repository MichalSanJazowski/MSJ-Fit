import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}
export const badRequest = (message, fields) => new AppError(400, 'VALIDATION', message, fields);
export const unauthorized = (message = 'Wymagane logowanie') => new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'Brak dostępu') => new AppError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Nie znaleziono') => new AppError(404, 'NOT_FOUND', message);
export const conflict = (message, code = 'CONFLICT') => new AppError(409, code, message);

/** Zamienia ZodError na { pole: komunikat }. */
export function zodFields(err) {
  const fields = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: { code: 'VALIDATION', message: 'Nieprawidłowe dane', fields: zodFields(err) },
    });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) },
    });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'VALIDATION', message: 'Niepoprawny JSON' } });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'TOO_LARGE', message: 'Zbyt duże zapytanie' } });
  }
  console.error('[błąd]', req.method, req.originalUrl, err);
  const dbDown = ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', '57P01', '08006', '08001'].includes(err?.code)
    || err?.errors?.some?.((e) => e?.code === 'ECONNREFUSED');
  if (dbDown) {
    return res.status(503).json({ error: { code: 'DB_UNAVAILABLE', message: 'Baza danych jest niedostępna. Spróbuj za chwilę.' } });
  }
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Błąd serwera' } });
}
