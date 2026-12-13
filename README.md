# linetime

App desktop per Windows che calcola i **tempi di produzione** di articoli di pelletteria e
accessori moda (zaini, borse, valige, cinture, portafogli…): si definiscono una volta i
prodotti base e le parti, poi si assemblano i prodotti finiti e se ne leggono i tempi totali.

![home](docs/linetime_home.png)

## Come funziona

- **Prodotti base**: ognuno è un albero di categorie da 1 a 5 livelli (es. *Zaino → Medio →
  Variante B*). Ogni elemento può essere **vuoto** (ancora da decidere), **categoria** (ha dei
  figli) oppure **foglia** (ha un tempo).
- **Parti**: lavorazioni aggiuntive (tasche, organizer, imbottiture…) organizzate a loro volta
  per categorie. Una parte può essere generica oppure compatibile solo con certi prodotti o
  categorie, e in quel caso vale per tutte le foglie sottostanti.
- **Laboratori**: un elemento può avere più tempi, uno per laboratorio.
- **Assemblaggio**: si sceglie una foglia del prodotto base e ci si trascinano le parti
  (anche più volte). Il laboratorio si sceglie riga per riga, oppure con le scorciatoie
  *Tempo minore* / *Meno laboratori*.
- **Repertorio**: i prodotti finiti salvati compaiono in Home, con il tempo totale, il dettaglio
  e il numero di laboratori coinvolti. La ricerca accetta frasi come
  *"gli zaini che usano almeno un organizer"*.

I tempi sono in ore:minuti (i secondi sono facoltativi). L'interfaccia ha tema chiaro/scuro e
la scelta della lingua. Dal menu impostazioni si possono caricare dati di prova.

## Installazione e aggiornamenti

Si scarica `linetime.exe` dall'ultima [release](https://github.com/leolmi/linetime/releases).
L'app controlla da sola le nuove release, le scarica e si sostituisce.

I dati restano sul PC, in `%APPDATA%\linetime\` (`catalog.json`, `settings.json`). A ogni
salvataggio la versione precedente viene conservata in `.bak`. Non serve nessun account.

L'app desktop è solo locale: non ha server, database né login, e l'unico accesso alla rete è il
controllo degli aggiornamenti sulle release GitHub.

## Versione web

Stessa interfaccia, con i dati su MongoDB e l'accesso con Google, Facebook o Instagram
(Instagram: solo account professionali). Ogni utente ha il proprio catalogo; con
`ALLOWED_USERS` (nomi Gmail senza `@gmail.com`, email o `provider:id`, separati da virgola;
vuoto o `*` = tutti) si limita l'accesso. Il server (`apps/api`) serve sia
l'API (`/api`) sia la web app compilata.

1. `apps/api/.env` da `apps/api/.env.example` (MongoDB, `JWT_SECRET`, `PUBLIC_URL`, chiavi dei provider).
2. Su ogni provider registrare l'URL di ritorno `<PUBLIC_URL>/api/auth/<google|facebook|instagram>/callback`.
3. Sviluppo: `npx nx serve api` + `npx nx serve web -c webapp` (con `PUBLIC_URL=http://localhost:4200`).
4. Produzione: `npx nx build web -c webapp` (→ `dist/apps/webapp`) e `npx nx build api`, poi
   `node dist/apps/api/main.js` con le variabili d'ambiente.

## Sviluppo

Monorepo [Nx](https://nx.dev): Angular 22 + [Neutralino](https://neutralino.js.org) 6.10.

| Percorso | Contenuto |
|---|---|
| `apps/web` | interfaccia Angular (pagine, componenti, servizi desktop e di aggiornamento) |
| `libs/shared` | modello dati, calcolo tempi, validazione, ricerca, dati di prova |
| `apps/api` | server della versione web (NestJS + MongoDB, accesso Google/Facebook/Instagram) |
| `scripts` | avvio di Neutralino, creazione del pacchetto, pubblicazione della release |

| Comando | Uso |
|---|---|
| `npm install` | dipendenze |
| `npx nx serve web` | app nel browser (dati in localStorage) |
| `npm run desktop` | finestra Neutralino collegata a `nx serve web` |
| `npx nx run-many -t test,lint,typecheck` | verifiche |
| `npm run package` | `release/linetime/linetime.exe` + pacchetto di aggiornamento (zip + `manifest.json`) |
| `npm run release` | pubblica il pacchetto come release GitHub `v<versione>` (richiede GitHub CLI) |

### Note

- La versione dell'app è in `neutralino.config.json` e va aumentata prima di
  `package`/`release`.
- Neutralino non viene installato come dipendenza: `scripts/neu.mjs` usa il CLI `neu` di
  `../edimus`, i binari 6.10.0 vanno copiati in `bin/` (cartella non versionata) e il client è
  `apps/web/public/neutralino.js` (da `@neutralinojs/lib` 6.10.0).
- `tokenSecurity` resta `none`, perché con `one-time` il client non si collega.
- Desktop o web si sceglie in compilazione: `env.ts`/`env.prod.ts` (locale) o `env.web.ts`
  (configurazioni `webapp` e `webapp-dev` di `web`).
