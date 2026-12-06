import { Accessory, BaseProduct, CategoryNode, FinishedProduct, PartCategory } from './model';
import { isLeaf } from './times';
import { allNodes, MAX_DEPTH, validateAccessory, validateFinishedProduct, validateProduct } from './validation';

/** Tutti i dati dell'utente: è il contenuto del file locale. */
export interface Catalog {
  products: BaseProduct[];
  accessories: Accessory[];
  /** Albero delle categorie delle parti. */
  partCategories: PartCategory[];
  finished: FinishedProduct[];
}

export type CatalogErrorCode = 'validation' | 'in-use' | 'not-found';

/** Operazione rifiutata; `items`: campi non validi o nomi dei PF che bloccano. */
export class CatalogError extends Error {
  constructor(
    readonly code: CatalogErrorCode,
    readonly items: string[] = [],
  ) {
    super(code);
  }
}

export const emptyCatalog = (): Catalog => ({ products: [], accessories: [], partCategories: [], finished: [] });

const newId = () => globalThis.crypto.randomUUID();
const byName = <T extends { name: string }>(list: T[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

function check(errors: string[]) {
  if (errors.length) throw new CatalogError('validation', errors);
}

/** Tiene solo i campi noti di un nodo, ricorsivamente. */
function cleanNodes(nodes: unknown): CategoryNode[] {
  if (!Array.isArray(nodes)) return [];
  return nodes.map((n) => {
    const children = cleanNodes(n?.children);
    return {
      id: n?.id,
      name: typeof n?.name === 'string' ? n.name.trim() : n?.name,
      ...(n?.description ? { description: String(n.description) } : {}),
      ...(children.length ? { children } : { baseTime: n?.baseTime }),
    };
  });
}

export function cleanProduct(body: Partial<BaseProduct>, id: string): BaseProduct {
  return {
    id,
    name: text(body?.name),
    ...(body?.description ? { description: String(body.description) } : {}),
    levels: Array.isArray(body?.levels) ? body.levels.map(String) : [],
    ...(typeof body?.icon === 'string' && /^[a-z-]{1,30}$/.test(body.icon) ? { icon: body.icon } : {}),
    children: cleanNodes(body?.children),
  };
}

export function cleanAccessory(body: Partial<Accessory>, id: string): Accessory {
  return {
    id,
    name: text(body?.name),
    ...(body?.description ? { description: String(body.description) } : {}),
    ...(typeof body?.categoryId === 'string' && body.categoryId ? { categoryId: body.categoryId } : {}),
    duration: Number(body?.duration),
    targets: Array.isArray(body?.targets) ? [...new Set(body.targets)] : [],
  };
}

export function cleanFinished(body: Partial<FinishedProduct>, id: string): FinishedProduct {
  return {
    id,
    name: text(body?.name),
    ...(body?.code ? { code: String(body.code).trim() } : {}),
    ...(body?.notes ? { notes: String(body.notes) } : {}),
    productId: String(body?.productId ?? ''),
    leafId: String(body?.leafId ?? ''),
    accessories: Array.isArray(body?.accessories)
      ? body.accessories.map((a) => ({ accessoryId: String(a?.accessoryId), quantity: Number(a?.quantity) }))
      : [],
  };
}

function existing<T extends { id: string }>(list: T[], id: string): T {
  const item = list.find((x) => x.id === id);
  if (!item) throw new CatalogError('not-found');
  return item;
}

const upsert = <T extends { id: string; name: string }>(list: T[], item: T) =>
  byName(list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]);

/** Toglie dai target degli accessori gli id che non esistono più. */
const pullTargets = (accessories: Accessory[], removed: Set<string>) =>
  removed.size
    ? accessories.map((a) => (a.targets.some((t) => removed.has(t)) ? { ...a, targets: a.targets.filter((t) => !removed.has(t)) } : a))
    : accessories;

const inUse = (items: FinishedProduct[]) => {
  if (items.length) throw new CatalogError('in-use', items.map((f) => f.name));
};

/** Crea (id vuoto) o aggiorna un prodotto base. Lancia CatalogError. */
export function saveProduct(catalog: Catalog, body: BaseProduct): { catalog: Catalog; saved: BaseProduct } {
  const old = body.id ? existing(catalog.products, body.id) : null;
  const product = cleanProduct(body, old?.id ?? newId());
  check(validateProduct(product));
  // I prodotti finiti devono continuare a puntare a foglie esistenti.
  const leafIds = new Set(allNodes(product).filter(isLeaf).map((n) => n.id));
  inUse(catalog.finished.filter((f) => f.productId === product.id && !leafIds.has(f.leafId)));
  const kept = new Set(allNodes(product).map((n) => n.id));
  const removed = new Set(old ? allNodes(old).map((n) => n.id).filter((id) => !kept.has(id)) : []);
  return {
    catalog: { ...catalog, products: upsert(catalog.products, product), accessories: pullTargets(catalog.accessories, removed) },
    saved: product,
  };
}

export function deleteProduct(catalog: Catalog, id: string): Catalog {
  const old = existing(catalog.products, id);
  inUse(catalog.finished.filter((f) => f.productId === id));
  const removed = new Set([id, ...allNodes(old).map((n) => n.id)]);
  return { ...catalog, products: catalog.products.filter((p) => p.id !== id), accessories: pullTargets(catalog.accessories, removed) };
}

export function saveAccessory(catalog: Catalog, body: Accessory): { catalog: Catalog; saved: Accessory } {
  if (body.id) existing(catalog.accessories, body.id);
  const acc = cleanAccessory(body, body.id || newId());
  check(validateAccessory(acc));
  if (acc.categoryId && !categoryIds(catalog.partCategories).has(acc.categoryId)) check(['categoryId']);
  return { catalog: { ...catalog, accessories: upsert(catalog.accessories, acc) }, saved: acc };
}

export function deleteAccessory(catalog: Catalog, id: string): Catalog {
  existing(catalog.accessories, id);
  inUse(catalog.finished.filter((f) => f.accessories.some((a) => a.accessoryId === id)));
  return { ...catalog, accessories: catalog.accessories.filter((a) => a.id !== id) };
}

/** Id di tutte le categorie delle parti. */
export function categoryIds(categories: PartCategory[]): Set<string> {
  const ids = new Set<string>();
  const visit = (list: PartCategory[]) => list.forEach((c) => (ids.add(c.id), visit(c.children ?? [])));
  visit(categories);
  return ids;
}

function cleanCategories(list: unknown): PartCategory[] {
  if (!Array.isArray(list)) return [];
  return list.map((c) => {
    const children = cleanCategories(c?.children);
    return { id: c?.id, name: typeof c?.name === 'string' ? c.name.trim() : c?.name, ...(children.length ? { children } : {}) };
  });
}

export function validateCategories(categories: PartCategory[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const visit = (list: PartCategory[], depth: number) =>
    list.forEach((c) => {
      if (typeof c.id !== 'string' || !c.id || ids.has(c.id)) errors.push(`category.id:${c.id}`);
      ids.add(c.id);
      if (typeof c.name !== 'string' || !c.name.trim()) errors.push(`category.name:${c.id}`);
      if (depth > MAX_DEPTH) errors.push(`category.depth:${c.id}`);
      visit(c.children ?? [], depth + 1);
    });
  visit(categories, 1);
  return errors;
}

/**
 * Sostituisce l'albero delle categorie delle parti. Le parti di una categoria eliminata
 * passano alla categoria antenata più vicina che resta (o alla radice).
 */
export function savePartCategories(catalog: Catalog, body: PartCategory[]): Catalog {
  const categories = cleanCategories(body);
  check(validateCategories(categories));
  const kept = categoryIds(categories);
  const parent = new Map<string, string | undefined>();
  const visit = (list: PartCategory[], up?: string) => list.forEach((c) => (parent.set(c.id, up), visit(c.children ?? [], c.id)));
  visit(catalog.partCategories);
  const survivor = (id: string | undefined): string | undefined => (!id || kept.has(id) ? id : survivor(parent.get(id)));
  const accessories = catalog.accessories.map((a) => {
    if (!a.categoryId || kept.has(a.categoryId)) return a;
    const { categoryId, ...rest } = a;
    const to = survivor(categoryId);
    return to ? { ...rest, categoryId: to } : rest;
  });
  return { ...catalog, partCategories: categories, accessories };
}

export function saveFinished(catalog: Catalog, body: FinishedProduct): { catalog: Catalog; saved: FinishedProduct } {
  if (body.id) existing(catalog.finished, body.id);
  const fp = cleanFinished(body, body.id || newId());
  const product = catalog.products.find((p) => p.id === fp.productId);
  check(validateFinishedProduct(fp, product, catalog.accessories));
  return { catalog: { ...catalog, finished: upsert(catalog.finished, fp) }, saved: fp };
}

export function deleteFinished(catalog: Catalog, id: string): Catalog {
  existing(catalog.finished, id);
  return { ...catalog, finished: catalog.finished.filter((f) => f.id !== id) };
}

/** Legge il contenuto del file; le liste mancanti diventano vuote. */
export function parseCatalog(json: string): Catalog {
  const data = JSON.parse(json) as Partial<Catalog> | null;
  const list = <T>(v: T[] | undefined) => (Array.isArray(v) ? v : []);
  return {
    products: list(data?.products),
    accessories: list(data?.accessories),
    partCategories: list(data?.partCategories),
    finished: list(data?.finished),
  };
}
