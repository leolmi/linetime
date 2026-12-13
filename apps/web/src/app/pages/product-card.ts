import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FinishedProduct } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { TPipe } from '../core/i18n';
import { PrefsService } from '../core/prefs.service';
import { ProductIconView } from '../ui/product-icons';
import { Dur, Icon } from '../ui/ui';
import { TimesTable } from './times-table';

/** Scheda di un prodotto assemblato: totale, dettaglio per parte, note, passaggio all'assemblaggio. */
@Component({
  selector: 'lt-product-card',
  imports: [RouterLink, TPipe, Icon, Dur, TimesTable, ProductIconView],
  template: `
    <header class="head">
      <div class="media">
        @if (fp().image; as src) {
          <img [src]="src" [alt]="fp().name" />
        } @else {
          <lt-product-icon [icon]="data.productById().get(fp().productId)?.icon" [size]="72" class="pi" />
        }
      </div>
      <div class="grow">
        <h2>
          {{ fp().name }} @if (fp().code) { <span class="code mono small">{{ fp().code }}</span> }
          @if (fp().season) { <span class="season small" [title]="'fp.season' | t">{{ fp().season }}</span> }
        </h2>
        <div class="muted small">{{ times()?.path?.join(' › ') ?? ('fp.broken' | t) }}</div>
      </div>
      <div class="total">
        <span class="lt-label">{{ 'time.total' | t }}</span>
        <span class="mono"><lt-dur [value]="times()?.total" /></span>
        @if (cost(); as c) {
          <span class="lt-label cost-label">{{ 'card.cost' | t }}</span>
          <span class="mono cost">{{ c }}</span>
        }
      </div>
      <button class="lt-btn icon no-print" (click)="closed.emit()" [title]="'common.close' | t"><lt-icon name="close" /></button>
    </header>
    @if (fp().notes) {
      <p class="notes muted">{{ fp().notes }}</p>
    }
    @if (times(); as tm) {
      <lt-times-table [times]="tm" />
    }
    <div class="row end no-print">
      <a class="lt-btn primary" [routerLink]="['/assembly', fp().id]"><lt-icon name="construction" />{{ 'card.assemble' | t }}</a>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: .75rem; }
    .head { display: flex; align-items: center; gap: 1rem; }
    .head .grow { align-self: flex-start; }
    .head > button, .head > .total { align-self: flex-start; }
    h2 { margin: 0; }
    .media {
      flex: none; width: 220px; aspect-ratio: 4 / 3; display: flex; align-items: center; justify-content: center;
      border-radius: var(--radius); background: var(--g-soft); overflow: hidden;
    }
    .media img { width: 100%; height: 100%; object-fit: contain; }
    .pi { color: var(--primary); opacity: .7; }
    /* telefono: foto, totale e chiusura sulla prima riga, nome e percorso sotto a tutta larghezza */
    @media (max-width: 760px) {
      .head { flex-wrap: wrap; gap: .5rem .75rem; }
      .media { width: 130px; }
      .head .total { margin-left: auto; }
      .head .grow { order: 3; flex-basis: 100%; }
    }
    .code { padding: 0 .35rem; border-radius: 4px; background: var(--g-field); font-weight: 400; }
    .season { padding: 0 .45rem; border-radius: 999px; background: var(--g-soft); color: var(--primary-strong); font-weight: 500; white-space: nowrap; }
    .total { display: flex; flex-direction: column; align-items: flex-end; }
    .total .mono { font-size: 1.5rem; font-weight: 600; color: var(--primary); line-height: 1.1; }
    .cost-label { margin-top: .4rem; }
    .total .cost { font-size: 1.2rem; font-weight: 600; line-height: 1.1; }
    .notes { white-space: pre-wrap; margin: -.25rem 0 0; }
  `,
  host: { class: 'card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCard {
  protected readonly data = inject(DataService);
  readonly fp = input.required<FinishedProduct>();
  readonly closed = output();
  /** Costo al minuto in euro: se > 0 la scheda mostra il costo stimato sul minutaggio. */
  readonly costPerMinute = input(0);
  private readonly prefs = inject(PrefsService);
  protected readonly cost = computed(() => {
    const rate = this.costPerMinute();
    const total = this.times()?.total;
    if (!rate || total == null) return '';
    return new Intl.NumberFormat(this.prefs.lang(), { style: 'currency', currency: 'EUR' }).format((total / 60) * rate);
  });
  protected readonly times = computed(() => {
    // ricalcolo anche quando cambiano prodotti o parti
    this.data.products();
    this.data.accessories();
    return this.data.times(this.fp());
  });
}
