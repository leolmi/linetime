/** Versione web (nx build web -c production,webapp): dati sul server con accesso social. */
export const BACKEND: 'local' | 'api' = 'api';
/** L'API sta sullo stesso indirizzo della web app (in sviluppo tramite il proxy di `nx serve`). */
export const API_BASE = '/api';
