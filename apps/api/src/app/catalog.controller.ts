import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import {
  Catalog,
  CatalogError,
  checkCatalog,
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
import { CatalogDoc, DbService } from './db.service';

type CollectionName = 'products' | 'accessories' | 'finished';
const saves = { products: saveProduct, accessories: saveAccessory, finished: saveFinished } as const;
const removes = { products: deleteProduct, accessories: deleteAccessory, finished: deleteFinished } as const;

const collectionOf = (name: string): CollectionName => {
  if (name !== 'products' && name !== 'accessories' && name !== 'finished') throw new NotFoundException();
  return name;
};

/** Errore del catalogo → risposta HTTP con lo stesso formato atteso dalla web app. */
function httpError(err: unknown): unknown {
  if (!(err instanceof CatalogError)) return err;
  if (err.code === 'validation') return new BadRequestException({ message: 'validation', errors: err.items });
  if (err.code === 'in-use') return new ConflictException({ message: 'in-use', items: err.items });
  return new NotFoundException();
}

const withoutImages = (c: Catalog): Catalog => ({ ...c, finished: c.finished.map(withoutImage) });

function withoutImage(f: FinishedProduct): FinishedProduct {
  const copy = { ...f };
  delete copy.image;
  return copy;
}

/** parseCatalog tiene solo le liste note (non _id e rev). */
const fromDoc = (doc: CatalogDoc | null): Catalog => (doc ? parseCatalog(JSON.stringify(doc)) : emptyCatalog());

class Conflict extends Error {}

interface Result {
  rev: number;
  catalog: Catalog;
  saved?: unknown;
}

/**
 * Catalogo dell'utente collegato: un documento per utente con un numero di revisione;
 * le operazioni sono quelle della libreria condivisa, come nell'app desktop.
 * Le foto dei prodotti assemblati stanno a parte e non viaggiano nelle risposte delle modifiche.
 */
@Controller('catalog')
export class CatalogController {
  constructor(private readonly db: DbService) {}

  @Get()
  async load(@Req() req: { user: string }) {
    const doc = await this.db.catalogs.findOne({ _id: req.user });
    const catalog = fromDoc(doc);
    const images = await this.db.images.find({ userId: req.user }).toArray();
    const byFp = new Map(images.map((i) => [i._id.slice(req.user.length + 1), i.data]));
    return {
      rev: doc?.rev ?? 0,
      fresh: !doc,
      catalog: { ...catalog, finished: catalog.finished.map((f) => (byFp.has(f.id) ? { ...f, image: byFp.get(f.id) } : f)) },
    };
  }

  /** Sostituisce tutto il catalogo (senza foto), se nessuno l'ha cambiato dalla revisione `rev`. */
  @Put()
  replace(@Req() req: { user: string }, @Body() body: { rev?: number; catalog?: Partial<Catalog> }) {
    const catalog = checkCatalogOr400(body?.catalog);
    return this.mutate(req.user, () => ({ catalog }), Number(body?.rev ?? -1));
  }

  @Post(':collection')
  async save(@Req() req: { user: string }, @Param('collection') name: string, @Body() item: { id?: string }) {
    const collection = collectionOf(name);
    const save = saves[collection] as unknown as (c: Catalog, i: unknown) => { catalog: Catalog; saved: { id: string } };
    const result = await this.mutate(req.user, (c) => save(c, item));
    if (collection === 'finished') {
      const fp = result.saved as FinishedProduct;
      const _id = `${req.user}:${fp.id}`;
      if (fp.image) await this.db.images.replaceOne({ _id }, { userId: req.user, data: fp.image }, { upsert: true });
      else await this.db.images.deleteOne({ _id });
    }
    return result;
  }

  @Delete(':collection/:id')
  remove(@Req() req: { user: string }, @Param('collection') name: string, @Param('id') id: string) {
    const collection = collectionOf(name);
    return this.mutate(req.user, (c) => ({ catalog: removes[collection](c, id) }));
  }

  /** Applica l'operazione all'ultima revisione salvata; se un'altra modifica arriva nel frattempo, riprova. */
  private async mutate(userId: string, op: (c: Catalog) => { catalog: Catalog; saved?: unknown }, expectedRev?: number): Promise<Result> {
    for (let attempt = 0; attempt < 20; attempt++) {
      const doc = await this.db.catalogs.findOne({ _id: userId });
      const rev = doc?.rev ?? 0;
      if (expectedRev !== undefined && expectedRev !== rev) throw new ConflictException({ message: 'conflict', rev });
      let result: { catalog: Catalog; saved?: unknown };
      try {
        result = op(fromDoc(doc));
      } catch (err) {
        throw httpError(err);
      }
      const catalog = withoutImages(result.catalog);
      const data = { ...catalog, rev: rev + 1 };
      try {
        if (doc) {
          const res = await this.db.catalogs.replaceOne({ _id: userId, rev }, data);
          if (!res.matchedCount) throw new Conflict();
        } else {
          await this.db.catalogs.insertOne({ _id: userId, ...data });
        }
      } catch (err) {
        if (err instanceof Conflict || (err as { code?: number })?.code === 11000) {
          if (expectedRev !== undefined) throw new ConflictException({ message: 'conflict' });
          // un'altra modifica è arrivata prima: breve attesa casuale e si riprova
          await new Promise((r) => setTimeout(r, Math.random() * 20 * (attempt + 1)));
          continue;
        }
        throw err;
      }
      // foto dei prodotti assemblati che non esistono più
      const ids = catalog.finished.map((f) => `${userId}:${f.id}`);
      await this.db.images.deleteMany({ userId, _id: { $nin: ids } });
      return { rev: rev + 1, catalog, ...(result.saved !== undefined ? { saved: result.saved } : {}) };
    }
    throw new ConflictException({ message: 'conflict' });
  }
}

function checkCatalogOr400(input: Partial<Catalog> | undefined): Catalog {
  try {
    return withoutImages(checkCatalog(input));
  } catch (err) {
    throw httpError(err);
  }
}
