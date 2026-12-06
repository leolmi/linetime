import { computed, inject, Injectable, signal } from '@angular/core';
import { Accessory, BaseProduct, Catalog, CatalogError, computeTimes, FinishedProduct, TimeBreakdown } from '@linetime/shared';
import { CatalogStore, Collection } from './catalog.store';
import { I18n } from './i18n';

/** Stato condiviso (dati piccoli: si carica tutto e si tiene in memoria). */
@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly store = inject(CatalogStore);
  private readonly i18n = inject(I18n);

  readonly products = signal<BaseProduct[]>([]);
  readonly accessories = signal<Accessory[]>([]);
  readonly finished = signal<FinishedProduct[]>([]);
  readonly loaded = signal(false);
  readonly message = signal<{ text: string; error: boolean } | null>(null);

  readonly productById = computed(() => new Map(this.products().map((p) => [p.id, p])));

  async load() {
    this.apply(await this.store.load());
    this.loaded.set(true);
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

  saveProduct = (p: BaseProduct) => this.save('products', p);
  deleteProduct = (p: BaseProduct) => this.remove('products', p);
  saveAccessory = (a: Accessory) => this.save('accessories', a);
  deleteAccessory = (a: Accessory) => this.remove('accessories', a);
  saveFinished = (f: FinishedProduct) => this.save('finished', f);
  deleteFinished = (f: FinishedProduct) => this.remove('finished', f);

  notify(text: string, error = false) {
    this.message.set({ text, error });
    setTimeout(
      () => {
        if (this.message()?.text === text) this.message.set(null);
      },
      error ? 6000 : 2500,
    );
  }

  private apply(c: Catalog) {
    this.products.set(c.products);
    this.accessories.set(c.accessories);
    this.finished.set(c.finished);
  }

  private async save<T extends BaseProduct | Accessory | FinishedProduct>(collection: Collection, item: T): Promise<T | null> {
    try {
      const { catalog, saved } = await this.store.save(collection, item as never);
      this.apply(catalog);
      this.notify(this.i18n.t('common.saved'));
      return saved as T;
    } catch (err) {
      this.notifyError(err);
      return null;
    }
  }

  private async remove(collection: Collection, item: { id: string }): Promise<boolean> {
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
    if (err instanceof CatalogError) {
      if (err.code === 'validation') text = this.i18n.t('err.validation');
      else if (err.code === 'in-use') text = this.i18n.t('err.inUse', err.items.join(', '));
    } else if ((err as Error)?.message === 'network') text = this.i18n.t('err.network');
    else {
      console.error(err);
      if ((err as Error)?.message) text = this.i18n.t('err.detail',(err as Error).message);
    }
    this.notify(text, true);
  }
}
