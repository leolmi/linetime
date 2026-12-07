import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TPipe } from '../core/i18n';
import { PrefsService } from '../core/prefs.service';
import { Icon } from '../ui/ui';

interface HelpSection {
  icon: string;
  title: string;
  items: string[];
}

/** Testi della guida, per lingua (tenuti qui per non appesantire il dizionario). */
const HELP: Record<'it' | 'en', HelpSection[]> = {
  it: [
    {
      icon: 'info',
      title: 'Cos’è linetime',
      items: [
        'Calcola i tempi di produzione dei prodotti: si definiscono una volta i prodotti base e le parti, poi si assemblano i prodotti finiti e se ne leggono i tempi totali.',
        'I tempi (minutaggio) appaiono come 3h09m; dalle impostazioni si possono mostrare i secondi (3h09m30s) o tenere tutto in minuti (189m). Nei campi si scrivono come h:mm o h:mm:ss (in minuti: min o min:ss).',
      ],
    },
    {
      icon: 'inventory_2',
      title: 'Anagrafica',
      items: [
        'Prodotti: ogni prodotto base è un albero di categorie fino a 5 livelli (es. Zaino → Medio → Variante B). Un elemento può essere vuoto (da decidere), categoria (contiene altri elementi) o variante (ha un tempo).',
        'Parti: lavorazioni aggiuntive (tasche, organizer, imbottiture…) organizzate per categorie. Eliminando una categoria le sue parti passano a quella superiore.',
        'Compatibilità: senza spunte una parte vale per tutti i prodotti; spuntando prodotti o categorie vale solo per quelli e per tutto ciò che contengono.',
        'Laboratori: servono quando una lavorazione ha più tempi, uno per laboratorio.',
      ],
    },
    {
      icon: 'construction',
      title: 'Assemblaggio',
      items: [
        'Trascina un prodotto base dall’elenco a destra (o fai clic su una sua variante), poi aggiungi le parti trascinandole o con un clic; si possono usare più volte.',
        'Per togliere una parte trascinala di nuovo nell’elenco. Cambiando prodotto base, le parti non compatibili vengono tolte.',
        'Il laboratorio si sceglie riga per riga, oppure con le scorciatoie Tempo minore (il più veloce per ogni riga) e Meno laboratori.',
        'Salva per aggiungere il prodotto al repertorio in Home.',
      ],
    },
    {
      icon: 'home',
      title: 'Home e ricerca',
      items: [
        'A sinistra l’elenco dei prodotti assemblati: un clic apre la scheda con tempo totale e dettaglio, Ctrl+clic ne apre più di una.',
        'Le schede aperte si possono stampare con Stampa.',
        'La ricerca accetta frasi, es. "gli zaini grandi che usano almeno un organizer": articoli e parole di collegamento si ignorano, le altre parole devono comparire nel prodotto, nella sua base o nelle sue parti (singolare o plurale va bene).',
      ],
    },
    {
      icon: 'settings',
      title: 'Impostazioni e dati',
      items: [
        'Dalla barra laterale: tema (chiaro, scuro, automatico), lingua, secondi, tempi solo in minuti, aggiornamenti, cartella dei dati, dati di prova.',
        'I dati di prova sostituiscono tutti i dati attuali.',
        'Nell’app desktop i dati restano sul PC, in %APPDATA%\\linetime\\; a ogni salvataggio la versione precedente resta in un file .bak.',
        'L’app cerca da sola le nuove versioni, le scarica e si aggiorna; i dati non vengono toccati.',
      ],
    },
  ],
  en: [
    {
      icon: 'info',
      title: 'What linetime is',
      items: [
        'It computes production times: define base products and parts once, then assemble finished products and read their total times.',
        'Times (standard time) appear as 3h09m; from the settings you can show seconds (3h09m30s) or keep everything in minutes (189m). In the fields they are typed as h:mm or h:mm:ss (in minutes: min or min:ss).',
      ],
    },
    {
      icon: 'inventory_2',
      title: 'Registry',
      items: [
        'Products: each base product is a tree of categories up to 5 levels deep (e.g. Backpack → Medium → Variant B). An item can be empty (to be decided), a category (contains other items) or a variant (has a time).',
        'Parts: extra work (pockets, organizers, padding…) grouped in categories. Deleting a category moves its parts to the parent one.',
        'Compatibility: with nothing ticked a part fits all products; ticking products or categories limits it to them and everything they contain.',
        'Labs: needed when a task has several times, one per lab.',
      ],
    },
    {
      icon: 'construction',
      title: 'Assembly',
      items: [
        'Drag a base product from the list on the right (or click one of its variants), then add parts by dragging or clicking; they can be used more than once.',
        'To remove a part drag it back to the list. Changing the base product removes the parts that no longer fit.',
        'Pick the lab row by row, or use the shortcuts Shortest time (fastest lab for each row) and Fewest labs.',
        'Save to add the product to the repertoire in Home.',
      ],
    },
    {
      icon: 'home',
      title: 'Home and search',
      items: [
        'On the left, the assembled products: a click opens the card with total time and detail, Ctrl+click opens more than one.',
        'Open cards can be printed with Print.',
        'Search accepts sentences, e.g. "large backpacks that use at least one organizer": articles and linking words are ignored, the other words must appear in the product, its base or its parts (singular or plural).',
      ],
    },
    {
      icon: 'settings',
      title: 'Settings and data',
      items: [
        'From the sidebar: theme (light, dark, automatic), language, seconds, minutes only, updates, data folder, demo data.',
        'Demo data replaces all current data.',
        'In the desktop app data stays on the PC, in %APPDATA%\\linetime\\; on every save the previous version is kept in a .bak file.',
        'The app looks for new versions by itself, downloads them and updates; data is left untouched.',
      ],
    },
  ],
};

/** Guida all'uso dell'app. */
@Component({
  selector: 'lt-help',
  imports: [TPipe, Icon],
  template: `
    <section class="panel help">
      <div class="panel-head">
        <lt-icon name="help" />
        <h2 class="grow">{{ 'nav.help' | t }}</h2>
      </div>
      <div class="panel-body pad stack">
        @for (s of sections(); track s.title) {
          <article>
            <h3 class="row gap"><lt-icon [name]="s.icon" class="muted" />{{ s.title }}</h3>
            <ul>
              @for (item of s.items; track $index) {
                <li>{{ item }}</li>
              }
            </ul>
          </article>
        }
      </div>
    </section>
  `,
  styles: `
    .help { height: 100%; max-width: 820px; }
    .panel-head h2 { margin: 0; }
    .pad { padding: 1rem 1.25rem; }
    h3 { margin: 0 0 .4rem; align-items: center; }
    ul { margin: 0; padding-left: 1.4rem; display: grid; gap: .35rem; line-height: 1.45; }
  `,
  host: { style: 'display: block; height: 100%' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpPage {
  private readonly prefs = inject(PrefsService);
  protected readonly sections = computed(() => HELP[this.prefs.lang()]);
}
