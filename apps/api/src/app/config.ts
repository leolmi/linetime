/** Configurazione letta dalle variabili d'ambiente (a runtime, dopo il caricamento del file .env). */
export function config() {
  const env = process.env;
  const list = (v?: string) =>
    (v ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  return {
    mongoUri: env['MONGODB_URI'] ?? 'mongodb://127.0.0.1:27017/linetime',
    jwtSecret: env['JWT_SECRET'] ?? 'dev-secret-change-me',
    /** Durata del token in giorni. */
    jwtDays: Number(env['JWT_DAYS'] ?? 30),
    /** Email autorizzate ad accedere (separate da virgola). */
    allowedEmails: list(env['ALLOWED_EMAILS']),
    corsOrigins: list(env['CORS_ORIGIN']),
    smtp: {
      host: env['SMTP_HOST'],
      port: Number(env['SMTP_PORT'] ?? 587),
      user: env['SMTP_USER'],
      pass: env['SMTP_PASS'],
      from: env['MAIL_FROM'] ?? env['SMTP_USER'],
    },
  };
}
