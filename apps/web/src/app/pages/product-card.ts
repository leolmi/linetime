import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FinishedProduct } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { TPipe } from '../core/i18n';
import { ProductIconView } from '../ui/product-icons';
import { Dur, Icon } from '../ui/ui';
import { TimesTable } from './times-table';

/** Scheda di un prodotto assemblato: totale, dettaglio per parte, note, passaggio all'assemblaggio. */
@Component({
  selector: 'lt-product-card',
  imports: [RouterLink, TPipe, Icon, Dur, TimesTable, ProductIconView],
  template: `
    <header class="head">
      <lt-product-icon [icon]="data.productById().get(fp().productId)?.icon" [size]="40" class="pi" />
      <div class="grow">
        <h2>{{ fp().name }} @if (fp().code) { <span class="code mono small">{{ fp().code }}</span> }</h2>
        <div class="muted small">{{ times()?.path?.join(' › ') ?? ('fp.broken' | t) }}</div>
      </div>
      <div class="total">
        <span class="lt-label">{{ 'time.total' | t }}</span>
        <span class="mono"><lt-dur [value]="times()?.total" /></span>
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
    .head { display: flex; align-items: center; gap: .75rem; }
    h2 { margin: 0; }
    .pi { color: var(--primary); }
    .code { padding: 0 .35rem; border-radius: 4px; background: var(--g-field); font-weight: 400; }
    .total { display: flex; flex-direction: column; align-items: flex-end; }
    .total .mono { font-size: 1.5rem; font-weight: 600; color: var(--primary); line-height: 1.1; }
    .notes { white-space: pre-wrap; margin: -.25rem 0 0; }
  `,
  host: { class: 'card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCard {
  protected readonly data = inject(DataService);
  readonly fp = input.required<FinishedProduct>();
  readonly closed = output();
  protected readonly times = computed(() => {
    // ricalcolo anche quando cambiano prodotti o parti
    this.data.products();
    this.data.accessories();
    return this.data.times(this.fp());
  });
}
