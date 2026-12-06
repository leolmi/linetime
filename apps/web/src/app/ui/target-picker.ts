import { ChangeDetectionStrategy, Component, inject, model } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { CategoryNode } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { TPipe } from '../core/i18n';
import { ProductIconView } from './product-icons';

/**
 * Compatibilità di una parte: prodotti base e categorie spuntati (vale per tutte le foglie sotto).
 * Un nodo sotto uno spuntato risulta compatibile per eredità.
 */
@Component({
  selector: 'lt-target-picker',
  imports: [NgTemplateOutlet, TPipe, ProductIconView],
  template: `
    @for (p of data.products(); track p.id) {
      <ul class="tree">
        <li>
          <label class="lt-check item">
            <input type="checkbox" [checked]="has(p.id)" (change)="toggle(p.id)" />
            <lt-product-icon [icon]="p.icon" [size]="22" class="pi" /><strong>{{ p.name }}</strong>
          </label>
          <ng-container *ngTemplateOutlet="level; context: { $implicit: p.children, inherited: has(p.id) }" />
        </li>
      </ul>
    } @empty {
      <p class="muted small">{{ 'fp.noProducts' | t }}</p>
    }

    <ng-template #level let-nodes let-inherited="inherited">
      <ul class="tree sub">
        @for (n of asNodes(nodes); track n.id) {
          <li>
            <label class="lt-check item" [class.muted]="inherited">
              <input type="checkbox" [checked]="inherited || has(n.id)" [disabled]="inherited" (change)="toggle(n.id)" />
              {{ n.name }}
            </label>
            @if (n.children?.length) {
              <ng-container *ngTemplateOutlet="level; context: { $implicit: n.children, inherited: inherited || has(n.id) }" />
            }
          </li>
        }
      </ul>
    </ng-template>
  `,
  styles: `
    .tree { list-style: none; margin: 0; padding: 0; }
    .sub { padding-left: 1.5rem; }
    .item { display: flex; padding: .2rem .3rem; border-radius: var(--radius); }
    .item:hover { background: var(--surface-2); }
    .pi { color: var(--primary); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TargetPicker {
  protected readonly data = inject(DataService);
  readonly targets = model<string[]>([]);

  protected has = (id: string) => this.targets().includes(id);
  protected asNodes = (v: unknown) => v as CategoryNode[];

  protected toggle(id: string) {
    this.targets.update((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  }
}
