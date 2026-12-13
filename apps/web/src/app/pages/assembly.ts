import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked, WritableSignal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  Accessory,
  AccessoryUse,
  BaseProduct,
  CategoryNode,
  chooseLabs,
  computeTimes,
  effectiveQuantity,
  LabStrategy,
  LabTime,
  FinishedProduct,
  findPath,
  isApplicable,
  isCategory,
  isLeaf,
  nodeAt,
  PartCategory,
  partUnit,
  pickTime,
  TimeBreakdown,
} from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { PrefsService } from '../core/prefs.service';
import { ViewState } from '../core/view-state';
import { DragPayload, dragging, dropped, endDrag, startDrag } from '../ui/dnd';
import { DrillList, DrillNode } from '../ui/drill-list';
import { FinishedList } from '../ui/finished-list';
import { PhotoField } from '../ui/photo-field';
import { ProductIconView } from '../ui/product-icons';
import { ConfirmService, Dur, Icon } from '../ui/ui';
import { formatQuantity, timesRange, unitSuffix } from './times-label';

type Tab = 'products' | 'parts';

const emptyDraft = (): FinishedProduct => ({ id: '', name: '', productId: '', leafId: '', accessories: [] });

/** Vista assemblaggio: elenco a sinistra, editor al centro, prodotti base o parti compatibili a destra. */
@Component({
  selector: 'lt-assembly',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, TPipe, Icon, Dur, DrillList, FinishedList, ProductIconView, PhotoField],
  template: `
    <div class="cols asm">
      <lt-finished-list [(query)]="state.assemblyQuery" [isSelected]="isCurrent" [selected]="d().id || d().leafId ? 1 : 0" [(fold)]="state.assemblyFolded" (picked)="open($event.fp.id)" />

      <!-- Editor -->
      <section class="panel editor">
        <header class="panel-head head">
          <lt-photo-field [image]="d().image" (imageChange)="patch({ image: $event })" [width]="128" />
          <div class="grow stack fields">
            <div class="row gap">
              <input class="lt-input title" [class.invalid]="touched() && !d().name.trim()" [placeholder]="'asm.namePh' | t"
                     [ngModel]="d().name" (ngModelChange)="patch({ name: $event })" [attr.aria-label]="'common.name' | t" />
              <input class="lt-input code mono" [placeholder]="'fp.code' | t" [ngModel]="d().code ?? ''"
                     (ngModelChange)="patch({ code: $event })" [attr.aria-label]="'fp.code' | t" />
              <input class="lt-input season" list="lt-seasons" [placeholder]="'fp.season' | t" [ngModel]="d().season ?? ''"
                     (ngModelChange)="patch({ season: $event || undefined })" [attr.aria-label]="'fp.season' | t" [title]="'fp.season' | t" />
              <datalist id="lt-seasons">
                @for (s of data.seasons(); track s) { <option [value]="s"></option> }
              </datalist>
            </div>
            <textarea class="lt-input" rows="2" [placeholder]="'fp.notes' | t" [ngModel]="d().notes ?? ''"
                      (ngModelChange)="patch({ notes: $event })" [attr.aria-label]="'fp.notes' | t"></textarea>
          </div>
          <div class="total">
            <span class="lt-label">{{ 'time.total' | t }}</span>
            <span class="mono"><lt-dur [value]="times()?.total ?? null" /></span>
            @if (times()?.labs; as n) {
              <span class="labs muted">{{ (n === 1 ? 'asm.labOne' : 'asm.labCount') | t: n }}</span>
            }
            @if (hasChoices()) {
              <span class="quick">
                <button class="lt-btn icon" (click)="quick('time')" [title]="'asm.quickTime' | t"><lt-icon name="timer" [size]="18" /></button>
                <button class="lt-btn icon" (click)="quick('labs')" [title]="'asm.quickLabs' | t"><lt-icon name="workspaces" [size]="18" /></button>
              </span>
            }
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
              <ng-container *ngTemplateOutlet="labCell; context: { times: b.leaf.times, lab: d().baseLabId, row: -1 }" />
              <span class="mono"><lt-dur [value]="b.time" /></span>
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
                    @switch (measure(u)) {
                      @case ('meter') {
                        <span class="qty">
                          <input class="lt-input mono meters" type="number" min="0.01" step="0.05"
                                 [value]="u.quantity" (change)="setMeters(i, $any($event.target))"
                                 [attr.aria-label]="'unit.meters' | t" [title]="'unit.meters' | t" />
                          <span class="muted">m</span>
                        </span>
                      }
                      @case ('lump') {
                        <span class="qty muted small">{{ 'unit.lump' | t }}</span>
                      }
                      @default {
                        <span class="qty">
                          <button class="lt-btn icon" (click)="addQty(i, -1)" [disabled]="u.quantity <= 1" [attr.aria-label]="'-'">
                            <lt-icon name="remove" [size]="16" />
                          </button>
                          <span class="mono">{{ u.quantity }}</span>
                          <button class="lt-btn icon" (click)="addQty(i, 1)" [attr.aria-label]="'+'"><lt-icon name="add" [size]="16" /></button>
                        </span>
                      }
                    }
                    <ng-container *ngTemplateOutlet="labCell; context: { times: data.partById().get(u.accessoryId)?.times, lab: u.labId, row: i }" />
                    <span class="mono muted unit">@if (measure(u) !== 'lump') {× }<lt-dur [value]="unit(u)" />{{ per(u) }}</span>
                    <span class="mono sub"><lt-dur [value]="unit(u) * qty(u)" /></span>
                    <button class="lt-btn icon danger" (click)="removeUse(u.accessoryId)" [title]="'common.delete' | t">
                      <lt-icon name="close" [size]="18" />
                    </button>
                  </li>
                }
              </ul>
            }
            <p class="hint muted wide"><lt-icon name="move_down" />{{ 'asm.dropParts' | t }}</p>
            <p class="hint muted narrow"><lt-icon name="touch_app" />{{ 'asm.pickPartsTouch' | t }}</p>
          } @else {
            <div class="empty muted">
              <lt-icon name="backpack" [size]="48" />
              @if (data.products().length) {
                <p class="wide">{{ 'asm.dropBase' | t }}</p>
                <p class="narrow">{{ 'asm.pickBaseTouch' | t }}</p>
              } @else {
                <p>{{ 'fp.noProducts' | t }}</p>
              }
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
          <button class="lt-btn accent" [disabled]="!d().id && !dirty()" (click)="open('')"><lt-icon name="add" />{{ 'fp.newShort' | t }}</button>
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

    <!-- Laboratorio di una riga: scelta se ci sono più tempi, altrimenti solo il nome (se c'è) -->
    <ng-template #labCell let-times="times" let-lab="lab" let-row="row">
      @if (times?.length > 1) {
        <select class="lt-select lab" (change)="setLab(row, $any($event.target).value)" [attr.aria-label]="'times.lab' | t">
          @for (t of times; track t.labId) {
            <option [value]="t.labId" [selected]="t.labId === pickLab(times, lab)">{{ data.labName(t.labId) }}</option>
          }
        </select>
      } @else if (data.labName(times?.[0]?.labId); as name) {
        <span class="lab muted">{{ name }}</span>
      }
    </ng-template>
  `,
  styles: `
    .asm { grid-template-columns: minmax(220px, 280px) minmax(360px, 1fr) minmax(240px, 320px); }
    .head { align-items: flex-start; }
    .fields > * + * { margin-top: .4rem; }
    .fields textarea { width: 100%; resize: vertical; }
    .title { flex: 1; font-size: 1.15rem; font-weight: 600; }
    .code { width: 8em; }
    .season { width: 8em; }
    .total { display: flex; flex-direction: column; align-items: flex-end; min-width: 6rem; }
    .total .mono { font-size: 1.6rem; font-weight: 600; color: var(--primary); line-height: 1.1; }
    .total .labs { font-size: .8rem; }
    .quick { display: inline-flex; gap: .1rem; margin-top: .2rem; }
    select.lab { padding: .2rem .3rem; font-size: .8rem; max-width: 12em; flex: none; cursor: pointer; text-overflow: ellipsis; }
    span.lab { font-size: .8rem; max-width: 12em; flex: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .drop { padding: .75rem; outline: 2px dashed transparent; outline-offset: -6px; transition: outline-color .1s; }
    .drop.over { outline-color: var(--primary); background: color-mix(in srgb, var(--primary-soft) 40%, transparent); }
    .base {
      display: flex; align-items: center; gap: .75rem; padding: .6rem .75rem;
      border-radius: var(--radius); background: var(--g-soft);
    }
    .pi { color: var(--primary); }
    .uses { list-style: none; margin: .5rem 0 0; padding: 0; display: grid; gap: .3rem; }
    .uses li {
      display: flex; align-items: center; gap: .5rem; padding: .3rem .4rem .3rem .3rem;
      border-radius: var(--radius); background: var(--g-btn); cursor: grab;
    }
    .uses li.bad { background: var(--g-danger); }
    .qty { display: inline-flex; align-items: center; gap: .1rem; }
    .qty .mono { min-width: 1.5em; text-align: center; }
    .qty { min-width: 6.2em; justify-content: center; }
    .meters { width: 4.6em; padding: .15rem .3rem; text-align: right; }
    .unit { font-size: .8rem; min-width: 4.5em; text-align: right; }
    .sub { min-width: 3.5em; text-align: right; }
    .hint { display: flex; align-items: center; gap: .4rem; font-size: .85rem; margin: .75rem 0 0; }
    .empty { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 1rem; }
    .palette.over { background: var(--g-danger); }
    .palette .panel-body { display: flex; flex-direction: column; }
    .palette lt-drill-list { flex: 1; }
    .remove-zone { margin: auto; display: flex; flex-direction: column; align-items: center; gap: .5rem; color: var(--danger); }
    @media (max-width: 1000px) { .asm { grid-template-columns: 1fr; grid-auto-rows: minmax(300px, auto); height: auto; } }
    .narrow { display: none; }
    /* telefono: intestazione su più righe, righe delle parti a capo, testi per il tocco */
    @media (max-width: 760px) {
      .wide { display: none; }
      .narrow { display: flex; }
      .empty .narrow { display: block; }
      .asm { grid-auto-rows: auto; }
      .asm > lt-finished-list { max-height: 35dvh; }
      .asm > section.panel { min-height: 300px; }
      .head { flex-wrap: wrap; }
      .head .fields { order: 3; flex-basis: 100%; }
      .head .total { margin-left: auto; }
      .fields .row { flex-wrap: wrap; }
      .title { flex-basis: 100%; }
      .code, .season { flex: 1; width: 0; }
      .base { flex-wrap: wrap; gap: .5rem; }
      .base > .grow { flex-basis: calc(100% - 3.5rem); }
      .uses li { flex-wrap: wrap; row-gap: .2rem; cursor: default; }
      .uses li > .grow { flex-basis: calc(100% - 3rem); }
      .grip, .unit { display: none; }
      .uses li .sub { margin-left: auto; }
      .panel-foot { flex-wrap: wrap; }
    }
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
  private readonly prefs = inject(PrefsService);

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
    const path = product ? findPath(product, draft.leafId) : null;
    this.productPath.set(product && path?.length ? [product.id, ...path.slice(0, -1).map((n) => n.id)] : []);
  }

  protected readonly isCurrent = (id: string) => this.d().id === id;

  protected readonly product = computed(() => this.data.productById().get(this.d().productId));

  protected readonly base = computed(() => {
    const product = this.product();
    if (!product) return null;
    const path = findPath(product, this.d().leafId);
    const leaf = nodeAt(product, this.d().leafId);
    if (!path || !leaf || !isLeaf(leaf)) return null;
    const time = pickTime(leaf.times, this.d().baseLabId)?.time ?? 0;
    return { product, leaf, time, path: [product.name, ...path.map((n) => n.name)].join(' › ') };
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

  /**
   * Albero dei prodotti base per la palette: le foglie (anche un prodotto base foglia) si
   * trascinano nell'editor; gli elementi incompleti e le categorie senza foglie non compaiono.
   */
  protected readonly productNodes = computed<DrillNode[]>(() => {
    const toNode = (p: BaseProduct, n: CategoryNode, productIcon?: string): DrillNode | null => {
      const base = { id: n.id, name: n.name, hint: n.description, productIcon };
      if (isLeaf(n)) return { ...base, icon: 'radio_button_unchecked', time: timesRange(n.times), drag: { kind: 'leaf', productId: p.id, leafId: n.id } };
      if (!isCategory(n)) return null;
      const children = n.children!.map((c) => toNode(p, c)).filter((c): c is DrillNode => !!c);
      return children.length ? { ...base, folder: true, children } : null;
    };
    return this.data.products().map((p) => toNode(p, p, p.icon ?? 'other')).filter((n): n is DrillNode => !!n);
  });

  /** Parti compatibili con la base scelta, nelle loro categorie (solo quelle non vuote). */
  protected readonly partNodes = computed<DrillNode[]>(() => {
    const product = this.product();
    const leafId = this.d().leafId;
    if (!product || !leafId) return [];
    const used = new Map(this.d().accessories.map((u) => [u.accessoryId, u.quantity]));
    const parts = this.data.accessories().filter((a) => isApplicable(a, product, leafId));
    const badge = (a: Accessory) => {
      const q = used.get(a.id);
      if (q === undefined) return undefined;
      const unit = partUnit(a);
      return unit === 'lump' ? '✓' : unit === 'meter' ? formatQuantity(unit, q, this.prefs.lang()) : `× ${q}`;
    };
    const partNode = (a: Accessory): DrillNode => ({
      id: a.id,
      name: a.name,
      icon: 'extension',
      time: timesRange(a.times),
      per: unitSuffix(partUnit(a)),
      badge: badge(a),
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

  protected unit = (u: AccessoryUse) => pickTime(this.data.partById().get(u.accessoryId)?.times, u.labId)?.time ?? 0;
  /** Unità di misura della parte di una riga. */
  protected measure = (u: AccessoryUse) => partUnit(this.data.partById().get(u.accessoryId));
  protected per = (u: AccessoryUse) => unitSuffix(this.measure(u));
  /** Quantità che conta nel calcolo (a corpo = 1). */
  protected qty = (u: AccessoryUse) => effectiveQuantity(this.data.partById().get(u.accessoryId), u.quantity);

  /** Laboratorio effettivo di una riga (senza scelta valida vale il primo tempo). */
  protected pickLab = (times: LabTime[], lab?: string) => pickTime(times, lab)?.labId;

  /** Imposta il laboratorio di una riga: -1 = base, altrimenti indice della parte. */
  protected setLab(row: number, labId: string) {
    if (row < 0) this.patch({ baseLabId: labId });
    else this.d.update((d) => ({ ...d, accessories: d.accessories.map((u, j) => (j === row ? { ...u, labId } : u)) }));
  }

  /** True se almeno una riga ha più tempi (quindi un laboratorio da scegliere). */
  protected readonly hasChoices = computed(() => {
    const b = this.base();
    if (!b) return false;
    return (b.leaf.times?.length ?? 0) > 1 || this.d().accessories.some((u) => (this.data.partById().get(u.accessoryId)?.times.length ?? 0) > 1);
  });

  /** Scorciatoie: tempo minore o meno laboratori su tutte le righe. */
  protected quick(strategy: LabStrategy) {
    const product = this.product();
    if (product) this.d.set(chooseLabs(this.d(), product, this.data.accessories(), strategy));
  }

  protected patch(change: Partial<FinishedProduct>) {
    this.d.update((d) => ({ ...d, ...change }));
  }

  // --- base e parti ---

  protected pickLeaf(n: DrillNode) {
    if (n.drag?.kind === 'leaf') this.setBase(n.drag.productId, n.drag.leafId);
  }

  /** Percorso leggibile di una foglia: "Zaino › Medio". */
  private leafLabel(productId: string, leafId: string): string {
    const product = this.data.productById().get(productId);
    if (!product) return '?';
    return [product.name, ...(findPath(product, leafId) ?? []).map((n) => n.name)].join(' › ');
  }

  /** Imposta la base; se ce n'era già una chiede conferma (le parti non compatibili vengono tolte). */
  private async setBase(productId: string, leafId: string) {
    const product = this.data.productById().get(productId);
    if (!product) return;
    const current = this.d();
    if (current.leafId === leafId && current.productId === productId) {
      this.tab.set('parts');
      return;
    }
    if (current.leafId) {
      const dropped = current.accessories.filter((u) => {
        const part = this.data.partById().get(u.accessoryId);
        return !part || !isApplicable(part, product, leafId);
      }).length;
      const text = [
        this.i18n.t('asm.confirmBase', current.name || '…', this.leafLabel(current.productId, current.leafId), this.leafLabel(productId, leafId)),
        dropped ? this.i18n.t('asm.confirmBaseDrop', dropped) : '',
      ].filter(Boolean).join(' ');
      if (!(await this.confirm.ask(text, 'asm.doChange'))) return;
    }
    this.d.update((d) => ({
      ...d,
      productId,
      leafId,
      baseLabId: undefined,
      // restano solo le parti compatibili con la nuova base
      accessories: d.accessories.filter((u) => {
        const part = this.data.partById().get(u.accessoryId);
        return part && isApplicable(part, product, leafId);
      }),
    }));
    if (!this.d().name.trim()) this.patch({ name: product.name + ' ' + (findPath(product, leafId)?.map((x) => x.name).join(' ') ?? '') });
    this.tab.set('parts');
  }

  protected async removeBase() {
    const d = this.d();
    if (d.id && !(await this.confirm.ask(this.i18n.t('asm.confirmRemoveBase', d.name || '…'), 'asm.doRemove'))) return;
    this.patch({ productId: '', leafId: '', baseLabId: undefined });
    this.tab.set('products');
  }

  protected pickPart(n: DrillNode) {
    if (n.drag?.kind === 'part') this.addPart(n.drag.id);
  }

  /** Aggiunge una parte (1 pezzo, 1 metro o a corpo); di nuovo: un pezzo in più, mentre metri e a corpo restano. */
  private addPart(id: string) {
    if (!this.compatible(id)) return;
    const unit = partUnit(this.data.partById().get(id));
    this.d.update((d) => {
      const has = d.accessories.some((u) => u.accessoryId === id);
      if (has && unit !== 'piece') return d;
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

  /** Lunghezza in metri di una riga (al metro), al millimetro; un valore non valido rimette quello di prima. */
  protected setMeters(i: number, input: HTMLInputElement) {
    const quantity = Math.round(input.valueAsNumber * 1000) / 1000;
    if (!(quantity > 0)) {
      input.value = String(this.d().accessories[i].quantity);
      return;
    }
    this.d.update((d) => ({ ...d, accessories: d.accessories.map((u, j) => (j === i ? { ...u, quantity } : u)) }));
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
