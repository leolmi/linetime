import { Injectable, signal } from '@angular/core';

/** Stato delle viste che resta quando si cambia pagina. */
@Injectable({ providedIn: 'root' })
export class ViewState {
  readonly homeQuery = signal('');
  readonly assemblyQuery = signal('');
  /** Schede aperte nella home (id dei prodotti assemblati, la più recente prima). */
  readonly cards = signal<string[]>([]);
  readonly partsPath = signal<string[]>([]);
  readonly productsPath = signal<string[]>([]);
}
