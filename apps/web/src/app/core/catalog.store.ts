import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  Accessory,
  BaseProduct,
  Catalog,
  CatalogError,
  deleteAccessory,
  deleteFinished,
  deleteProduct,
  emptyCatalog,
  FinishedProduct,
  parseCatalog,
  saveAccessory,
  saveFinished,
  saveProduct,
} from '@linetime/shared';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from './env';
import { readText, writeText } from './platform';

export type Collection = 'products' | 'accessories' | 'finished';
type ItemOf<C extends Collection> = C extends 'products' ? BaseProduct : C extends 'accessories' ? Accessory : FinishedProduct;

/** Errore di rete o del file system, distinto dai rifiuti del catalogo (CatalogError). */
export class StorageError extends Error {}

/** Dove sta il catalogo. Ogni operazione restituisce il catalogo aggiornato. */
export abstract class CatalogStore {
  /** True se l'ultimo load non ha trovato dati salvati (primo avvio). */
  fresh = false;
  abstract load(): Promise<Catalog>;
  abstract save<C extends Collection>(collection: C, item: ItemOf<C>): Promise<{ catalog: Catalog; saved: ItemOf<C> }>;
  abstract remove(collection: Collection, id: string): Promise<Catalog>;
  /** Applica una trasformazione all'intero catalogo (dati di prova, categorie delle parti). */
  abstract update(op: (catalog: Catalog) => Catalog): Promise<Catalog>;
}

const FILE = 'catalog.json';

const saves = { products: saveProduct, accessories: saveAccessory, finished: saveFinished } as const;
const removes = { products: deleteProduct, accessories: deleteAccessory, finished: deleteFinished } as const;

/** Catalogo in un file JSON locale (app desktop) o in localStorage (browser). */
@Injectable()
export class LocalCatalogStore extends CatalogStore {
  private catalog: Catalog = emptyCatalog();
  /** Le scritture una dopo l'altra, nell'ordine delle modifiche. */
  private queue: Promise<unknown> = Promise.resolve();

  async load(): Promise<Catalog> {
    const text = await readText(FILE).catch((err) => {
      throw new StorageError(String(err?.message ?? err));
    });
    this.fresh = !text;
    this.catalog = text ? parseCatalog(text) : emptyCatalog();
    return this.catalog;
  }

  save<C extends Collection>(collection: C, item: ItemOf<C>) {
    const save = saves[collection] as unknown as (c: Catalog, i: ItemOf<C>) => { catalog: Catalog; saved: ItemOf<C> };
    return this.apply((c) => save(c, item));
  }

  async remove(collection: Collection, id: string) {
    return (await this.apply((c) => ({ catalog: removes[collection](c, id) }))).catalog;
  }

  async update(op: (catalog: Catalog) => Catalog) {
    return (await this.apply((c) => ({ catalog: op(c) }))).catalog;
  }

  /** Applica l'operazione all'ultimo catalogo salvato e scrive il file; in coda alle precedenti. */
  private apply<R extends { catalog: Catalog }>(op: (catalog: Catalog) => R): Promise<R> {
    const done = this.queue.then(async () => {
      const result = op(this.catalog);
      try {
        await writeText(FILE, JSON.stringify({ version: 1, ...result.catalog }, null, 2));
      } catch (err) {
        throw new StorageError(String((err as Error)?.message ?? err));
      }
      this.catalog = result.catalog;
      return result;
    });
    this.queue = done.catch(() => undefined);
    return done;
  }
}

const paths: Record<Collection, string> = { products: 'products', accessories: 'accessories', finished: 'finished-products' };

/** Catalogo sul server (apps/api): versione web con login, per ora non usata. */
@Injectable()
export class ApiCatalogStore extends CatalogStore {
  private readonly http = inject(HttpClient);

  async load(): Promise<Catalog> {
    try {
      const [products, accessories, finished] = await Promise.all([
        firstValueFrom(this.http.get<BaseProduct[]>(`${API_BASE}/products`)),
        firstValueFrom(this.http.get<Accessory[]>(`${API_BASE}/accessories`)),
        firstValueFrom(this.http.get<FinishedProduct[]>(`${API_BASE}/finished-products`)),
      ]);
      return { products, accessories, partCategories: [], labs: [], finished };
    } catch (err) {
      throw this.error(err);
    }
  }

  async save<C extends Collection>(collection: C, item: ItemOf<C>) {
    const url = `${API_BASE}/${paths[collection]}`;
    try {
      const saved = await firstValueFrom(
        item.id ? this.http.put<ItemOf<C>>(`${url}/${item.id}`, item) : this.http.post<ItemOf<C>>(url, item),
      );
      // il server può aver ripulito i target degli accessori
      return { catalog: await this.load(), saved };
    } catch (err) {
      throw this.error(err);
    }
  }

  async remove(collection: Collection, id: string) {
    try {
      await firstValueFrom(this.http.delete(`${API_BASE}/${paths[collection]}/${id}`));
      return await this.load();
    } catch (err) {
      throw this.error(err);
    }
  }

  update(): Promise<Catalog> {
    return Promise.reject(new StorageError('not supported'));
  }

  private error(err: unknown): Error {
    if (!(err instanceof HttpErrorResponse)) return err as Error;
    const body = err.error as { message?: string; items?: string[]; errors?: string[] } | undefined;
    if (body?.message === 'validation') return new CatalogError('validation', body.errors ?? []);
    if (body?.message === 'in-use') return new CatalogError('in-use', body.items ?? []);
    if (err.status === 404) return new CatalogError('not-found');
    return new StorageError(err.status === 0 ? 'network' : err.message);
  }
}
