import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Accessory, categoryPath, formatDuration, MAX_DEPTH, PartCategory } from '@linetime/shared';
import { DataService } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n';
import { ViewState } from '../core/view-state';
import { DrillList, DrillNode } from '../ui/drill-list';
import { TargetPicker } from '../ui/target-picker';
import { ConfirmService, DurationInput, Icon } from '../ui/ui';
import { newId } from './node-editor';

/** Applica `fn` alla lista che contiene i figli della categoria `parentId` (radice se assente). */
function editChildren(tree: PartCategory[], parentId: string | undefined, fn: (list: PartCategory[]) => PartCategory[]): PartCategory[] {
  if (!parentId) return fn(tree);
  return tree.map((c) =>
    c.id === parentId
      ? { ...c, children: fn(c.children ?? []) }
      : c.children
        ? { ...c, children: editChildren(c.children, parentId, fn) }
        : c,
  );
}

/** Anagrafica delle parti: categorie in gerarchia espandibile, editor della parte o della categoria. */
@Component({
  selector: 'lt-parts',
  imports: [FormsModule, TPipe, Icon, DurationInput, DrillList, TargetPicker],
  template: `
    <div class="cols parts">
      <section class="panel">
        <div class="panel-head">
          <h2 class="grow">{{ 'reg.parts' | t }}</h2>
          <button class="lt-btn icon" (click)="newCategory()" [disabled]="trail().length >= maxDepth" [title]="'parts.newCategory' | t">
            <lt-icon name="create_new_folder" />
          </button>
          <button class="lt-btn primary" (click)="newPart()"><lt-icon name="add" />{{ 'parts.newPart' | t }}</button>
        </div>
        <div class="panel-body col">
          <lt-drill-list [nodes]="nodes()" [rootLabel]="'parts.root' | t" [path]="state.partsPath()" (pathChange)="onPath($event)"
                         [selectedId]="draft()?.id ?? null" [emptyText]="'common.none' | t" (pick)="select($event.id)" />
        </div>
      </section>

      <section class="panel">
        @if (draft(); as d) {
          <div class="panel-body stack pad">
            <div class="row gap wrap">
              <div class="lt-field grow" [class.invalid]="touched() && !d.name.trim()">
                <label for="pname">{{ 'common.name' | t }}</label>
                <input id="pname" class="lt-input" [(ngModel)]="d.name" (ngModelChange)="changed()" />
              </div>
              <div class="lt-field">
                <span class="lt-label">{{ 'acc.duration' | t }}</span>
                <lt-duration-input [(value)]="d.duration" (valueChange)="changed()" [label]="'acc.duration' | t" />
              </div>
            </div>
            <div class="lt-field">
              <label for="pcat">{{ 'parts.category' | t }}</label>
              <select id="pcat" class="lt-select" [(ngModel)]="d.categoryId" (ngModelChange)="changed()">
                <option [ngValue]="undefined">{{ 'parts.noCategory' | t }}</option>
                @for (o of categoryOptions(); track o.id) {
                  <option [ngValue]="o.id">{{ o.label }}</option>
                }
              </select>
            </div>
            <div class="lt-field">
              <label for="pdesc">{{ 'common.description' | t }}</label>
              <textarea id="pdesc" class="lt-input" rows="3" [(ngModel)]="d.description" (ngModelChange)="changed()"></textarea>
            </div>
            <div>
              <h3>{{ 'parts.compat' | t }}</h3>
              <p class="muted small">{{ (d.targets.length ? 'parts.compatHint' : 'parts.compatAll') | t }}</p>
              <lt-target-picker [(targets)]="d.targets" (targetsChange)="changed()" />
            </div>
          </div>
          <div class="panel-foot">
            @if (d.id) {
              <button class="lt-btn danger" (click)="removePart(d)"><lt-icon name="delete" />{{ 'common.delete' | t }}</button>
            }
            <span class="grow"></span>
            <button class="lt-btn" (click)="closeDraft()">{{ 'common.cancel' | t }}</button>
            <button class="lt-btn primary" [disabled]="busy()" (click)="savePart()"><lt-icon name="save" />{{ 'common.save' | t }}</button>
          </div>
        } @else if (category(); as c) {
          <div class="panel-body stack pad">
            <div class="lt-field">
              <label for="cname">{{ 'parts.categoryName' | t }}</label>
              <div class="row gap">
                <input #cname id="cname" class="lt-input grow" [value]="c.name" (keydown.enter)="rename(c, cname.value)" />
                <button class="lt-btn" [disabled]="!cname.value.trim() || cname.value.trim() === c.name" (click)="rename(c, cname.value)">
                  <lt-icon name="save" />{{ 'common.save' | t }}
                </button>
              </div>
            </div>
            <p class="muted small">{{ 'parts.categoryInfo' | t: partsIn(c.id) : c.children?.length ?? 0 }}</p>
          </div>
          <div class="panel-foot">
            <button class="lt-btn danger" (click)="removeCategory(c)"><lt-icon name="delete" />{{ 'common.delete' | t }}</button>
            <span class="grow"></span>
            <button class="lt-btn" (click)="newCategory()" [disabled]="trail().length >= maxDepth">
              <lt-icon name="create_new_folder" />{{ 'parts.newSub' | t }}
            </button>
            <button class="lt-btn primary" (click)="newPart()"><lt-icon name="add" />{{ 'parts.newPart' | t }}</button>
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
    h3 { margin-bottom: .25rem; }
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
  protected readonly maxDepth = MAX_DEPTH;

  protected readonly draft = signal<Accessory | null>(null);
  private original = '';
  protected readonly touched = signal(false);
  protected readonly busy = signal(false);
  /** Contatore per aggiornare la vista dopo modifiche in place del draft (ngModel). */
  private readonly rev = signal(0);

  constructor() {
    // la parte aperta sparisce se viene eliminata altrove (es. dati di prova)
    effect(() => {
      const ids = new Set(this.data.accessories().map((a) => a.id));
      untracked(() => {
        const d = this.draft();
        if (d?.id && !ids.has(d.id)) this.draft.set(null);
      });
    });
  }

  /** Categorie aperte (percorso valido). */
  protected readonly trail = computed(() => {
    const out: PartCategory[] = [];
    let list = this.data.partCategories();
    for (const id of this.state.partsPath()) {
      const c = list.find((x) => x.id === id);
      if (!c) break;
      out.push(c);
      list = c.children ?? [];
    }
    return out;
  });

  protected readonly category = computed(() => this.trail()[this.trail().length - 1] ?? null);

  protected readonly nodes = computed<DrillNode[]>(() => {
    const parts = this.data.accessories();
    const known = new Set<string>();
    const collect = (list: PartCategory[]) => list.forEach((c) => (known.add(c.id), collect(c.children ?? [])));
    collect(this.data.partCategories());
    const partNode = (a: Accessory): DrillNode => ({
      id: a.id,
      name: a.name,
      icon: 'extension',
      meta: formatDuration(a.duration, a.duration % 60 !== 0),
      hint: a.description,
    });
    const level = (cats: PartCategory[], parentId?: string): DrillNode[] => [
      ...cats.map((c) => ({
        id: c.id,
        name: c.name,
        folder: true,
        badge: String(this.partsIn(c.id, true)),
        children: level(c.children ?? [], c.id),
      })),
      ...parts.filter((a) => (parentId ? a.categoryId === parentId : !a.categoryId || !known.has(a.categoryId))).map(partNode),
    ];
    return level(this.data.partCategories());
  });

  protected readonly categoryOptions = computed(() => {
    const out: { id: string; label: string }[] = [];
    const visit = (list: PartCategory[], depth: number) =>
      list.forEach((c) => {
        out.push({ id: c.id, label: ' '.repeat(depth) + c.name });
        visit(c.children ?? [], depth + 1);
      });
    visit(this.data.partCategories(), 0);
    return out;
  });

  /** Parti nella categoria (con `deep` anche nelle sottocategorie). */
  protected partsIn(id: string, deep = false): number {
    return this.data.accessories().filter((a) => {
      if (!deep) return a.categoryId === id;
      return categoryPath(this.data.partCategories(), a.categoryId).some((c) => c.id === id);
    }).length;
  }

  private dirty() {
    this.rev();
    const d = this.draft();
    return !!d && JSON.stringify(d) !== this.original;
  }

  protected changed() {
    this.rev.update((n) => n + 1);
  }

  async canLeave(): Promise<boolean> {
    return !this.dirty() || this.confirm.ask(this.i18n.t('common.unsaved'), 'common.discard');
  }

  private async edit(a: Accessory | null) {
    if (!(await this.canLeave())) return;
    this.draft.set(a ? structuredClone(a) : null);
    this.original = a ? JSON.stringify(a) : '';
    this.touched.set(false);
  }

  protected select(id: string) {
    const a = this.data.partById().get(id);
    if (a && a.id !== this.draft()?.id) this.edit(a);
  }

  /** Spostandosi tra le categorie si chiude la parte aperta, se non ha modifiche. */
  protected onPath(path: string[]) {
    this.state.partsPath.set(path);
    if (!this.dirty()) this.draft.set(null);
  }

  protected newPart() {
    this.edit({ id: '', name: '', duration: 0, targets: [], categoryId: this.category()?.id });
  }

  protected closeDraft() {
    this.draft.set(null);
    this.original = '';
  }

  protected async savePart() {
    const d = this.draft();
    if (!d) return;
    this.touched.set(true);
    if (!d.name.trim()) return;
    this.busy.set(true);
    const saved = await this.data.saveAccessory(d);
    this.busy.set(false);
    if (saved) {
      this.draft.set(structuredClone(saved));
      this.original = JSON.stringify(saved);
    }
  }

  protected async removePart(d: Accessory) {
    if (!(await this.confirm.ask(this.i18n.t('common.confirmDelete', d.name)))) return;
    if (await this.data.deleteAccessory(d)) this.closeDraft();
  }

  // --- categorie ---

  protected async newCategory() {
    if (!(await this.canLeave())) return;
    const parent = this.category()?.id;
    const cat: PartCategory = { id: newId(), name: this.i18n.t('parts.newCategory') };
    const ok = await this.data.saveCategories(editChildren(this.data.partCategories(), parent, (list) => [...list, cat]));
    if (!ok) return;
    this.closeDraft();
    this.state.partsPath.set([...this.trail().map((c) => c.id), cat.id]);
    setTimeout(() => (document.getElementById('cname') as HTMLInputElement | null)?.select());
  }

  protected async rename(c: PartCategory, name: string) {
    if (!name.trim() || name.trim() === c.name) return;
    const parent = this.trail()[this.trail().length - 2]?.id;
    if (await this.data.saveCategories(editChildren(this.data.partCategories(), parent, (list) => list.map((x) => (x.id === c.id ? { ...x, name: name.trim() } : x))))) {
      this.data.notify(this.i18n.t('common.saved'));
    }
  }

  protected async removeCategory(c: PartCategory) {
    if (!(await this.confirm.ask(this.i18n.t('parts.confirmDeleteCat', c.name)))) return;
    const up = this.trail().slice(0, -1).map((x) => x.id);
    if (await this.data.saveCategories(editChildren(this.data.partCategories(), up[up.length - 1], (list) => list.filter((x) => x.id !== c.id)))) {
      this.state.partsPath.set(up);
    }
  }
}
