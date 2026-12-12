/** Dove stanno i dati: 'local' = file sul PC (app desktop), 'api' = server con login (versione web, env.web.ts). */
export const BACKEND: 'local' | 'api' = 'local';
/** Base URL dell'API (solo con BACKEND 'api'). In sviluppo passa dal proxy di `nx serve`. */
export const API_BASE = '/api';
