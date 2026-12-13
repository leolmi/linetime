/** Configurazione letta dalle variabili d'ambiente (a runtime, dopo il caricamento del file .env). */
export function config() {
  const env = process.env;
  const list = (v?: string) =>
    (v ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  const url = (v?: string) => (v ?? '').trim().replace(/\/+$/, '');
  const app = (id?: string, secret?: string) => (id && secret ? { id, secret } : null);
  return {
    mongoUri: env['MONGODB_URI'] || 'mongodb://127.0.0.1:27017/linetime',
    jwtSecret: env['JWT_SECRET'] || 'dev-secret-change-me',
    /** Durata della sessione in giorni. */
    jwtDays: Number(env['JWT_DAYS'] || 30),
    /**
     * Utenti ammessi, separati da virgola: nome Gmail (la parte prima di "@gmail.com"), email
     * completa o "provider:id" (es. instagram:1784...). Vuoto o "*" = chiunque, ognuno con i propri dati.
     */
    allowedUsers: list(env['ALLOWED_USERS']).map((u) => (u === '*' || u.includes('@') || u.includes(':') ? u : `${u}@gmail.com`)),
    /** Indirizzo pubblico del server (per gli URL di ritorno OAuth); vuoto = ricavato dalla richiesta. */
    publicUrl: url(env['PUBLIC_URL']),
    /** Dove si apre la web app dopo l'accesso; vuoto = stesso indirizzo del server. */
    webUrl: url(env['WEB_URL']),
    /** Cartella della web app compilata servita dal server; vuoto = dist/apps/webapp/browser se esiste. */
    webDir: env['WEB_DIR'] || '',
    corsOrigins: list(env['CORS_ORIGIN']),
    providers: {
      google: app(env['GOOGLE_CLIENT_ID'], env['GOOGLE_CLIENT_SECRET']),
      facebook: app(env['FACEBOOK_APP_ID'], env['FACEBOOK_APP_SECRET']),
      instagram: app(env['INSTAGRAM_APP_ID'], env['INSTAGRAM_APP_SECRET']),
    },
  };
}

export type Config = ReturnType<typeof config>;
