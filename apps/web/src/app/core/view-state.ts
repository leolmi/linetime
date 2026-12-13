import { Injectable, signal } from '@angular/core';

/** Stato delle viste che resta quando si cambia pagina. */
@Injectable({ providedIn: 'root' })
export class ViewState {
  readonly homeQuery = signal('');
  /** Filtro stagione della home: undefined = tutte, '' = senza stagione. */
  readonly homeSeason = signal<string | undefined>(undefined);
  readonly assemblyQuery = signal('');
  /** Elenco dei prodotti ridotto (solo telefono), in home e nell'assemblaggio. */
  readonly homeFolded = signal(false);
  readonly assemblyFolded = signal(false);
  /** Schede aperte nella home (id dei prodotti assemblati, la più recente prima). */
  readonly cards = signal<string[]>([]);
  readonly partsPath = signal<string[]>([]);
  readonly productsPath = signal<string[]>([]);
}
