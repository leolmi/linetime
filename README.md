# linetime

Calcolo dei tempi di produzione (prodotti base, accessori, prodotti finiti). App desktop per
Windows: [Neutralino](https://neutralino.js.org) + Angular, monorepo Nx.

- **Dati**: file di testo nella cartella dell'utente, `%APPDATA%\linetime\` (`catalog.json`,
  `settings.json`; al salvataggio la versione precedente resta in `.bak`). Nessun login.
- **Aggiornamenti**: l'app legge l'ultima release GitHub di `leolmi/linetime`
  (`manifest.json` + zip), la scarica e si sostituisce (vedi `apps/web/src/app/core/desktop/`).

## Comandi

| Comando | Uso |
|---|---|
| `npx nx serve web` | app nel browser (dati in localStorage) |
| `npm run desktop` | finestra Neutralino collegata a `nx serve web` |
| `npm run package` | `release/linetime/linetime.exe` + pacchetto di aggiornamento (zip + `manifest.json`) |
| `npm run release` | pubblica il pacchetto come release GitHub `v<versione>` (GitHub CLI) |
| `npx nx run-many -t test,lint,typecheck` | verifiche |

La versione dell'app è in `neutralino.config.json`: va aumentata prima di `package`/`release`.
Neutralino non è installato qui: `scripts/neu.mjs` usa il CLI `neu` di `../edimus`, i binari
6.10.0 in `bin/` (non versionata) sono copiati da edimus e il client è
`apps/web/public/neutralino.js` (da `@neutralinojs/lib` 6.10.0). `tokenSecurity` resta `none`:
con `one-time` il client non si collega.

`apps/api` (NestJS + MongoDB, login via PIN) è la vecchia versione web, al momento non usata:
si riattiva con `BACKEND = 'api'` in `apps/web/src/app/core/env.ts`.
