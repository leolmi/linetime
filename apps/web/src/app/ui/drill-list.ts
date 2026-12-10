import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { Dur, Icon } from './ui';
import { ProductIconView } from './product-icons';
import { DragPayload, endDrag, startDrag } from './dnd';

export interface DrillNode {
  id: string;
  name: string;
  /** Cartella: il clic mostra i figli (anche se non ne ha). */
  folder?: boolean;
  children?: DrillNode[];
  icon?: string;
  productIcon?: string;
  /** Tempo a destra: un valore o un intervallo (secondi). */
  time?: { min: number; max: number };
  /** Suffisso del tempo, es. "/m" per le parti al metro. */
  per?: string;
  badge?: string;
  hint?: string;
  /** Elemento incompleto: mostrato attenuato. */
  muted?: boolean;
  drag?: DragPayload;
}

/**
 * Gerarchia espandibile: mostra un livello alla volta, il clic su una cartella apre i suoi figli,
 * l'intestazione mostra il percorso (cliccabile per tornare indietro).
 */
@Component({
  selector: 'lt-drill-list',
  imports: [Icon, Dur, ProductIconView],
  template: `
    <nav class="crumbs" aria-label="path">
      <button class="lt-btn icon" [disabled]="!trail().length" (click)="up()" aria-label="back">
        <lt-icon name="arrow_back" [size]="18" />
      </button>
      <button class="crumb" [class.cur]="!trail().length && !tail()" (click)="path.set([])">{{ rootLabel() }}</button>
      @for (n of trail(); track n.id; let i = $index, last = $last) {
        <lt-icon name="chevron_right" [size]="16" class="muted" />
        <button class="crumb" [class.cur]="last && !tail()" (click)="path.set(path().slice(0, i + 1))">{{ n.name }}</button>
      }
      @if (tail(); as t) {
        <lt-icon name="chevron_right" [size]="16" class="muted" />
        <span class="crumb cur">{{ t }}</span>
      }
    </nav>
    <ul class="lt-list items">
      @for (n of level(); track n.id) {
        <li>
          <button
            [class.sel]="selectedId() === n.id"
            [class.folder]="n.folder"
            [class.dim]="n.muted"
            [attr.draggable]="n.drag ? 'true' : null"
            [title]="n.hint ?? ''"
            (dragstart)="n.drag && drag($event, n.drag)"
            (dragend)="dragEnd()"
            (click)="click(n)"
          >
            @if (n.productIcon) {
              <lt-product-icon [icon]="n.productIcon" [size]="26" class="pi" />
            } @else {
              <lt-icon [name]="n.icon ?? (n.folder ? 'folder' : 'radio_button_unchecked')" [size]="18" class="ic" />
            }
            <span class="grow name">{{ n.name }}</span>
            @if (n.badge) { <span class="badge">{{ n.badge }}</span> }
            @if (n.time; as tm) { <span class="mono small muted"><lt-dur [value]="tm.min" [max]="tm.max" />{{ n.per }}</span> }
            @if (n.folder) { <lt-icon name="chevron_right" [size]="18" class="muted" /> }
            @else if (n.drag) { <lt-icon name="drag_indicator" [size]="18" class="muted grip" /> }
          </button>
        </li>
      } @empty {
        <li class="muted small empty">{{ emptyText() }}</li>
      }
    </ul>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; }
    .crumbs {
      display: flex; align-items: center; flex-wrap: wrap; gap: .1rem; padding: .25rem .25rem .4rem;
      background: var(--g-head); border-radius: var(--radius); margin-bottom: .35rem;
    }
    .crumb { border: 0; background: none; color: var(--primary); font: inherit; font-size: .9rem; padding: .15rem .3rem; border-radius: var(--radius); cursor: pointer; }
    .crumb:hover { background: var(--g-btn-hover); }
    .crumb.cur { color: var(--text); font-weight: 600; cursor: default; }
    .items { overflow: auto; flex: 1; min-height: 0; }
    .name { overflow: hidden; text-overflow: ellipsis; }
    .folder .name { font-weight: 500; }
    .ic { color: var(--text-muted); }
    .folder .ic, .pi { color: var(--primary); }
    [draggable='true'] { cursor: grab; }
    .grip { opacity: .5; }
    button:hover .grip { opacity: 1; }
    .badge { font-size: .75rem; padding: 0 .45rem; border-radius: 1rem; background: var(--g-soft); color: var(--primary-strong); }
    .empty { padding: .5rem; }
    .dim .name, .dim .ic, .dim .pi { opacity: .55; }
    .dim .name { font-style: italic; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrillList {
  readonly nodes = input.required<DrillNode[]>();
  readonly rootLabel = input('');
  readonly emptyText = input('');
  readonly selectedId = input<string | null>(null);
  /** Ultimo elemento del percorso, se non è una cartella (es. la foglia scelta). */
  readonly tail = input<string | null>(null);
  /** Id delle cartelle aperte, dalla radice. */
  readonly path = model<string[]>([]);
  /** Clic su un elemento che non è una cartella. */
  readonly pick = output<DrillNode>();

  /** Cartelle del percorso ancora esistenti. */
  protected readonly trail = computed(() => {
    const out: DrillNode[] = [];
    let list = this.nodes();
    for (const id of this.path()) {
      const n = list.find((x) => x.id === id && x.folder);
      if (!n) break;
      out.push(n);
      list = n.children ?? [];
    }
    return out;
  });

  protected readonly level = computed(() => {
    const trail = this.trail();
    return trail.length ? (trail[trail.length - 1].children ?? []) : this.nodes();
  });

  protected click(n: DrillNode) {
    if (n.folder) this.path.set([...this.trail().map((x) => x.id), n.id]);
    else this.pick.emit(n);
  }

  protected up() {
    this.path.set(this.trail().slice(0, -1).map((x) => x.id));
  }

  protected drag(ev: DragEvent, payload: DragPayload) {
    startDrag(ev, payload);
  }

  protected dragEnd() {
    endDrag();
  }
}
