import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FinishedProduct } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { TPipe } from '../core/i18n';
import { PrefsService } from '../core/prefs.service';
import { ViewState } from '../core/view-state';
import { FinishedList } from '../ui/finished-list';
import { Icon } from '../ui/ui';
import { ProductCard } from './product-card';

const MAX_CARDS = 6;

/** Vista principale: elenco con ricerca a sinistra, schede dei prodotti aperti a destra. */
@Component({
  selector: 'lt-home',
  imports: [RouterLink, TPipe, Icon, FinishedList, ProductCard],
  template: `
    <div class="cols home">
      <lt-finished-list [(query)]="state.homeQuery" [(season)]="state.homeSeason" [seasonFilter]="true" [isSelected]="isOpen" [selected]="cards().length" [(fold)]="state.homeFolded" (picked)="open($event)">
        <a class="lt-btn icon" routerLink="/assembly" [title]="'fp.new' | t"><lt-icon name="add" /></a>
        <div class="panel-foot">
          <label class="rate muted small">
            {{ 'home.rate' | t }}
            <input class="lt-input mono" inputmode="decimal" placeholder="0,00" [value]="rateText"
              (input)="setRate($any($event.target).value)" />
            €
          </label>
          <span class="grow"></span>
          <button class="lt-btn icon" [disabled]="!cards().length" [title]="'home.print' | t" (click)="print()">
            <lt-icon name="print" />
          </button>
        </div>
      </lt-finished-list>
      <section class="cards">
        @if (cards().length > 1) {
          <div class="row end gap no-print">
            <button class="lt-btn" (click)="state.cards.set([])"><lt-icon name="close_small" />{{ 'home.closeAll' | t }}</button>
          </div>
        }
        @if (cards().length) {
          <header class="print-only print-head">
            <h1>{{ 'home.printTitle' | t }}</h1>
            <span class="muted small">{{ printedAt() }}</span>
          </header>
        }
        @for (fp of cards(); track fp.id) {
          <lt-product-card [fp]="fp" [costPerMinute]="prefs.costPerMinute()" (closed)="close(fp.id)" />
        } @empty {
          <div class="hint muted">
            <lt-icon name="touch_app" [size]="40" />
            @if (data.finished().length) {
              <p class="wide">{{ 'home.pick' | t }}</p>
              <p class="narrow">{{ 'home.pickTouch' | t }}</p>
            } @else {
              <p>{{ 'fp.empty' | t }}</p>
            }
          </div>
        }
      </section>
    </div>
  `,
  styles: `
    .home { grid-template-columns: minmax(240px, 320px) 1fr; }
    .cards { overflow: auto; display: flex; flex-direction: column; gap: .75rem; padding: 0 .25rem .5rem 0; }
    .hint { margin: auto; text-align: center; }
    .rate { display: flex; align-items: center; gap: .4rem; white-space: nowrap; }
    .rate input { flex: none; width: 5rem; text-align: right; }
    .print-head { justify-content: space-between; align-items: baseline; }
    .print-head h1 { margin: 0; }
    @media print {
      .home { display: block; height: auto; }
      .home > lt-finished-list { display: none; }
      .cards { overflow: visible; display: block; padding: 0; }
      .print-head { display: flex; margin-bottom: .75rem; }
    }
    .narrow { display: none; }
    @media (max-width: 760px) {
      .home { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
      .home > lt-finished-list { max-height: 40dvh; }
      .wide { display: none; }
      .narrow { display: block; }
    }
  `,
  host: { style: 'display: block; height: 100%' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  protected readonly data = inject(DataService);
  protected readonly state = inject(ViewState);
  protected readonly prefs = inject(PrefsService);

  /** Testo iniziale del campo costo al minuto (poi resta quello digitato). */
  protected readonly rateText = this.prefs.costPerMinute()
    ? this.prefs.costPerMinute().toLocaleString(this.prefs.lang(), { maximumFractionDigits: 4, useGrouping: false })
    : '';

  /** Accetta virgola o punto come separatore decimale; valori non validi o vuoti = nessun costo. */
  protected setRate(text: string) {
    const n = Number(text.trim().replace(',', '.'));
    this.prefs.costPerMinute.set(Number.isFinite(n) && n > 0 ? n : 0);
  }

  protected readonly cards = computed(() => {
    const byId = new Map(this.data.finished().map((f) => [f.id, f]));
    return this.state.cards().flatMap((id) => byId.get(id) ?? []);
  });

  protected readonly isOpen = (id: string) => this.state.cards().includes(id);

  /**
   * Clic semplice: mostra solo quella scheda. Con Ctrl: la aggiunge in cima
   * (o la chiude se era già aperta), fino a MAX_CARDS schede.
   */
  protected open({ fp, add }: { fp: FinishedProduct; add: boolean }) {
    if (!add) this.state.cards.set([fp.id]);
    else if (this.isOpen(fp.id)) this.close(fp.id);
    else this.state.cards.update((ids) => [fp.id, ...ids].slice(0, MAX_CARDS));
  }

  protected readonly printedAt = signal('');

  /** Stampa le schede aperte (lo stile di stampa nasconde elenco e comandi). */
  protected print() {
    this.printedAt.set(new Date().toLocaleString(this.prefs.lang()));
    // lascia aggiornare la data nell'intestazione prima di aprire la stampa
    setTimeout(() => window.print());
  }

  protected close(id: string) {
    this.state.cards.update((ids) => ids.filter((x) => x !== id));
  }
}
