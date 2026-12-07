import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { BaseProduct, CategoryNode, findPath, isCategory, isLeaf, LabTime, MAX_DEPTH } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { PrefsService } from '../core/prefs.service';
import { ViewState } from '../core/view-state';
import { DrillList, DrillNode } from '../ui/drill-list';
import { NodeForm } from '../ui/node-form';
import { ConfirmService, Icon, newId } from '../ui/ui';
import { addTime, timesHint, timesRange } from './times-label';

const clone = <T>(v: T): T => structuredClone(v);
const focusName = () => setTimeout(() => (document.getElementById('nname') as HTMLInputElement | null)?.focus());

/**
 * Anagrafica dei prodotti base, con lo stesso schema delle parti: a sinistra la gerarchia,
 * a destra l'editor dell'elemento aperto o scelto. Ogni elemento (prodotto base compreso) è
 * vuoto, foglia (ha dei tempi) o categoria (ha dei figli). Le modifiche riguardano il prodotto
 * base aperto e si salvano insieme.
 */
@Component({
  selector: 'lt-products',
  imports: [TPipe, Icon, DrillList, NodeForm],
  template: `
    <div class="cols prod">
      <section class="panel">
        <div class="panel-head">
          <h2 class="grow">{{ 'products.title' | t }}</h2>
          @if (!trail().length && !selId()) {
            <button class="lt-btn primary" (click)="newProduct()"><lt-icon name="add" />{{ 'common.new' | t }}</button>
          }
        </div>
        <div class="panel-body col">
          <lt-drill-list [nodes]="nodes()" [rootLabel]="'products.root' | t" [path]="state.productsPath()" (pathChange)="onPath($event)"
                         [selectedId]="selId()" [tail]="selId() ? target()?.node?.name || '…' : null"
                         [emptyText]="'common.none' | t" (pick)="pick($event.id)" />
        </div>
      </section>

      <section class="panel">
        @if (target(); as t) {
          <div class="panel-body pad">
            <lt-node-form [node]="t.node" [withIcon]="!!t.product" [icon]="t.product?.icon" (iconChange)="setIcon($event)"
                          [category]="t.category" [summary]="'products.folderInfo' | t: t.leafCount : t.folderCount"
                          [leafText]="(t.product ? 'node.leafProduct' : 'node.leafVariant') | t" [canAddChild]="trail().length <= maxDepth"
                          (changed)="changed()" (timesChange)="setTimes(t.node, $event)" (addChild)="addChild()" />
          </div>
          <div class="panel-foot">
            <button class="lt-btn danger" (click)="remove()"><lt-icon name="delete" />{{ 'common.delete' | t }}</button>
            <span class="grow"></span>
            @if (dirty()) {
              <button class="lt-btn" (click)="cancel()">{{ 'common.cancel' | t }}</button>
            }
            @if (target(); as t) {
              @if (t.category) {
                <button class="lt-btn" [disabled]="trail().length > maxDepth" (click)="addChild()"><lt-icon name="add" />{{ 'node.addVariant' | t }}</button>
              } @else if (t.node.times?.length) {
                <button class="lt-btn" (click)="setTimes(t.node, addTime(t.node.times))"><lt-icon name="add" />{{ 'node.addTimeBtn' | t }}</button>
              }
            }
            <button class="lt-btn primary" [disabled]="busy() || !dirty()" (click)="save()"><lt-icon name="save" />{{ 'common.save' | t }}</button>
          </div>
        } @else {
          <div class="panel-body pad muted">{{ 'products.pick' | t }}</div>
        }
      </section>
    </div>
  `,
  styles: `
    .prod { grid-template-columns: minmax(260px, 360px) 1fr; }
    .panel-head h2 { margin: 0; }
    .col { display: flex; flex-direction: column; }
    .col lt-drill-list { flex: 1; }
    .pad { padding: 1rem; }
    @media (max-width: 760px) { .prod { grid-template-columns: 1fr; } }
  `,
  host: { style: 'display: block; height: 100%' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductsPage {
  protected readonly data = inject(DataService);
  protected readonly state = inject(ViewState);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);
  private readonly prefs = inject(PrefsService);
  protected readonly maxDepth = MAX_DEPTH;

  /** Copia di lavoro del prodotto base in modifica. */
  protected readonly draft = signal<BaseProduct | null>(null);
  private original = '';
  /** Elemento scelto (non aperto): una foglia del livello aperto o un prodotto base foglia. */
  protected readonly selId = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** Contatore per aggiornare la vista dopo modifiche in place del draft. */
  private readonly rev = signal(0);
  /** Query param `id`: prodotto da aprire (es. arrivando dall'assemblaggio). */
  readonly id = input<string>();

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        const p = id ? this.data.productById().get(id) : undefined;
        if (!p) return;
        if (isLeaf(p)) void this.pick(p.id);
        else void this.onPath([p.id]);
      });
    });
    // riapre il prodotto del percorso salvato; lo chiude se sparisce (es. dati di prova)
    effect(() => {
      const products = this.data.productById();
      untracked(() => {
        const d = this.draft();
        const id = this.state.productsPath()[0];
        if (d?.id && !products.has(d.id)) {
          this.open(null);
          this.state.productsPath.set([]);
        } else if (!d && id) {
          if (products.has(id)) this.open(products.get(id)!);
          else this.state.productsPath.set([]);
        }
      });
    });
  }

  protected readonly dirty = computed(() => {
    this.rev();
    const d = this.draft();
    return !!d && JSON.stringify(d) !== this.original;
  });

  protected changed() {
    this.rev.update((n) => n + 1);
  }

  async canLeave(): Promise<boolean> {
    return !this.dirty() || this.confirm.ask(this.i18n.t('common.unsaved'), 'common.discard');
  }

  /** Gerarchia mostrata: i prodotti salvati, con quello in modifica preso dalla copia di lavoro. */
  protected readonly nodes = computed<DrillNode[]>(() => {
    this.rev();
    this.data.labs();
    const d = this.draft();
    const lab = (id?: string) => this.data.labName(id);
    const incomplete = this.i18n.t('products.incomplete');
    const node = (n: CategoryNode, productIcon?: string): DrillNode => {
      const base = { id: n.id, name: n.name || '…', hint: n.description, productIcon };
      if (isCategory(n)) return { ...base, folder: true, badge: String(countLeaves(n.children!)), children: n.children!.map((c) => node(c)) };
      if (isLeaf(n)) {
        const hint = [n.description, n.times!.length > 1 ? timesHint(n.times, lab, this.prefs.showSeconds(), this.prefs.minutesOnly()) : ''].filter(Boolean).join(' · ');
        return { ...base, icon: 'radio_button_unchecked', time: timesRange(n.times), hint };
      }
      return { ...base, folder: true, muted: true, icon: 'pending', hint: n.description || incomplete, children: [] };
    };
    return this.data.products().map((saved) => {
      const p = d?.id === saved.id ? d : saved;
      return node(p, p.icon ?? 'other');
    });
  });

  /** Percorso aperto nella copia di lavoro: [prodotto, nodi…] (solo elementi non foglia). */
  protected readonly trail = computed<CategoryNode[]>(() => {
    this.rev();
    const d = this.draft();
    const path = this.state.productsPath();
    if (!d || path[0] !== d.id || isLeaf(d)) return [];
    const out: CategoryNode[] = [d];
    let list = d.children;
    for (const id of path.slice(1)) {
      const n = list.find((x) => x.id === id && !isLeaf(x));
      if (!n) break;
      out.push(n);
      list = n.children ?? [];
    }
    return out;
  });

  /** Elemento in modifica: quello scelto, altrimenti l'ultimo aperto. */
  protected readonly target = computed(() => {
    const d = this.draft();
    if (!d) return null;
    const trail = this.trail();
    let node: CategoryNode | null;
    let depth = 0;
    if (!trail.length) node = this.selId() === d.id ? d : null;
    else {
      const folder = trail[trail.length - 1];
      const sel = (folder.children ?? []).find((n) => n.id === this.selId());
      node = sel ?? folder;
      depth = sel ? trail.length : trail.length - 1;
    }
    if (!node) return null;
    const children = node.children ?? [];
    return {
      node,
      product: node === d ? d : null,
      category: isCategory(node),
      placeholder: depth ? (d.levels[depth - 1] ?? '') : '',
      leafCount: countLeaves(children),
      folderCount: children.filter(isCategory).length,
    };
  });

  private open(p: BaseProduct | null) {
    this.draft.set(p ? clone(p) : null);
    this.original = p ? JSON.stringify(p) : '';
    this.selId.set(null);
    this.changed();
  }

  /** Cambia il prodotto in modifica (con conferma se ci sono modifiche). */
  private async switchTo(id: string | null): Promise<boolean> {
    if ((this.draft()?.id ?? null) === id) return true;
    if (!(await this.canLeave())) return false;
    this.open(id ? (this.data.productById().get(id) ?? null) : null);
    return true;
  }

  protected async onPath(path: string[]) {
    if (!(await this.switchTo(path.length ? path[0] : (this.draft()?.id ?? null)))) {
      this.state.productsPath.set([...this.state.productsPath()]);
      return;
    }
    this.state.productsPath.set(path);
    this.selId.set(null);
  }

  /** Clic su una foglia: nel livello aperto o, alla radice, un prodotto base foglia. */
  protected async pick(id: string) {
    if (!this.state.productsPath().length || this.data.productById().has(id)) {
      if (!(await this.switchTo(id))) return;
      if (this.state.productsPath().length) this.state.productsPath.set([]);
    }
    this.selId.set(id);
  }

  protected async newProduct() {
    if (!(await this.canLeave())) return;
    const saved = await this.data.saveProduct({ id: '', name: this.i18n.t('products.newName'), icon: 'none', levels: [], children: [] });
    if (!saved) return;
    this.open(saved);
    this.state.productsPath.set([saved.id]);
    setTimeout(() => (document.getElementById('nname') as HTMLInputElement | null)?.select());
  }

  /** Aggiunge un elemento vuoto dentro quello aperto e lo apre. */
  protected addChild() {
    const trail = this.trail();
    const parent = trail[trail.length - 1];
    if (!parent || isLeaf(parent)) return;
    const node: CategoryNode = { id: newId(), name: '' };
    parent.children = [...(parent.children ?? []), node];
    this.state.productsPath.set([...trail.map((n) => n.id), node.id]);
    this.selId.set(null);
    this.changed();
    focusName();
  }

  /**
   * Tempi cambiati: l'elemento può passare da vuoto a foglia o viceversa. La foglia si sceglie
   * dal livello superiore, l'elemento vuoto si apre (per potergli aggiungere dei figli).
   */
  protected setTimes(node: CategoryNode, times: LabTime[]) {
    const wasLeaf = isLeaf(node);
    if (times.length) node.times = times;
    else delete node.times;
    const d = this.draft()!;
    if (!wasLeaf && isLeaf(node)) {
      const path = this.state.productsPath();
      const i = path.indexOf(node.id);
      this.state.productsPath.set(i >= 0 ? path.slice(0, i) : path);
      this.selId.set(node.id);
    } else if (wasLeaf && !isLeaf(node)) {
      const ids = node === d ? [d.id] : [d.id, ...(findPath(d, node.id) ?? []).map((n) => n.id)];
      this.state.productsPath.set(ids);
      this.selId.set(null);
    }
    this.changed();
  }

  protected readonly addTime = addTime;

  protected setIcon(icon: string | undefined) {
    const d = this.draft();
    if (!d) return;
    d.icon = icon;
    this.changed();
  }

  protected cancel() {
    const saved = this.data.productById().get(this.draft()?.id ?? '');
    const sel = this.selId();
    this.open(saved ?? null);
    if (!saved) this.state.productsPath.set([]);
    else {
      // resta sugli elementi che esistono ancora nella versione salvata
      const path = this.state.productsPath();
      const keep = path.filter((id, i) => i === 0 || !!findPath(saved, id));
      this.state.productsPath.set(isLeaf(saved) ? [] : keep);
      this.selId.set(sel && findPath(saved, sel) ? sel : null);
    }
  }

  protected async save() {
    const d = this.draft();
    if (!d) return;
    this.busy.set(true);
    const saved = await this.data.saveProduct(d);
    this.busy.set(false);
    if (saved) {
      const sel = this.selId();
      this.open(saved);
      this.selId.set(sel);
    }
  }

  protected async remove() {
    const t = this.target();
    const d = this.draft();
    if (!t || !d) return;
    if (!(await this.confirm.ask(this.i18n.t('common.confirmDelete', t.node.name || '…')))) return;
    if (t.product) {
      if (await this.data.deleteProduct(d)) {
        this.open(null);
        this.state.productsPath.set([]);
      }
      return;
    }
    const id = t.node.id;
    const copy = clone(d);
    const path = findPath(copy, id) ?? [];
    const parent: CategoryNode = path.length > 1 ? path[path.length - 2] : copy;
    parent.children = parent.children!.filter((n) => n.id !== id);
    if (parent !== copy && !parent.children.length) delete parent.children;
    const saved = await this.data.saveProduct(copy);
    if (!saved) return;
    const open = this.state.productsPath();
    this.open(saved);
    this.state.productsPath.set(open.includes(id) ? open.slice(0, open.indexOf(id)) : [...open]);
  }
}

function countLeaves(nodes: CategoryNode[]): number {
  return nodes.reduce((n, c) => n + (isLeaf(c) ? 1 : countLeaves(c.children ?? [])), 0);
}
