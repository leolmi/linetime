import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked, WritableSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  Accessory,
  BaseProduct,
  CategoryNode,
  computeTimes,
  FinishedProduct,
  findPath,
  formatDuration,
  isApplicable,
  isLeaf,
  PartCategory,
  TimeBreakdown,
} from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { ViewState } from '../core/view-state';
import { DragPayload, dragging, dropped, endDrag, startDrag } from '../ui/dnd';
import { DrillList, DrillNode } from '../ui/drill-list';
import { FinishedList } from '../ui/finished-list';
import { ProductIconView } from '../ui/product-icons';
import { ConfirmService, DurPipe, Icon } from '../ui/ui';

type Tab = 'products' | 'parts';

const emptyDraft = (): FinishedProduct => ({ id: '', name: '', productId: '', leafId: '', accessories: [] });

/** Vista assemblaggio: elenco a sinistra, editor al centro, prodotti base o parti compatibili a destra. */
@Component({
  selector: 'lt-assembly',
  imports: [FormsModule, RouterLink, TPipe, Icon, DurPipe, DrillList, FinishedList, ProductIconView],
  template: `
    <div class="cols asm">
      <lt-finished-list [(query)]="state.assemblyQuery" [isSelected]="isCurrent" (picked)="open($event.id)">
        <button class="lt-btn icon" (click)="open('')" [title]="'fp.new' | t"><lt-icon name="add" /></button>
      </lt-finished-list>

      <!-- Editor -->
      <section class="panel editor">
        <header class="panel-head head">
          <div class="grow stack fields">
            <div class="row gap">
              <input class="lt-input title" [class.invalid]="touched() && !d().name.trim()" [placeholder]="'asm.namePh' | t"
                     [ngModel]="d().name" (ngModelChange)="patch({ name: $event })" [attr.aria-label]="'common.name' | t" />
              <input class="lt-input code mono" [placeholder]="'fp.code' | t" [ngModel]="d().code ?? ''"
                     (ngModelChange)="patch({ code: $event })" [attr.aria-label]="'fp.code' | t" />
            </div>
            <textarea class="lt-input" rows="2" [placeholder]="'fp.notes' | t" [ngModel]="d().notes ?? ''"
                      (ngModelChange)="patch({ notes: $event })" [attr.aria-label]="'fp.notes' | t"></textarea>
          </div>
          <div class="total">
            <span class="lt-label">{{ 'time.total' | t }}</span>
            <span class="mono">{{ (times()?.total ?? null) | dur }}</span>
          </div>
        </header>

        <div class="panel-body drop" [class.over]="overEditor()" (dragover)="dragOverEditor($event)"
             (dragleave)="leave($event, overEditor)" (drop)="dropOnEditor($event)">
          @if (base(); as b) {
            <div class="base">
              <lt-product-icon [icon]="b.product.icon" [size]="40" class="pi" />
              <div class="grow">
                <div class="lt-label">{{ 'asm.base' | t }}</div>
                <strong>{{ b.path }}</strong>
              </div>
              <span class="mono">{{ b.leaf.baseTime | dur }}</span>
              <button class="lt-btn icon" (click)="tab.set('products')" [title]="'asm.change' | t"><lt-icon name="swap_horiz" /></button>
              <button class="lt-btn icon danger" (click)="removeBase()" [title]="'asm.removeBase' | t"><lt-icon name="close" /></button>
            </div>
            @if (d().accessories.length) {
              <ul class="uses">
                @for (u of d().accessories; track u.accessoryId; let i = $index) {
                  <li draggable="true" (dragstart)="dragUse($event, u.accessoryId)" (dragend)="endDrag()"
                      [class.bad]="!compatible(u.accessoryId)" [title]="partHint(u.accessoryId)">
                    <lt-icon name="drag_indicator" [size]="18" class="muted grip" />
                    <span class="grow">{{ data.partLabel(u.accessoryId) }}</span>
                    <span class="qty">
                      <button class="lt-btn icon" (click)="addQty(i, -1)" [disabled]="u.quantity <= 1" [attr.aria-label]="'-'">
                        <lt-icon name="remove" [size]="16" />
                      </button>
                      <span class="mono">{{ u.quantity }}</span>
                      <button class="lt-btn icon" (click)="addQty(i, 1)" [attr.aria-label]="'+'"><lt-icon name="add" [size]="16" /></button>
                    </span>
                    <span class="mono muted unit">× {{ unit(u.accessoryId) | dur }}</span>
                    <span class="mono sub">{{ unit(u.accessoryId) * u.quantity | dur }}</span>
                    <button class="lt-btn icon danger" (click)="removeUse(u.accessoryId)" [title]="'common.delete' | t">
                      <lt-icon name="close" [size]="18" />
                    </button>
                  </li>
                }
              </ul>
            }
            <p class="hint muted"><lt-icon name="move_down" />{{ 'asm.dropParts' | t }}</p>
          } @else {
            <div class="empty muted">
              <lt-icon name="backpack" [size]="48" />
              <p>{{ (data.products().length ? 'asm.dropBase' : 'fp.noProducts') | t }}</p>
            </div>
          }
        </div>

        <footer class="panel-foot">
          @if (d().id) {
            <button class="lt-btn danger" (click)="remove()"><lt-icon name="delete" />{{ 'common.delete' | t }}</button>
          }
          <a class="lt-btn" [routerLink]="['/registry', tab() === 'parts' ? 'parts' : 'products']"
             [queryParams]="tab() === 'products' && d().productId ? { id: d().productId } : {}">
            <lt-icon name="inventory_2" />{{ 'nav.registry' | t }}
          </a>
          <span class="grow"></span>
          @if (dirty()) {
            <button class="lt-btn" (click)="revert()">{{ 'common.cancel' | t }}</button>
          }
          <button class="lt-btn primary" [disabled]="busy() || !d().leafId || !dirty()" (click)="save()">
            <lt-icon name="save" />{{ 'common.save' | t }}
          </button>
        </footer>
      </section>

      <!-- Oggetti utilizzabili -->
      <section class="panel palette" [class.over]="overPalette()" (dragover)="dragOverPalette($event)"
               (dragleave)="leave($event, overPalette)" (drop)="dropOnPalette($event)">
        <div class="panel-head">
          <div class="tabs grow">
            <button [class.on]="tab() === 'products'" (click)="tab.set('products')"><lt-icon name="category" [size]="18" />{{ 'asm.tabProducts' | t }}</button>
            <button [class.on]="tab() === 'parts'" [disabled]="!d().leafId" (click)="tab.set('parts')"><lt-icon name="extension" [size]="18" />{{ 'asm.tabParts' | t }}</button>
          </div>
        </div>
        <div class="panel-body">
          @if (overPalette()) {
            <div class="remove-zone"><lt-icon name="delete" [size]="32" />{{ 'asm.dropRemove' | t }}</div>
          } @else if (tab() === 'products') {
            <lt-drill-list [nodes]="productNodes()" [rootLabel]="'asm.tabProducts' | t" [(path)]="productPath"
                           [selectedId]="d().leafId" [emptyText]="'fp.noProducts' | t" (pick)="pickLeaf($event)" />
          } @else {
            <lt-drill-list [nodes]="partNodes()" [rootLabel]="'asm.tabParts' | t" [(path)]="partPath"
                           [emptyText]="'asm.noParts' | t" (pick)="pickPart($event)" />
          }
        </div>
      </section>
    </div>
  `,
  styles: `
    .asm { grid-template-columns: minmax(220px, 280px) minmax(360px, 1fr) minmax(240px, 320px); }
    .head { align-items: flex-start; }
    .fields > * + * { margin-top: .4rem; }
    .fields textarea { width: 100%; resize: vertical; }
    .title { flex: 1; font-size: 1.15rem; font-weight: 600; }
    .code { width: 8em; }
    .total { display: flex; flex-direction: column; align-items: flex-end; min-width: 6rem; }
    .total .mono { font-size: 1.6rem; font-weight: 600; color: var(--primary); line-height: 1.1; }
    .drop { padding: .75rem; outline: 2px dashed transparent; outline-offset: -6px; transition: outline-color .1s; }
    .drop.over { outline-color: var(--primary); background: color-mix(in srgb, var(--primary-soft) 40%, transparent); }
    .base {
      display: flex; align-items: center; gap: .75rem; padding: .6rem .75rem;
      border: 1px solid var(--primary); border-radius: var(--radius); background: var(--primary-soft);
    }
    .pi { color: var(--primary); }
    .uses { list-style: none; margin: .5rem 0 0; padding: 0; display: grid; gap: .3rem; }
    .uses li {
      display: flex; align-items: center; gap: .5rem; padding: .3rem .4rem .3rem .3rem;
      border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); cursor: grab;
    }
    .uses li.bad { border-color: var(--danger); }
    .qty { display: inline-flex; align-items: center; gap: .1rem; }
    .qty .mono { min-width: 1.5em; text-align: center; }
    .unit { font-size: .8rem; min-width: 4.5em; text-align: right; }
    .sub { min-width: 3.5em; text-align: right; }
    .hint { display: flex; align-items: center; gap: .4rem; font-size: .85rem; margin: .75rem 0 0; }
    .empty { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 1rem; }
    .palette.over { border-color: var(--danger); }
    .palette .panel-body { display: flex; flex-direction: column; }
    .palette lt-drill-list { flex: 1; }
    .remove-zone { margin: auto; display: flex; flex-direction: column; align-items: center; gap: .5rem; color: var(--danger); }
    @media (max-width: 1000px) { .asm { grid-template-columns: 1fr; grid-auto-rows: minmax(300px, auto); height: auto; } }
  `,
  host: { style: 'display: block; height: 100%' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssemblyPage {
  protected readonly data = inject(DataService);
  protected readonly state = inject(ViewState);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);

  /** Parametro di rotta: id del prodotto assemblato (assente = nuovo). */
  readonly id = input<string>('');

  protected readonly d = signal<FinishedProduct>(emptyDraft());
  private readonly original = signal(JSON.stringify(emptyDraft()));
  protected readonly dirty = computed(() => JSON.stringify(this.d()) !== this.original());
  protected readonly touched = signal(false);
  protected readonly busy = signal(false);
  protected readonly tab = signal<Tab>('products');
  protected readonly productPath = signal<string[]>([]);
  protected readonly partPath = signal<string[]>([]);
  protected readonly overEditor = signal(false);
  protected readonly overPalette = signal(false);
  protected readonly endDrag = endDrag;

  constructor() {
    // Carica il prodotto indicato dalla rotta (anche quando cambia restando nella vista).
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  private load(id: string) {
    const fp = id ? this.data.finished().find((f) => f.id === id) : undefined;
    if (id && !fp) {
      this.router.navigate(['/assembly'], { replaceUrl: true });
      return;
    }
    const draft = fp ? structuredClone(fp) : emptyDraft();
    this.d.set(draft);
    this.original.set(JSON.stringify(draft));
    this.touched.set(false);
    this.tab.set(draft.leafId ? 'parts' : 'products');
    this.partPath.set([]);
    const product = this.data.productById().get(draft.productId);
    // la palette dei prodotti si apre sul livello che contiene la foglia scelta
    this.productPath.set(product ? [product.id, ...(findPath(product, draft.leafId) ?? []).slice(0, -1).map((n) => n.id)] : []);
  }

  protected readonly isCurrent = (id: string) => this.d().id === id;

  protected readonly product = computed(() => this.data.productById().get(this.d().productId));

  protected readonly base = computed(() => {
    const product = this.product();
    if (!product) return null;
    const path = findPath(product, this.d().leafId);
    const leaf = path?.[path.length - 1];
    if (!path || !leaf || !isLeaf(leaf)) return null;
    return { product, leaf, path: [product.name, ...path.map((n) => n.name)].join(' › ') };
  });

  protected readonly times = computed<TimeBreakdown | null>(() => {
    const product = this.product();
    if (!product || !this.base()) return null;
    try {
      return computeTimes(this.d(), product, this.data.accessories());
    } catch {
      return null;
    }
  });

  /** Albero dei prodotti base per la palette: le foglie si trascinano nell'editor. */
  protected readonly productNodes = computed<DrillNode[]>(() => {
    const leafNode = (p: BaseProduct, n: CategoryNode): DrillNode =>
      isLeaf(n)
        ? { id: n.id, name: n.name, icon: 'radio_button_unchecked', meta: formatDuration(n.baseTime ?? 0), drag: { kind: 'leaf', productId: p.id, leafId: n.id } }
        : { id: n.id, name: n.name, folder: true, children: (n.children ?? []).map((c) => leafNode(p, c)) };
    return this.data.products().map((p) => ({
      id: p.id,
      name: p.name,
      folder: true,
      productIcon: p.icon ?? 'other',
      hint: p.description,
      children: p.children.map((n) => leafNode(p, n)),
    }));
  });

  /** Parti compatibili con la base scelta, nelle loro categorie (solo quelle non vuote). */
  protected readonly partNodes = computed<DrillNode[]>(() => {
    const product = this.product();
    const leafId = this.d().leafId;
    if (!product || !leafId) return [];
    const used = new Map(this.d().accessories.map((u) => [u.accessoryId, u.quantity]));
    const parts = this.data.accessories().filter((a) => isApplicable(a, product, leafId));
    const partNode = (a: Accessory): DrillNode => ({
      id: a.id,
      name: a.name,
      icon: 'extension',
      meta: formatDuration(a.duration, a.duration % 60 !== 0),
      badge: used.has(a.id) ? `× ${used.get(a.id)}` : undefined,
      hint: a.description,
      drag: { kind: 'part', id: a.id },
    });
    const level = (cats: PartCategory[], parentId?: string): DrillNode[] => [
      ...cats
        .map((c) => ({ id: c.id, name: c.name, folder: true, children: level(c.children ?? [], c.id) }))
        .filter((n) => n.children.length),
      ...parts.filter((a) => (a.categoryId ?? undefined) === parentId || (!parentId && !this.knownCategory(a))).map(partNode),
    ];
    return level(this.data.partCategories());
  });

  private knownCategory(a: Accessory) {
    return !!a.categoryId && this.data.partPath(a).length > 0;
  }

  protected compatible(id: string) {
    const product = this.product();
    const part = this.data.partById().get(id);
    return !!product && !!part && isApplicable(part, product, this.d().leafId);
  }

  protected partHint(id: string) {
    return this.compatible(id) ? (this.data.partById().get(id)?.description ?? '') : this.i18n.t('asm.incompatible');
  }

  protected unit = (id: string) => this.data.partById().get(id)?.duration ?? 0;

  protected patch(change: Partial<FinishedProduct>) {
    this.d.update((d) => ({ ...d, ...change }));
  }

  // --- base e parti ---

  protected pickLeaf(n: DrillNode) {
    if (n.drag?.kind === 'leaf') this.setBase(n.drag.productId, n.drag.leafId);
  }

  private setBase(productId: string, leafId: string) {
    const product = this.data.productById().get(productId);
    if (!product) return;
    this.d.update((d) => ({
      ...d,
      productId,
      leafId,
      // restano solo le parti compatibili con la nuova base
      accessories: d.accessories.filter((u) => {
        const part = this.data.partById().get(u.accessoryId);
        return part && isApplicable(part, product, leafId);
      }),
    }));
    if (!this.d().name.trim()) this.patch({ name: product.name + ' ' + (findPath(product, leafId)?.map((x) => x.name).join(' ') ?? '') });
    this.tab.set('parts');
  }

  protected removeBase() {
    this.patch({ productId: '', leafId: '' });
    this.tab.set('products');
  }

  protected pickPart(n: DrillNode) {
    if (n.drag?.kind === 'part') this.addPart(n.drag.id);
  }

  private addPart(id: string) {
    if (!this.compatible(id)) return;
    this.d.update((d) => {
      const has = d.accessories.some((u) => u.accessoryId === id);
      return {
        ...d,
        accessories: has
          ? d.accessories.map((u) => (u.accessoryId === id ? { ...u, quantity: u.quantity + 1 } : u))
          : [...d.accessories, { accessoryId: id, quantity: 1 }],
      };
    });
  }

  protected addQty(i: number, delta: number) {
    this.d.update((d) => ({
      ...d,
      accessories: d.accessories.map((u, j) => (j === i ? { ...u, quantity: Math.max(1, u.quantity + delta) } : u)),
    }));
  }

  protected removeUse(id: string) {
    this.d.update((d) => ({ ...d, accessories: d.accessories.filter((u) => u.accessoryId !== id) }));
  }

  // --- drag & drop ---

  protected dragUse(ev: DragEvent, id: string) {
    startDrag(ev, { kind: 'use', id });
  }

  private accept(ev: DragEvent, payload: DragPayload | null, effect: 'copy' | 'move') {
    if (!payload) return false;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = effect;
    return true;
  }

  /** dragleave scatta anche entrando nei figli: conta solo l'uscita vera dall'area. */
  protected leave(ev: DragEvent, flag: WritableSignal<boolean>) {
    const el = ev.currentTarget as HTMLElement;
    if (!el.contains(ev.relatedTarget as Node | null)) flag.set(false);
  }

  protected dragOverEditor(ev: DragEvent) {
    const p = dragging('leaf', 'part');
    this.overEditor.set(this.accept(ev, p && (p.kind === 'leaf' || !!this.d().leafId) ? p : null, 'copy'));
  }

  protected dropOnEditor(ev: DragEvent) {
    ev.preventDefault();
    this.overEditor.set(false);
    const p = dropped(ev);
    if (p?.kind === 'leaf') this.setBase(p.productId, p.leafId);
    else if (p?.kind === 'part') this.addPart(p.id);
  }

  protected dragOverPalette(ev: DragEvent) {
    this.overPalette.set(this.accept(ev, dragging('use'), 'move'));
  }

  protected dropOnPalette(ev: DragEvent) {
    ev.preventDefault();
    this.overPalette.set(false);
    const p = dropped(ev);
    if (p?.kind === 'use') this.removeUse(p.id);
  }

  // --- salvataggio e navigazione ---

  /** Chiede conferma se ci sono modifiche non salvate; usato anche dalla guardia di rotta. */
  async canLeave(): Promise<boolean> {
    if (!this.dirty()) return true;
    if (!(await this.confirm.ask(this.i18n.t('common.unsaved'), 'common.discard'))) return false;
    this.original.set(JSON.stringify(this.d()));
    return true;
  }

  protected async open(id: string) {
    if (id === this.d().id && id) return;
    if (!(await this.canLeave())) return;
    if (id === this.id() || (!id && !this.id())) this.load(id);
    else this.router.navigate(id ? ['/assembly', id] : ['/assembly']);
  }

  protected revert() {
    this.load(this.d().id);
  }

  protected async save() {
    this.touched.set(true);
    if (!this.d().name.trim()) return;
    this.busy.set(true);
    const saved = await this.data.saveFinished(this.d());
    this.busy.set(false);
    if (!saved) return;
    this.d.set(structuredClone(saved));
    this.original.set(JSON.stringify(saved));
    if (saved.id !== this.id()) this.router.navigate(['/assembly', saved.id], { replaceUrl: true });
  }

  protected async remove() {
    const d = this.d();
    if (!(await this.confirm.ask(this.i18n.t('common.confirmDelete', d.name)))) return;
    if (await this.data.deleteFinished(d)) {
      this.original.set(JSON.stringify(this.d()));
      this.router.navigate(['/assembly']);
    }
  }
}
