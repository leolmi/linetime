import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Accessory, findPath } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { TreeView } from '../ui/tree-view';
import { DurPipe } from '../ui/ui';

@Component({
  selector: 'lt-associations',
  imports: [TPipe, DurPipe, TreeView],
  template: `
    <h1>{{ 'assoc.title' | t }}</h1>
    <p class="muted small">{{ 'assoc.hint' | t }}</p>
    <div class="split">
      <section class="card stack">
        <select class="lt-select" [value]="productId() ?? ''" (change)="pickProduct($any($event.target).value)">
          @for (p of data.products(); track p.id) {
            <option [value]="p.id">{{ p.name }}</option>
          }
        </select>
        @if (product(); as p) {
          <lt-tree-view [product]="p" [rootSelectable]="true" [(selected)]="nodeId" [badge]="badge" />
        }
      </section>
      <section class="card">
        @if (nodeId() && product()) {
          <h2>{{ nodeName() }}</h2>
          <ul class="lt-list">
            @for (a of data.accessories(); track a.id) {
              <li>
                <label class="lt-check item">
                  <input type="checkbox" [checked]="a.targets.includes(nodeId()!)" [disabled]="busy()" (change)="toggle(a)" />
                  <span class="grow">{{ a.name }}</span>
                  @if (note(a); as n) { <span class="muted small">{{ n }}</span> }
                  <span class="mono small">{{ a.duration | dur }}</span>
                </label>
              </li>
            } @empty {
              <li class="muted small">{{ 'common.none' | t }}</li>
            }
          </ul>
        } @else {
          <p class="muted">{{ 'assoc.pick' | t }}</p>
        }
      </section>
    </div>
  `,
  styles: `.item { display: flex; width: 100%; padding: .4rem .5rem; border-radius: var(--radius); } .item:hover { background: var(--surface-2); }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssociationsPage {
  protected readonly data = inject(DataService);
  private readonly i18n = inject(I18n);

  protected readonly productId = signal<string | null>(this.data.products()[0]?.id ?? null);
  protected readonly nodeId = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly product = computed(() => this.data.products().find((p) => p.id === this.productId()));

  /** Antenati (prodotto + nodi del percorso, escluso il nodo stesso) del nodo selezionato. */
  private readonly ancestors = computed(() => {
    const p = this.product();
    const id = this.nodeId();
    if (!p || !id || id === p.id) return [];
    const path = findPath(p, id) ?? [];
    return [{ id: p.id, name: p.name }, ...path.slice(0, -1)];
  });

  protected readonly nodeName = computed(() => {
    const p = this.product();
    const id = this.nodeId();
    if (!p || !id) return '';
    if (id === p.id) return p.name;
    return [p.name, ...(findPath(p, id) ?? []).map((n) => n.name)].join(' › ');
  });

  protected readonly badge = (id: string) => {
    const n = this.data.accessories().filter((a) => a.targets.includes(id)).length;
    return n ? String(n) : null;
  };

  protected pickProduct(id: string) {
    this.productId.set(id);
    this.nodeId.set(id);
  }

  protected note(a: Accessory): string | null {
    if (!a.targets.length) return this.i18n.t('assoc.generic');
    const from = this.ancestors().find((n) => a.targets.includes(n.id));
    return from ? this.i18n.t('assoc.inherited', from.name) : null;
  }

  protected async toggle(a: Accessory) {
    const id = this.nodeId();
    if (!id) return;
    const targets = a.targets.includes(id) ? a.targets.filter((t) => t !== id) : [...a.targets, id];
    this.busy.set(true);
    await this.data.saveAccessory({ ...a, targets });
    this.busy.set(false);
  }
}
