/** Dove stanno i dati: 'local' = file sul PC (app desktop), 'api' = server con login (apps/api). */
export const BACKEND: 'local' | 'api' = 'local';
/** Base URL dell'API (solo con BACKEND 'api'). In sviluppo passa dal proxy di `nx serve`; in produzione sostituito da env.prod.ts. */
export const API_BASE = '/api';
