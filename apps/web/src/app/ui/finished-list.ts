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
        <h2 class="grow">{{ 'fp.title' | t }}@if (folded()) { <span class="muted count">({{ selected() }})</span> }</h2>
        <span class="extra row gap"><ng-content /></span>
        @if (selected()) {
          <button class="lt-btn icon fold-btn" (click)="fold.set(!folded())" [attr.aria-expanded]="!folded()"
                  [title]="(folded() ? 'list.expand' : 'list.collapse') | t">
            <lt-icon [name]="folded() ? 'expand_more' : 'expand_less'" />
          </button>
        }
      </div>
      <div class="search">
        <lt-icon name="search" [size]="18" class="muted" />
        <input class="lt-input" type="search" [placeholder]="'search.placeholder' | t" [value]="query()"
               (input)="query.set($any($event.target).value)" [attr.aria-label]="'common.search' | t" />
      </div>
      @if (seasonFilter() && (data.seasons().length || season() !== undefined)) {
        <label class="season" [class.on]="season() !== undefined">
          <lt-icon name="calendar_month" [size]="18" class="muted" />
          <select class="lt-select" [attr.aria-label]="'fp.season' | t" (change)="pickSeason($any($event.target).value)">
            <option value="all" [selected]="season() === undefined">{{ 'season.all' | t }}</option>
            @for (s of seasonOptions(); track s) {
              <option [value]="'s:' + s" [selected]="isSeason(s)">{{ s }}</option>
            }
            <option value="none" [selected]="season() === ''">{{ 'season.none' | t }}</option>
          </select>
        </label>
      }
      @if (query().trim() || season() !== undefined) {
        <div class="muted small">{{ 'search.count' | t: rows().length : data.finished().length }}</div>
      }
    </div>
    <ul class="panel-body lt-list">
      @for (r of rows(); track r.fp.id) {
        <li>
          <button [class.sel]="isSelected()(r.fp.id)" (click)="pick(r.fp, $event)">
            <lt-product-icon [icon]="data.productById().get(r.fp.productId)?.icon" [size]="30" class="pi" />
            <span class="grow txt">
              <span class="name">{{ r.fp.name }}</span>
              <span class="muted small">
                {{ r.path || ('fp.broken' | t) }}@if (r.fp.season) { · <span class="tag">{{ r.fp.season }}</span> }
              </span>
            </span>
            <span class="mono small"><lt-dur [value]="r.total" /></span>
          </button>
        </li>
      } @empty {
        <li class="muted small empty">{{ (data.finished().length ? 'search.none' : 'fp.empty') | t }}</li>
      }
    </ul>
    <ng-content select=".panel-foot" />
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
    .season { display: flex; align-items: center; gap: .4rem; padding-left: .5rem; }
    .season select { flex: 1; min-width: 0; }
    .season.on select { color: var(--primary-strong); font-weight: 600; }
    .tag { white-space: nowrap; }
    .fold-btn { display: none; }
    .count { display: none; font-weight: 400; margin-left: .3em; }
    .extra:empty { display: none; }
    /* telefono: con un prodotto aperto l'elenco si riduce alla sola intestazione */
    @media (max-width: 760px) {
      .fold-btn { display: inline-grid; }
      .count { display: inline; }
      :host(.folded) .stack-head > :not(:first-child),
      :host(.folded) .panel-body,
      :host(.folded) .extra { display: none; }
    }
  `,
  host: { class: 'panel', '[class.folded]': 'folded()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinishedList {
  protected readonly data = inject(DataService);
  readonly query = model('');
  /** Filtro stagione: undefined = tutte, '' = senza stagione. */
  readonly season = model<string | undefined>(undefined);
  /** Mostra il filtro per stagione. */
  readonly seasonFilter = input(false);
  readonly isSelected = input<(id: string) => boolean>(() => false);

  /** Stagioni in elenco; quella filtrata resta anche se nessun prodotto la usa più. */
  protected readonly seasonOptions = computed(() => {
    const list = this.data.seasons();
    const cur = this.season();
    return cur && !list.some((s) => s.toLowerCase() === cur.toLowerCase()) ? [...list, cur] : list;
  });

  protected isSeason(s: string) {
    return this.season()?.toLowerCase() === s.toLowerCase();
  }

  protected pickSeason(value: string) {
    this.season.set(value === 'all' ? undefined : value === 'none' ? '' : value.slice(2));
  }
  /** Prodotto cliccato; `add` = clic con Ctrl (selezione multipla). */
  readonly picked = output<{ fp: FinishedProduct; add: boolean }>();
  /** Prodotti aperti: solo se ce n'è almeno uno l'elenco si può ridurre (effetto solo sugli schermi stretti). */
  readonly selected = input(0);
  /** Ridotto dall'utente con la freccia (stato tenuto dalla pagina). */
  readonly fold = model(false);
  protected readonly folded = computed(() => this.selected() > 0 && this.fold());

  /** Sul telefono (niente Ctrl) ogni tocco aggiunge o toglie: selezione multipla senza tasti. */
  protected pick(fp: FinishedProduct, ev: MouseEvent) {
    const narrow = window.matchMedia('(max-width: 760px)').matches;
    this.picked.emit({ fp, add: narrow || ev.ctrlKey || ev.metaKey });
  }

  protected readonly rows = computed(() =>
    this.data.search(this.query(), this.seasonFilter() ? this.season() : undefined).map((fp) => {
      const tm = this.data.times(fp);
      return { fp, path: tm?.path.join(' › ') ?? '', total: tm?.total ?? null };
    }),
  );
}
