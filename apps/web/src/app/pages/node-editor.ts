import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CategoryNode, MAX_DEPTH } from '@linetime/shared';
import { TPipe } from '../core/i18n';
import { DurationInput, Icon } from '../ui/ui';

export const newId = () => crypto.randomUUID();

/** Editor ricorsivo di un livello dell'albero categorie (modifica in place l'array ricevuto). */
@Component({
  selector: 'lt-node-editor',
  imports: [FormsModule, TPipe, Icon, DurationInput, NodeEditor],
  template: `
    <ul class="nodes" [class.root]="depth() === 1">
      @for (n of nodes(); track n.id; let i = $index, first = $first, last = $last) {
        <li>
          <div class="line" [class.invalid]="!n.name.trim()">
            <lt-icon [name]="n.children?.length ? 'folder' : 'radio_button_unchecked'" [size]="18" class="muted" />
            <input class="lt-input grow" [(ngModel)]="n.name" [placeholder]="levels()[depth() - 1] || ('common.name' | t)"
                   [attr.aria-label]="'common.name' | t" />
            @if (!n.children?.length) {
              <lt-duration-input [(value)]="n.baseTime" [label]="'products.baseTime' | t" />
            }
            <span class="tools">
              <button class="lt-btn icon" type="button" [disabled]="first" (click)="move(i, -1)" [title]="'products.up' | t">
                <lt-icon name="arrow_upward" [size]="18" />
              </button>
              <button class="lt-btn icon" type="button" [disabled]="last" (click)="move(i, 1)" [title]="'products.down' | t">
                <lt-icon name="arrow_downward" [size]="18" />
              </button>
              <button class="lt-btn icon" type="button" [disabled]="depth() >= maxDepth" (click)="addChild(n)"
                      [title]="(depth() >= maxDepth ? 'products.maxDepth' : 'products.addChild') | t">
                <lt-icon name="add" [size]="18" />
              </button>
              <button class="lt-btn icon danger" type="button" (click)="remove(i)" [title]="'common.delete' | t">
                <lt-icon name="delete" [size]="18" />
              </button>
            </span>
          </div>
          @if (n.children?.length) {
            <lt-node-editor [nodes]="n.children!" [depth]="depth() + 1" [levels]="levels()" [owner]="n" />
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .nodes { list-style: none; margin: 0; padding: 0 0 0 1.25rem; border-left: 1px dashed var(--border); }
    .nodes.root { padding-left: 0; border-left: 0; }
    li { margin: .3rem 0; }
    .line { display: flex; align-items: center; gap: .35rem; }
    .tools { display: flex; opacity: .55; }
    .line:hover .tools, .line:focus-within .tools { opacity: 1; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NodeEditor {
  readonly nodes = input.required<CategoryNode[]>();
  readonly depth = input(1);
  readonly levels = input<string[]>([]);
  /** Nodo che contiene questo livello (null alla radice): torna foglia se resta senza figli. */
  readonly owner = input<CategoryNode | null>(null);
  protected readonly maxDepth = MAX_DEPTH;

  protected move(i: number, delta: number) {
    const list = this.nodes();
    [list[i], list[i + delta]] = [list[i + delta], list[i]];
  }

  protected addChild(n: CategoryNode) {
    n.children = [...(n.children ?? []), { id: newId(), name: '', baseTime: n.children?.length ? 0 : (n.baseTime ?? 0) }];
    delete n.baseTime;
  }

  protected remove(i: number) {
    this.nodes().splice(i, 1);
    const owner = this.owner();
    if (owner && !owner.children?.length) {
      delete owner.children;
      owner.baseTime = 0;
    }
  }
}
