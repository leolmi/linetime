import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Accessory, categoryPath, LabTime, MAX_DEPTH, PartCategory, PartNodeInput, PartUnit, partUnit } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { PrefsService } from '../core/prefs.service';
import { ViewState } from '../core/view-state';
import { CompatPicker } from '../ui/compat-picker';
import { DrillList, DrillNode } from '../ui/drill-list';
import { NodeForm } from '../ui/node-form';
import { ConfirmService, Icon, newId } from '../ui/ui';
import { addTime, timesHint, timesRange, unitSuffix } from './times-label';

/** Elemento in modifica: con dei tempi è una parte, senza è una categoria (vuota o con figli). */
interface PartDraft extends PartNodeInput {
  /** Non ancora salvato. */
  isNew?: boolean;
}

const focusName = () => setTimeout(() => (document.getElementById('nname') as HTMLInputElement | null)?.focus());

/**
 * Anagrafica delle parti, identica a quella dei prodotti: a sinistra la gerarchia, a destra il
 * modulo dell'elemento aperto (categoria) o scelto (parte). Ogni elemento è vuoto, parte (ha dei
 * tempi) o categoria (contiene altri elementi).
 */
@Component({
  selector: 'lt-parts',
  imports: [TPipe, Icon, DrillList, NodeForm, CompatPicker],
  template: `
    <div class="cols parts">
      <section class="panel">
        <div class="panel-head">
          <h2 class="grow">{{ 'reg.parts' | t }}</h2>
          @if (!trail().length && !selId()) {
            <button class="lt-btn primary" (click)="addChild()"><lt-icon name="add" />{{ 'common.new' | t }}</button>
          }
        </div>
        <div class="panel-body col">
          <lt-drill-list [nodes]="nodes()" [rootLabel]="'parts.root' | t" [path]="state.partsPath()" (pathChange)="onPath($event)"
                         [selectedId]="selId()" [tail]="selId() ? draft()?.name || '…' : null"
                         [emptyText]="'common.none' | t" (pick)="pick($event.id)" />
        </div>
      </section>

      <section class="panel">
        @if (draft(); as d) {
          <div class="panel-body pad">
            <lt-node-form [node]="d" [category]="hasChildren()" [summary]="'parts.categoryInfo' | t: counts().parts : counts().cats"
                          [leafText]="'node.leafPart' | t" [canAddChild]="trail().length < maxDepth" [unit]="d.unit ?? 'piece'"
                          (changed)="changed()" (timesChange)="setTimes($event)" (unitChange)="setUnit($event)" (addChild)="addChild()">
              <lt-compat-picker [(targets)]="d.targets" (targetsChange)="changed()" />
            </lt-node-form>
          </div>
          <div class="panel-foot">
            <button class="lt-btn danger" (click)="remove()"><lt-icon name="delete" />{{ 'common.delete' | t }}</button>
            <span class="grow"></span>
            @if (dirty()) {
              <button class="lt-btn" (click)="cancel()">{{ 'common.cancel' | t }}</button>
            }
            @if (hasChildren()) {
              <button class="lt-btn" [disabled]="trail().length >= maxDepth" (click)="addChild()"><lt-icon name="add" />{{ 'node.addPart' | t }}</button>
            } @else if (d.times.length) {
              <button class="lt-btn" (click)="setTimes(addTime(d.times))"><lt-icon name="add" />{{ 'node.addTimeBtn' | t }}</button>
            }
            <button class="lt-btn primary" [disabled]="busy() || !dirty()" (click)="save()"><lt-icon name="save" />{{ 'common.save' | t }}</button>
          </div>
        } @else {
          <div class="panel-body pad muted">{{ 'parts.pick' | t }}</div>
        }
      </section>
    </div>
  `,
  styles: `
    .parts { grid-template-columns: minmax(260px, 360px) 1fr; }
    .panel-head h2 { margin: 0; }
    .col { display: flex; flex-direction: column; }
    .col lt-drill-list { flex: 1; }
    .pad { padding: 1rem; }
    @media (max-width: 760px) { .parts { grid-template-columns: 1fr; } }
  `,
  host: { style: 'display: block; height: 100%' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartsPage {
  protected readonly data = inject(DataService);
  protected readonly state = inject(ViewState);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);
  private readonly prefs = inject(PrefsService);
  protected readonly maxDepth = MAX_DEPTH;

  protected readonly draft = signal<PartDraft | null>(null);
  private original = '';
  /** Parte scelta nel livello aperto. */
  protected readonly selId = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** Contatore per aggiornare la vista dopo modifiche in place del draft. */
  private readonly rev = signal(0);

  constructor() {
    // all'apertura riprende l'ultima categoria aperta; chiude l'elemento se sparisce (es. dati di prova)
    effect(() => {
      this.data.accessories();
      this.data.partCategories();
      untracked(() => {
        const d = this.draft();
        if (d && !d.isNew && !this.exists(d.id)) this.load(null);
        if (!this.draft()) {
          const open = last(this.state.partsPath());
          if (open && this.findCategory(open)) this.load(open);
        }
      });
    });
  }

  protected readonly dirty = computed(() => {
    this.rev();
    const d = this.draft();
    return !!d && (!!d.isNew || JSON.stringify(d) !== this.original);
  });

  protected readonly addTime = addTime;

  protected changed() {
    this.rev.update((n) => n + 1);
  }

  async canLeave(): Promise<boolean> {
    return !this.dirty() || this.confirm.ask(this.i18n.t('common.unsaved'), 'common.discard');
  }

  private exists(id: string) {
    return this.data.partById().has(id) || !!this.findCategory(id);
  }

  private findCategory(id: string, list = this.data.partCategories()): PartCategory | undefined {
    for (const c of list) {
      if (c.id === id) return c;
      const found = this.findCategory(id, c.children ?? []);
      if (found) return found;
    }
    return undefined;
  }

  /** Gerarchia mostrata: i dati salvati, con l'elemento in modifica preso dal draft. */
  protected readonly nodes = computed<DrillNode[]>(() => {
    this.rev();
    const d = this.draft();
    const parts = this.data.accessories();
    const lab = (id?: string) => this.data.labName(id);
    const known = new Set<string>();
    const collect = (list: PartCategory[]) => list.forEach((c) => (known.add(c.id), collect(c.children ?? [])));
    collect(this.data.partCategories());
    const incomplete = this.i18n.t('products.incomplete');

    const render = (x: { id: string; name: string; description?: string; times?: LabTime[]; unit?: PartUnit }, children: DrillNode[] = []): DrillNode => {
      const base = { id: x.id, name: x.name || '…' };
      if (x.times?.length) {
        const hint = [x.description, x.times.length > 1 ? timesHint(x.times, lab, this.prefs.showSeconds(), this.prefs.minutesOnly()) : ''].filter(Boolean).join(' · ');
        return { ...base, icon: 'extension', time: timesRange(x.times), per: unitSuffix(x.unit), hint };
      }
      if (children.length) return { ...base, folder: true, hint: x.description, badge: String(countParts(children)), children };
      return { ...base, folder: true, muted: true, icon: 'pending', hint: x.description || incomplete, children: [] };
    };
    const level = (cats: PartCategory[], parentId?: string): DrillNode[] => [
      ...cats.map((c) => render(c.id === d?.id ? d : c, level(c.children ?? [], c.id))),
      ...parts
        .filter((a) => (parentId ? a.categoryId === parentId : !a.categoryId || !known.has(a.categoryId)))
        .map((a) => render(a.id === d?.id ? d : a)),
      ...(d?.isNew && (d.parentId ?? undefined) === parentId ? [render(d)] : []),
    ];
    return level(this.data.partCategories());
  });

  /** Categorie aperte (percorso valido), come nodi della gerarchia. */
  protected readonly trail = computed(() => {
    const out: DrillNode[] = [];
    let list = this.nodes();
    for (const id of this.state.partsPath()) {
      const n = list.find((x) => x.id === id && x.folder);
      if (!n) break;
      out.push(n);
      list = n.children ?? [];
    }
    return out;
  });

  protected readonly hasChildren = computed(() => {
    this.rev();
    const d = this.draft();
    return !!d && !d.times.length && this.childCount(d.id) > 0;
  });

  protected readonly counts = computed(() => {
    const d = this.draft();
    const c = d ? this.findCategory(d.id) : undefined;
    return { parts: d ? this.data.accessories().filter((a) => a.categoryId === d.id).length : 0, cats: c?.children?.length ?? 0 };
  });

  private childCount(id: string) {
    return (this.findCategory(id)?.children?.length ?? 0) + this.data.accessories().filter((a) => a.categoryId === id).length;
  }

  /** Apre nel modulo l'elemento indicato (o niente). */
  private load(id: string | null) {
    let d: PartDraft | null = null;
    const part = id ? this.data.partById().get(id) : undefined;
    const cat = id && !part ? this.findCategory(id) : undefined;
    if (part) d = this.fromPart(part);
    else if (cat) d = this.fromCategory(cat);
    this.draft.set(d ? structuredClone(d) : null);
    this.original = d ? JSON.stringify(d) : '';
    this.changed();
  }

  private fromPart(a: Accessory): PartDraft {
    const parentId = categoryPath(this.data.partCategories(), a.categoryId).length ? a.categoryId : undefined;
    return { id: a.id, name: a.name, description: a.description, parentId, times: a.times, unit: partUnit(a), targets: a.targets };
  }

  private fromCategory(c: PartCategory): PartDraft {
    const path = categoryPath(this.data.partCategories(), c.id);
    return { id: c.id, name: c.name, description: c.description, parentId: last(path, 2)?.id, times: [], targets: [] };
  }

  protected async onPath(path: string[]) {
    const next = last(path) ?? null;
    if (next !== (this.draft()?.id ?? null) || this.selId()) {
      if (!(await this.canLeave())) {
        this.state.partsPath.set([...this.state.partsPath()]);
        return;
      }
      this.load(next);
    }
    this.state.partsPath.set(path);
    this.selId.set(null);
  }

  protected async pick(id: string) {
    if (id === this.draft()?.id) return;
    if (!(await this.canLeave())) return;
    this.load(id);
    this.selId.set(id);
  }

  /** Aggiunge un elemento vuoto dentro la categoria aperta (salvandola prima, se serve) e lo apre. */
  protected async addChild() {
    const trail = this.trail().map((n) => n.id);
    const parentId = last(trail);
    const d = this.draft();
    if (d && d.id === parentId && this.dirty()) {
      if (!(await this.save())) return;
    } else if (!(await this.canLeave())) return;
    const node: PartDraft = { id: newId(), name: '', times: [], targets: [], parentId, isNew: true };
    this.draft.set(node);
    this.original = '';
    this.selId.set(null);
    this.state.partsPath.set([...trail, node.id]);
    this.changed();
    focusName();
  }

  /** Tempi cambiati: l'elemento passa da vuoto a parte (si sceglie dal livello sopra) o viceversa (si apre). */
  protected setTimes(times: LabTime[]) {
    const d = this.draft();
    if (!d) return;
    const wasLeaf = d.times.length > 0;
    d.times = times;
    const path = this.state.partsPath();
    if (!wasLeaf && times.length) {
      if (last(path) === d.id) this.state.partsPath.set(path.slice(0, -1));
      this.selId.set(d.id);
    } else if (wasLeaf && !times.length) {
      this.state.partsPath.set([...path, d.id]);
      this.selId.set(null);
    }
    this.changed();
  }

  protected setUnit(unit: PartUnit) {
    const d = this.draft();
    if (!d) return;
    d.unit = unit;
    this.changed();
  }

  protected cancel() {
    const d = this.draft();
    if (!d) return;
    if (d.isNew) {
      this.discardNew(d);
      return;
    }
    this.load(d.id);
    const isPart = this.data.partById().has(d.id);
    const path = this.state.partsPath();
    if (isPart && last(path) === d.id) {
      this.state.partsPath.set(path.slice(0, -1));
      this.selId.set(d.id);
    } else if (!isPart && this.selId() === d.id) {
      this.state.partsPath.set([...path, d.id]);
      this.selId.set(null);
    }
  }

  private discardNew(d: PartDraft) {
    const path = this.state.partsPath().filter((id) => id !== d.id);
    this.state.partsPath.set(path);
    this.selId.set(null);
    this.load(last(path) ?? null);
  }

  protected async save(): Promise<boolean> {
    const d = this.draft();
    if (!d) return false;
    this.busy.set(true);
    const ok = await this.data.savePartNode(d);
    this.busy.set(false);
    if (ok) this.load(d.id);
    return ok;
  }

  protected async remove() {
    const d = this.draft();
    if (!d) return;
    if (d.isNew) {
      this.discardNew(d);
      return;
    }
    const part = this.data.partById().get(d.id);
    const text = part ? this.i18n.t('common.confirmDelete', d.name) : this.i18n.t('parts.confirmDeleteCat', d.name);
    if (!(await this.confirm.ask(text))) return;
    const ok = part
      ? await this.data.deleteAccessory(part)
      : await this.data.saveCategories(withoutCategory(this.data.partCategories(), d.id));
    if (!ok) return;
    const path = this.state.partsPath().filter((id) => id !== d.id);
    this.state.partsPath.set(path);
    this.selId.set(null);
    this.load(last(path) ?? null);
  }
}

function withoutCategory(tree: PartCategory[], id: string): PartCategory[] {
  return tree.filter((c) => c.id !== id).map((c) => (c.children ? { ...c, children: withoutCategory(c.children, id) } : c));
}

function countParts(nodes: DrillNode[]): number {
  return nodes.reduce((n, c) => n + (c.folder ? countParts(c.children ?? []) : 1), 0);
}

function last<T>(list: T[], n = 1): T | undefined {
  return list[list.length - n];
}
