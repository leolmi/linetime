import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BaseProduct, leaves } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { ConfirmService, Icon } from '../ui/ui';
import { PRODUCT_ICONS, ProductIcon, ProductIconView } from '../ui/product-icons';
import { PrefsService } from '../core/prefs.service';
import { NodeEditor, newId } from './node-editor';

const clone = <T>(v: T): T => structuredClone(v);

@Component({
  selector: 'lt-products',
  imports: [FormsModule, TPipe, Icon, NodeEditor, ProductIconView],
  template: `
    <div class="cols prod">
      <section class="panel">
        <div class="panel-head">
          <h2 class="grow">{{ 'products.title' | t }}</h2>
          <button class="lt-btn primary" (click)="create()"><lt-icon name="add" />{{ 'common.new' | t }}</button>
        </div>
        <ul class="lt-list panel-body">
          @for (p of data.products(); track p.id) {
            <li>
              <button [class.sel]="draft()?.id === p.id" (click)="select(p)">
                <lt-product-icon [icon]="p.icon" [size]="28" /><span class="grow">{{ p.name }}</span>
                <span class="muted small">{{ 'products.leaves' | t: leafCount(p) }}</span>
              </button>
            </li>
          } @empty {
            <li class="muted small">{{ 'common.none' | t }}</li>
          }
        </ul>
      </section>

      <section class="panel">
        @if (draft(); as d) {
          <form class="edit" (ngSubmit)="save()">
           <div class="panel-body stack pad">
            <div class="lt-field">
              <span class="lt-label">{{ 'products.icon' | t }}</span>
              <div class="icons" role="radiogroup" [attr.aria-label]="'products.icon' | t">
                @for (ic of icons; track ic.id) {
                  <button type="button" role="radio" class="ic" [class.on]="(d.icon ?? 'other') === ic.id"
                          [attr.aria-checked]="(d.icon ?? 'other') === ic.id" [title]="ic.label[prefs.lang()]" (click)="pickIcon(d, ic)">
                    <lt-product-icon [icon]="ic.id" [size]="30" />
                  </button>
                }
              </div>
            </div>
            <div class="row gap wrap">
              <div class="lt-field grow" [class.invalid]="!d.name.trim()">
                <label for="pname">{{ 'common.name' | t }}</label>
                <input id="pname" name="name" class="lt-input" [(ngModel)]="d.name" required />
              </div>
              <div class="lt-field grow">
                <label for="plevels">{{ 'products.levels' | t }}</label>
                <input id="plevels" class="lt-input" [placeholder]="'products.levelsHint' | t"
                       [value]="d.levels.join(', ')" (change)="setLevels(d, $any($event.target).value)" />
              </div>
            </div>
            <div class="lt-field">
              <label for="pdesc">{{ 'common.description' | t }}</label>
              <textarea id="pdesc" name="description" class="lt-input" rows="2" [(ngModel)]="d.description"></textarea>
            </div>
            <div>
              <div class="row gap">
                <h2 class="grow">{{ 'products.tree' | t }}</h2>
                <button class="lt-btn" type="button" (click)="addRoot(d)"><lt-icon name="create_new_folder" />{{ 'products.addRoot' | t }}</button>
              </div>
              <lt-node-editor [nodes]="d.children" [levels]="d.levels" />
            </div>
           </div>
            <div class="panel-foot">
              @if (d.id) {
                <button class="lt-btn danger" type="button" (click)="remove(d)"><lt-icon name="delete" />{{ 'common.delete' | t }}</button>
              }
              <span class="grow"></span>
              <button class="lt-btn" type="button" (click)="cancel()">{{ 'common.cancel' | t }}</button>
              <button class="lt-btn primary" type="submit" [disabled]="busy()"><lt-icon name="save" />{{ 'common.save' | t }}</button>
            </div>
          </form>
        } @else {
         <div class="panel-body pad">
          <h2>{{ 'products.startFrom' | t }}</h2>
          <div class="gallery">
            @for (ic of icons; track ic.id) {
              <button type="button" class="tile" (click)="create(ic)">
                <lt-product-icon [icon]="ic.id" [size]="56" />
                <span>{{ ic.label[prefs.lang()] }}</span>
              </button>
            }
          </div>
         </div>
        }
      </section>
    </div>
  `,
  styles: `
    .prod { grid-template-columns: minmax(220px, 300px) 1fr; }
    .panel-head h2 { margin: 0; }
    .edit { display: flex; flex-direction: column; min-height: 0; flex: 1; }
    .pad { padding: 1rem; }
    @media (max-width: 760px) { .prod { grid-template-columns: 1fr; } }
    .icons { display: flex; flex-wrap: wrap; gap: .25rem; }
    .ic { padding: .3rem; border: 1px solid transparent; border-radius: var(--radius); background: none; color: var(--text-muted); cursor: pointer; }
    .ic:hover { background: var(--surface-2); color: var(--text); }
    .ic.on { border-color: var(--primary); background: var(--primary-soft); color: var(--primary-strong); }
    .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: .75rem; }
    .tile {
      display: flex; flex-direction: column; align-items: center; gap: .5rem; padding: 1rem .5rem;
      border: 1px solid var(--border); border-radius: calc(var(--radius) * 1.5); background: var(--surface);
      color: var(--primary); font: inherit; cursor: pointer;
    }
    .tile span { color: var(--text); }
    .tile:hover { border-color: var(--primary); background: var(--primary-soft); }
  `,
  host: { style: 'display: block; height: 100%' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductsPage {
  protected readonly data = inject(DataService);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);
  protected readonly prefs = inject(PrefsService);
  protected readonly icons = PRODUCT_ICONS;

  protected readonly draft = signal<BaseProduct | null>(null);
  protected readonly busy = signal(false);
  private original = '';
  /** Query param `id`: prodotto da aprire (es. arrivando dall'assemblaggio). */
  readonly id = input<string>();

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        const p = id ? this.data.products().find((x) => x.id === id) : undefined;
        if (p) this.select(p);
      });
    });
  }

  /** Conferma prima di uscire con modifiche non salvate (guardia di rotta). */
  async canLeave(): Promise<boolean> {
    return !this.dirty() || this.confirm.ask(this.i18n.t('common.unsaved'), 'common.discard');
  }

  protected leafCount = (p: BaseProduct) => leaves(p).length;

  private dirty() {
    const d = this.draft();
    return !!d && JSON.stringify(d) !== this.original;
  }

  private async edit(p: BaseProduct | null) {
    if (this.dirty() && !(await this.confirm.ask(this.i18n.t('common.unsaved'), 'common.discard'))) return;
    this.draft.set(p ? clone(p) : null);
    this.original = p ? JSON.stringify(p) : '';
  }

  protected select(p: BaseProduct) {
    if (p.id !== this.draft()?.id) this.edit(p);
  }

  protected create(icon?: ProductIcon) {
    this.edit({
      id: '',
      name: icon && icon.id !== 'other' ? icon.label[this.prefs.lang()] : '',
      icon: icon?.id,
      levels: [],
      children: [{ id: newId(), name: '', baseTime: 0 }],
    });
  }

  /** Sceglie l'icona; se il nome è vuoto o è ancora quello di un'altra categoria, lo sostituisce. */
  protected pickIcon(d: BaseProduct, icon: ProductIcon) {
    const current = PRODUCT_ICONS.find((i) => i.id === (d.icon ?? 'other'));
    const untouched = !d.name.trim() || (current && Object.values(current.label).includes(d.name.trim()));
    d.icon = icon.id;
    if (untouched && icon.id !== 'other') d.name = icon.label[this.prefs.lang()];
  }

  protected cancel() {
    const id = this.draft()?.id;
    const saved = id ? this.data.products().find((p) => p.id === id) : undefined;
    this.draft.set(saved ? clone(saved) : null);
    this.original = saved ? JSON.stringify(saved) : '';
  }

  protected setLevels(d: BaseProduct, text: string) {
    d.levels = text.split(',').map((s) => s.trim()).filter(Boolean);
  }

  protected addRoot(d: BaseProduct) {
    d.children = [...d.children, { id: newId(), name: '', baseTime: 0 }];
  }

  protected async save() {
    const d = this.draft();
    if (!d) return;
    this.busy.set(true);
    const saved = await this.data.saveProduct(d);
    this.busy.set(false);
    if (saved) {
      this.draft.set(clone(saved));
      this.original = JSON.stringify(saved);
    }
  }

  protected async remove(d: BaseProduct) {
    if (!(await this.confirm.ask(this.i18n.t('common.confirmDelete', d.name)))) return;
    if (await this.data.deleteProduct(d)) {
      this.draft.set(null);
      this.original = '';
    }
  }
}
