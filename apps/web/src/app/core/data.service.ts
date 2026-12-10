import { computed, inject, Injectable, signal } from '@angular/core';
import {
  Accessory,
  bagsCatalog,
  BaseProduct,
  Catalog,
  CatalogError,
  categoryPath,
  computeTimes,
  demoCatalog,
  FinishedProduct,
  Lab,
  PartCategory,
  saveLabs,
  savePartCategories,
  savePartNode,
  PartNodeInput,
  searchFinished,
  SeasonFilter,
  seasonsOf,
  TimeBreakdown,
} from '@linetime/shared';
import { CatalogStore } from './catalog.store';
import { I18n } from './i18n';
import { PrefsService } from './prefs.service';
import { PRODUCT_ICONS } from '../ui/product-icons.data';

/** Tipo di messaggio della snackbar: decide il colore. */
export type MessageKind = 'info' | 'success' | 'warning' | 'error';

/** Set di dati di prova: zaini/borse/trolley/cinture o basi di borsa del promemoria tempi. */
export type DemoSet = 'base' | 'bags';

/** Stato condiviso (dati piccoli: si carica tutto e si tiene in memoria). */
@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly store = inject(CatalogStore);
  private readonly i18n = inject(I18n);
  private readonly prefs = inject(PrefsService);

  readonly products = signal<BaseProduct[]>([]);
  /** Le parti (nel modello "accessori"). */
  readonly accessories = signal<Accessory[]>([]);
  readonly partCategories = signal<PartCategory[]>([]);
  readonly labs = signal<Lab[]>([]);
  readonly labById = computed(() => new Map(this.labs().map((l) => [l.id, l])));
  readonly finished = signal<FinishedProduct[]>([]);
  readonly loaded = signal(false);
  readonly message = signal<{ text: string; kind: MessageKind } | null>(null);

  readonly productById = computed(() => new Map(this.products().map((p) => [p.id, p])));
  readonly partById = computed(() => new Map(this.accessories().map((a) => [a.id, a])));
  private readonly catalog = computed<Catalog>(() => ({
    products: this.products(),
    accessories: this.accessories(),
    partCategories: this.partCategories(),
    labs: this.labs(),
    finished: this.finished(),
  }));

  async load() {
    this.apply(await this.store.load());
    // al primo avvio i prodotti base partono dall'elenco delle categorie note (poi modificabile)
    if (this.store.fresh) await this.update((c) => ({ ...c, products: this.baseTypes() }));
    this.loaded.set(true);
  }

  private baseTypes(): BaseProduct[] {
    return PRODUCT_ICONS.filter((ic) => ic.id !== 'other' && ic.id !== 'none').map((ic) => ({
      id: crypto.randomUUID(),
      name: ic.label[this.prefs.lang()],
      icon: ic.id,
      levels: [],
      children: [],
    }));
  }

  /** Tempi di un PF, o null se i dati collegati non sono coerenti. */
  times(fp: FinishedProduct): TimeBreakdown | null {
    const product = this.productById().get(fp.productId);
    if (!product) return null;
    try {
      return computeTimes(fp, product, this.accessories());
    } catch {
      return null;
    }
  }

  /** Prodotti finiti che soddisfano la ricerca a parole. */
  search(query: string, season?: SeasonFilter): FinishedProduct[] {
    return searchFinished(this.catalog(), query, season);
  }

  /** Stagioni usate nei prodotti assemblati. */
  readonly seasons = computed(() => seasonsOf(this.finished()));

  /** Categorie (dalla radice) della parte. */
  partPath(part: Accessory | undefined): PartCategory[] {
    return categoryPath(this.partCategories(), part?.categoryId);
  }

  /** Nome della parte preceduto dalla sua categoria più vicina: "Spallacci › B Imbottiti bordati". */
  partLabel(id: string): string {
    const part = this.partById().get(id);
    if (!part) return '?';
    const path = this.partPath(part);
    const cat = path[path.length - 1];
    return cat ? `${cat.name} › ${part.name}` : part.name;
  }

  saveProduct = (p: BaseProduct) => this.save('products', p);
  deleteProduct = (p: BaseProduct) => this.remove('products', p);
  saveAccessory = (a: Accessory) => this.save('accessories', a);
  deleteAccessory = (a: Accessory) => this.remove('accessories', a);
  saveFinished = (f: FinishedProduct) => this.save('finished', f);
  deleteFinished = (f: FinishedProduct) => this.remove('finished', f);

  /** Salva l'albero delle categorie delle parti. */
  async saveCategories(categories: PartCategory[]): Promise<boolean> {
    return this.update((c) => savePartCategories(c, categories));
  }

  /** Salva un elemento dell'albero delle parti (categoria o parte, secondo i tempi). */
  async savePartNode(node: PartNodeInput): Promise<boolean> {
    const ok = await this.update((c) => savePartNode(c, node));
    if (ok) this.notify(this.i18n.t('common.saved'), 'success');
    return ok;
  }

  /** Salva l'elenco dei laboratori. */
  async saveLabs(labs: Lab[]): Promise<boolean> {
    return this.update((c) => saveLabs(c, labs));
  }

  /** Nome del laboratorio (vuoto se non indicato o sconosciuto). */
  labName(id: string | undefined): string {
    return (id && this.labById().get(id)?.name) || '';
  }

  /** Sostituisce tutti i dati con il catalogo di prova scelto. */
  async loadDemo(set: DemoSet) {
    const make = set === 'bags' ? bagsCatalog : demoCatalog;
    if (await this.update(() => make())) this.notify(this.i18n.t('common.saved'), 'success');
  }

  notify(text: string, kind: MessageKind = 'info') {
    this.message.set({ text, kind });
    setTimeout(
      () => {
        if (this.message()?.text === text) this.message.set(null);
      },
      kind === 'error' || kind === 'warning' ? 6000 : 2500,
    );
  }

  private apply(c: Catalog) {
    this.products.set(c.products);
    this.accessories.set(c.accessories);
    this.partCategories.set(c.partCategories ?? []);
    this.labs.set(c.labs ?? []);
    this.finished.set(c.finished);
  }

  private async update(op: (c: Catalog) => Catalog): Promise<boolean> {
    try {
      this.apply(await this.store.update(op));
      return true;
    } catch (err) {
      this.notifyError(err);
      return false;
    }
  }

  private async save<T extends BaseProduct | Accessory | FinishedProduct>(
    collection: 'products' | 'accessories' | 'finished',
    item: T,
  ): Promise<T | null> {
    try {
      const { catalog, saved } = await this.store.save(collection, item as never);
      this.apply(catalog);
      this.notify(this.i18n.t('common.saved'), 'success');
      return saved as T;
    } catch (err) {
      this.notifyError(err);
      return null;
    }
  }

  private async remove(collection: 'products' | 'accessories' | 'finished', item: { id: string }): Promise<boolean> {
    try {
      this.apply(await this.store.remove(collection, item.id));
      return true;
    } catch (err) {
      this.notifyError(err);
      return false;
    }
  }

  notifyError(err: unknown) {
    let text = this.i18n.t('err.generic');
    let kind: MessageKind = 'error';
    if (err instanceof CatalogError) {
      if (err.code === 'validation') text = this.i18n.t('err.validation');
      else if (err.code === 'in-use') text = this.i18n.t('err.inUse', err.items.join(', '));
      if (err.code !== 'not-found') kind = 'warning';
    } else if ((err as Error)?.message === 'network') text = this.i18n.t('err.network');
    else {
      console.error(err);
      if ((err as Error)?.message) text = this.i18n.t('err.detail', (err as Error).message);
    }
    this.notify(text, kind);
  }
}
