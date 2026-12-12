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
import { firstValueFrom, Observable } from 'rxjs';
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

/** Risposta del server alle modifiche: catalogo senza foto e nuova revisione. */
interface Result<T = unknown> {
  rev: number;
  catalog: Catalog;
  saved?: T;
}

/**
 * Catalogo sul server (apps/api, versione web): stesse operazioni della libreria condivisa,
 * applicate dal server. Le foto dei prodotti assemblati arrivano solo col primo caricamento
 * e con il salvataggio del prodotto: qui si tengono a parte e si riattaccano al catalogo.
 */
@Injectable()
export class ApiCatalogStore extends CatalogStore {
  private readonly http = inject(HttpClient);
  private catalog: Catalog = emptyCatalog();
  private rev = 0;
  private images = new Map<string, string>();
  private queue: Promise<unknown> = Promise.resolve();

  async load(): Promise<Catalog> {
    const res = await this.call(this.http.get<Result & { fresh: boolean }>(`${API_BASE}/catalog`));
    this.fresh = res.fresh;
    this.images = new Map(res.catalog.finished.filter((f) => f.image).map((f) => [f.id, f.image as string]));
    return this.accept(res);
  }

  save<C extends Collection>(collection: C, item: ItemOf<C>) {
    return this.enqueue(async () => {
      const res = await this.call(this.http.post<Result<ItemOf<C>>>(`${API_BASE}/catalog/${collection}`, item));
      const saved = res.saved as ItemOf<C>;
      if (collection === 'finished') {
        const image = (saved as FinishedProduct).image;
        if (image) this.images.set(saved.id, image);
        else this.images.delete(saved.id);
      }
      return { catalog: this.accept(res), saved };
    });
  }

  remove(collection: Collection, id: string) {
    return this.enqueue(async () => this.accept(await this.call(this.http.delete<Result>(`${API_BASE}/catalog/${collection}/${id}`))));
  }

  /** L'operazione si calcola qui e si salva tutto il catalogo; se nel frattempo è cambiato sul server, si ricarica e si riprova. */
  update(op: (catalog: Catalog) => Catalog) {
    return this.enqueue(async () => {
      for (let attempt = 0; ; attempt++) {
        const next = op(this.catalog);
        const body = { rev: this.rev, catalog: { ...next, finished: next.finished.map(withoutImage) } };
        try {
          return this.accept(await this.call(this.http.put<Result>(`${API_BASE}/catalog`, body)));
        } catch (err) {
          if (!(err instanceof ConflictError) || attempt >= 2) throw err;
          await this.load();
        }
      }
    });
  }

  /** Tiene la revisione e riattacca le foto (quelle dei prodotti eliminati si dimenticano). */
  private accept(res: Result): Catalog {
    this.rev = res.rev;
    const ids = new Set(res.catalog.finished.map((f) => f.id));
    for (const id of [...this.images.keys()]) if (!ids.has(id)) this.images.delete(id);
    const finished = res.catalog.finished.map((f) => {
      const image = this.images.get(f.id);
      return image ? { ...f, image } : f;
    });
    this.catalog = { ...res.catalog, finished };
    return this.catalog;
  }

  /** Le modifiche una dopo l'altra, come nel file locale. */
  private enqueue<R>(op: () => Promise<R>): Promise<R> {
    const done = this.queue.then(op);
    this.queue = done.catch(() => undefined);
    return done;
  }

  private async call<T>(req: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(req);
    } catch (err) {
      throw this.error(err);
    }
  }

  private error(err: unknown): Error {
    if (!(err instanceof HttpErrorResponse)) return err as Error;
    const body = err.error as { message?: string; items?: string[]; errors?: string[] } | undefined;
    if (body?.message === 'validation') return new CatalogError('validation', body.errors ?? []);
    if (body?.message === 'in-use') return new CatalogError('in-use', body.items ?? []);
    if (body?.message === 'conflict') return new ConflictError('conflict');
    if (err.status === 404) return new CatalogError('not-found');
    return new StorageError(err.status === 0 ? 'network' : err.message);
  }
}

function withoutImage(f: FinishedProduct): FinishedProduct {
  const copy = { ...f };
  delete copy.image;
  return copy;
}

/** Il catalogo sul server è cambiato dopo l'ultimo caricamento (altra scheda o altro dispositivo). */
class ConflictError extends StorageError {}
