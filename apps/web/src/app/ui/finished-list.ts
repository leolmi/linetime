import { ChangeDetectionStrategy, Component, computed, inject, input, model, output } from '@angular/core';
import { FinishedProduct } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { TPipe } from '../core/i18n';
import { ProductIconView } from './product-icons';
import { Dur, Icon } from './ui';

/** Elenco dei prodotti assemblati con ricerca a parole (fascia verticale con scroll propria). */
@Component({
  selector: 'lt-finished-list',
  imports: [TPipe, Icon, Dur, ProductIconView],
  template: `
    <div class="panel-head stack-head">
      <div class="row gap">
        <h2 class="grow">{{ 'fp.title' | t }}</h2>
        <ng-content />
      </div>
      <div class="search">
        <lt-icon name="search" [size]="18" class="muted" />
        <input class="lt-input" type="search" [placeholder]="'search.placeholder' | t" [value]="query()"
               (input)="query.set($any($event.target).value)" [attr.aria-label]="'common.search' | t" />
      </div>
      @if (query().trim()) {
        <div class="muted small">{{ 'search.count' | t: rows().length : data.finished().length }}</div>
      }
    </div>
    <ul class="panel-body lt-list">
      @for (r of rows(); track r.fp.id) {
        <li>
          <button [class.sel]="isSelected()(r.fp.id)" (click)="picked.emit({ fp: r.fp, add: $event.ctrlKey || $event.metaKey })">
            <lt-product-icon [icon]="data.productById().get(r.fp.productId)?.icon" [size]="30" class="pi" />
            <span class="grow txt">
              <span class="name">{{ r.fp.name }}</span>
              <span class="muted small">{{ r.path || ('fp.broken' | t) }}</span>
            </span>
            <span class="mono small"><lt-dur [value]="r.total" /></span>
          </button>
        </li>
      } @empty {
        <li class="muted small empty">{{ (data.finished().length ? 'search.none' : 'fp.empty') | t }}</li>
      }
    </ul>
  `,
  styles: `
    h2 { margin: 0; }
    .stack-head { flex-direction: column; align-items: stretch; }
    .search { position: relative; }
    .search lt-icon { position: absolute; left: .5rem; top: 50%; transform: translateY(-50%); }
    .search input { width: 100%; padding-left: 1.9rem; }
    .txt { display: flex; flex-direction: column; }
    .name { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pi { color: var(--primary); }
    .empty { padding: .5rem; }
  `,
  host: { class: 'panel' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinishedList {
  protected readonly data = inject(DataService);
  readonly query = model('');
  readonly isSelected = input<(id: string) => boolean>(() => false);
  /** Prodotto cliccato; `add` = clic con Ctrl (selezione multipla). */
  readonly picked = output<{ fp: FinishedProduct; add: boolean }>();

  protected readonly rows = computed(() =>
    this.data.search(this.query()).map((fp) => {
      const tm = this.data.times(fp);
      return { fp, path: tm?.path.join(' › ') ?? '', total: tm?.total ?? null };
    }),
  );
}
