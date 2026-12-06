import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../core/data.service';
import { TPipe } from '../core/i18n';
import { TimesTable } from './times-table';
import { DurPipe, Icon } from '../ui/ui';
import { ProductIconView } from '../ui/product-icons';

@Component({
  selector: 'lt-repertoire',
  imports: [RouterLink, TPipe, Icon, DurPipe, TimesTable, ProductIconView],
  template: `
    <div class="row gap wrap head">
      <h1 class="grow">{{ 'fp.title' | t }}</h1>
      <select class="lt-select" [value]="productId()" (change)="productId.set($any($event.target).value)">
        <option value="">{{ 'fp.product' | t }}: *</option>
        @for (p of data.products(); track p.id) {
          <option [value]="p.id">{{ p.name }}</option>
        }
      </select>
      <input class="lt-input" type="search" [placeholder]="'common.search' | t" [value]="query()"
             (input)="query.set($any($event.target).value)" />
      <a class="lt-btn primary" routerLink="/repertoire/new"><lt-icon name="add" />{{ 'common.new' | t }}</a>
    </div>

    <ul class="items">
      @for (row of rows(); track row.fp.id) {
        <li class="card">
          <button class="summary" (click)="toggle(row.fp.id)" [attr.aria-expanded]="open() === row.fp.id">
            <lt-icon [name]="open() === row.fp.id ? 'expand_more' : 'chevron_right'" />
            <lt-product-icon class="pi" [icon]="data.productById().get(row.fp.productId)?.icon" [size]="36" />
            <span class="grow">
              <strong>{{ row.fp.name }}</strong>
              @if (row.fp.code) { <span class="code mono small">{{ row.fp.code }}</span> }
              <span class="muted small path">{{ row.times?.path?.join(' › ') ?? ('fp.broken' | t) }}</span>
            </span>
            <span class="total mono">{{ row.times?.total | dur }}</span>
          </button>
          @if (open() === row.fp.id) {
            <div class="detail stack">
              @if (row.times; as tm) {
                <lt-times-table [times]="tm" />
              }
              @if (row.fp.notes) { <p class="notes">{{ row.fp.notes }}</p> }
              <div class="row end">
                <a class="lt-btn" [routerLink]="['/repertoire', row.fp.id]"><lt-icon name="edit" />{{ 'common.edit' | t }}</a>
              </div>
            </div>
          }
        </li>
      } @empty {
        <li class="muted">{{ 'fp.empty' | t }}</li>
      }
    </ul>
  `,
  styles: `
    .head { margin-bottom: 1rem; } .head h1 { margin: 0; }
    .items { list-style: none; margin: 0; padding: 0; display: grid; gap: .5rem; }
    .items > li.card { padding: 0; }
    .summary {
      display: flex; align-items: center; gap: .6rem; width: 100%; padding: .7rem 1rem;
      background: none; border: 0; color: inherit; font: inherit; text-align: left; cursor: pointer;
    }
    .summary .grow { display: flex; flex-wrap: wrap; align-items: baseline; gap: .2rem .6rem; }
    .code { padding: 0 .35rem; border-radius: 4px; background: var(--surface-2); }
    .path { flex-basis: 100%; }
    .pi { color: var(--primary); }
    .total { font-size: 1.15rem; font-weight: 600; color: var(--primary); }
    .detail { padding: 0 1rem 1rem 2.6rem; }
    .notes { white-space: pre-wrap; margin: 0; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RepertoirePage {
  protected readonly data = inject(DataService);
  protected readonly query = signal('');
  protected readonly productId = signal('');
  protected readonly open = signal<string | null>(null);

  protected readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    const pid = this.productId();
    // Dipendenze esplicite per ricalcolare i tempi quando cambiano prodotti o accessori.
    this.data.productById();
    this.data.accessories();
    return this.data
      .finished()
      .filter((fp) => !pid || fp.productId === pid)
      .filter((fp) => !q || `${fp.name} ${fp.code ?? ''} ${fp.notes ?? ''}`.toLowerCase().includes(q))
      .map((fp) => ({ fp, times: this.data.times(fp) }));
  });

  protected toggle(id: string) {
    this.open.set(this.open() === id ? null : id);
  }
}
