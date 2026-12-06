import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { BaseProduct, CategoryNode, isLeaf } from '@linetime/shared';
import { DurPipe, Icon } from './ui';
import { ProductIconView } from './product-icons';

/** Albero di un prodotto base in sola lettura, con selezione di un nodo. */
@Component({
  selector: 'lt-tree-view',
  imports: [NgTemplateOutlet, Icon, DurPipe, ProductIconView],
  template: `
    <ul class="tree" role="tree">
      @if (rootSelectable()) {
        <li role="treeitem" [attr.aria-selected]="selected() === product().id">
          <button class="node" [class.sel]="selected() === product().id" (click)="selected.set(product().id)">
            <lt-product-icon [icon]="product().icon" [size]="22" />
            <strong>{{ product().name }}</strong>
            @if (badge()(product().id); as b) { <span class="badge">{{ b }}</span> }
          </button>
        </li>
      }
      <ng-container *ngTemplateOutlet="level; context: { $implicit: product().children, depth: 0 }" />
    </ul>

    <ng-template #level let-nodes let-depth="depth">
      @for (n of nodes; track n.id) {
        <li role="treeitem" [attr.aria-selected]="selected() === n.id" [style.--depth]="depth + (rootSelectable() ? 1 : 0)">
          <button
            class="node"
            [class.sel]="selected() === n.id"
            [disabled]="leavesOnly() && !leaf(n)"
            (click)="selected.set(n.id)"
          >
            <lt-icon [name]="leaf(n) ? 'radio_button_unchecked' : 'folder'" [size]="18" />
            <span>{{ n.name }}</span>
            @if (leaf(n)) { <span class="muted mono">{{ n.baseTime | dur }}</span> }
            @if (badge()(n.id); as b) { <span class="badge">{{ b }}</span> }
          </button>
        </li>
        @if (!leaf(n)) {
          <ng-container *ngTemplateOutlet="level; context: { $implicit: n.children, depth: depth + 1 }" />
        }
      }
    </ng-template>
  `,
  styles: `
    .tree { list-style: none; margin: 0; padding: 0; }
    li { padding-left: calc(var(--depth, 0) * 1.25rem); }
    .node {
      display: flex; align-items: center; gap: .4rem; width: 100%;
      background: none; border: 0; border-radius: var(--radius); padding: .3rem .5rem;
      color: inherit; font: inherit; text-align: left; cursor: pointer;
    }
    .node:hover:not(:disabled) { background: var(--surface-2); }
    .node:disabled { cursor: default; color: var(--text-muted); }
    .node.sel { background: var(--primary-soft); color: var(--primary-strong); }
    .node .mono { margin-left: auto; }
    .badge { margin-left: auto; font-size: .75rem; padding: 0 .4rem; border-radius: 1rem; background: var(--surface-2); }
    .node .mono + .badge { margin-left: .4rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TreeView {
  readonly product = input.required<BaseProduct>();
  readonly selected = model<string | null>(null);
  readonly leavesOnly = input(false);
  readonly rootSelectable = input(false);
  readonly badge = input<(id: string) => string | null>(() => null);
  protected readonly leaf = (n: CategoryNode) => isLeaf(n);
}
