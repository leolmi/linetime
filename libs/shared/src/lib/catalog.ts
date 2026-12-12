import { Accessory, BaseProduct, CategoryNode, FinishedProduct, Lab, LabTime, PartCategory, PartUnit } from './model';
import { leaves, partUnit } from './times';
import { allNodes, MAX_DEPTH, validateAccessory, validateFinishedProduct, validateProduct } from './validation';

/** Tutti i dati dell'utente: è il contenuto del file locale. */
export interface Catalog {
  products: BaseProduct[];
  accessories: Accessory[];
  /** Albero delle categorie delle parti. */
  partCategories: PartCategory[];
  /** Laboratori a cui si riferiscono i tempi. */
  labs: Lab[];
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

export const emptyCatalog = (): Catalog => ({ products: [], accessories: [], partCategories: [], labs: [], finished: [] });

const newId = () => globalThis.crypto.randomUUID();
const byName = <T extends { name: string }>(list: T[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Dimensione massima della foto di un prodotto (data URL, in caratteri). */
export const MAX_IMAGE_CHARS = 1_500_000;

/** Foto valida: data URL di un'immagine JPEG/PNG/WebP non troppo grande. */
export const isImageData = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= MAX_IMAGE_CHARS && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

function check(errors: string[]) {
  if (errors.length) throw new CatalogError('validation', errors);
}

/** Tiene solo i campi noti dei tempi. */
function cleanTimes(times: unknown): LabTime[] {
  if (!Array.isArray(times)) return [];
  return times.map((t) => ({ ...(t?.labId ? { labId: String(t.labId) } : {}), time: Number(t?.time) }));
}

/** Tempi e figli di un elemento: si salvano solo se non vuoti. */
function cleanContent(n: { times?: unknown; children?: unknown } | undefined) {
  const times = cleanTimes(n?.times);
  const children = cleanNodes(n?.children);
  return { ...(times.length ? { times } : {}), ...(children.length ? { children } : {}) };
}

/** Tiene solo i campi noti di un nodo, ricorsivamente. */
function cleanNodes(nodes: unknown): CategoryNode[] {
  if (!Array.isArray(nodes)) return [];
  return nodes.map((n) => ({
    id: n?.id,
    name: typeof n?.name === 'string' ? n.name.trim() : n?.name,
    ...(n?.description ? { description: String(n.description) } : {}),
    ...cleanContent(n),
  }));
}

export function cleanProduct(body: Partial<BaseProduct>, id: string): BaseProduct {
  return {
    id,
    name: text(body?.name),
    ...(body?.description ? { description: String(body.description) } : {}),
    levels: Array.isArray(body?.levels) ? body.levels.map(String) : [],
    ...(typeof body?.icon === 'string' && /^[a-z-]{1,30}$/.test(body.icon) ? { icon: body.icon } : {}),
    ...cleanContent(body),
    children: cleanNodes(body?.children),
  };
}

export function cleanAccessory(body: Partial<Accessory>, id: string): Accessory {
  return {
    id,
    name: text(body?.name),
    ...(body?.description ? { description: String(body.description) } : {}),
    ...(typeof body?.categoryId === 'string' && body.categoryId ? { categoryId: body.categoryId } : {}),
    times: cleanTimes(body?.times),
    // al pezzo è il valore predefinito: si salva solo un'unità diversa
    ...(body?.unit && body.unit !== 'piece' ? { unit: body.unit } : {}),
    targets: Array.isArray(body?.targets) ? [...new Set(body.targets)] : [],
  };
}

export function cleanFinished(body: Partial<FinishedProduct>, id: string): FinishedProduct {
  return {
    id,
    name: text(body?.name),
    ...(body?.code ? { code: String(body.code).trim() } : {}),
    ...(body?.notes ? { notes: String(body.notes) } : {}),
    ...(text(body?.season) ? { season: text(body?.season) } : {}),
    ...(isImageData(body?.image) ? { image: body.image } : {}),
    productId: String(body?.productId ?? ''),
    leafId: String(body?.leafId ?? ''),
    ...(body?.baseLabId ? { baseLabId: String(body.baseLabId) } : {}),
    accessories: Array.isArray(body?.accessories)
      ? body.accessories.map((a) => ({
          accessoryId: String(a?.accessoryId),
          quantity: Number(a?.quantity),
          ...(a?.labId ? { labId: String(a.labId) } : {}),
        }))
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

/**
 * Adegua le quantità dei prodotti finiti all'unità della parte: a corpo → 1,
 * al pezzo → intero (almeno 1); al metro va bene qualsiasi valore positivo.
 */
function fitUses(finished: FinishedProduct[], acc: Accessory): FinishedProduct[] {
  const unit = partUnit(acc);
  const fit = (q: number) => (unit === 'lump' ? 1 : unit === 'piece' ? Math.max(1, Math.round(q)) : q);
  return finished.map((f) =>
    f.accessories.some((u) => u.accessoryId === acc.id && fit(u.quantity) !== u.quantity)
      ? { ...f, accessories: f.accessories.map((u) => (u.accessoryId === acc.id ? { ...u, quantity: fit(u.quantity) } : u)) }
      : f,
  );
}

const inUse = (items: { name: string }[]) => {
  if (items.length) throw new CatalogError('in-use', items.map((f) => f.name));
};

/** I laboratori citati dai tempi devono esistere. */
function checkLabs(catalog: Catalog, times: (LabTime[] | undefined)[]) {
  const known = new Set(catalog.labs.map((l) => l.id));
  if (times.some((list) => list?.some((t) => t.labId && !known.has(t.labId)))) check(['lab']);
}

/** Crea (id vuoto) o aggiorna un prodotto base. Lancia CatalogError. */
export function saveProduct(catalog: Catalog, body: BaseProduct): { catalog: Catalog; saved: BaseProduct } {
  const old = body.id ? existing(catalog.products, body.id) : null;
  const product = cleanProduct(body, old?.id ?? newId());
  check(validateProduct(product));
  checkLabs(catalog, [product.times, ...allNodes(product).map((n) => n.times)]);
  // I prodotti finiti devono continuare a puntare a foglie esistenti.
  const leafIds = new Set(leaves(product).map((n) => n.id));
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
  checkLabs(catalog, [acc.times]);
  if (acc.categoryId && !categoryIds(catalog.partCategories).has(acc.categoryId)) check(['categoryId']);
  return { catalog: { ...catalog, accessories: upsert(catalog.accessories, acc), finished: fitUses(catalog.finished, acc) }, saved: acc };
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
    return {
      id: c?.id,
      name: typeof c?.name === 'string' ? c.name.trim() : c?.name,
      ...(c?.description ? { description: String(c.description) } : {}),
      ...(children.length ? { children } : {}),
    };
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

/** Sostituisce l'elenco dei laboratori; non si può eliminare un laboratorio usato da qualche tempo. */
export function saveLabs(catalog: Catalog, body: Lab[]): Catalog {
  const labs = (Array.isArray(body) ? body : []).map((l) => ({ id: String(l?.id ?? ''), name: text(l?.name) }));
  const errors: string[] = [];
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const l of labs) {
    if (!l.id || ids.has(l.id)) errors.push(`lab.id:${l.id}`);
    if (!l.name) errors.push(`lab.name:${l.id}`);
    else if (names.has(l.name.toLowerCase())) errors.push(`lab.duplicate:${l.id}`);
    ids.add(l.id);
    names.add(l.name.toLowerCase());
  }
  check(errors);
  const uses = (times: LabTime[] | undefined) => !!times?.some((t) => t.labId && !ids.has(t.labId));
  inUse([
    ...catalog.products.filter((p) => uses(p.times) || allNodes(p).some((n) => uses(n.times))),
    ...catalog.accessories.filter((a) => uses(a.times)),
  ]);
  return { ...catalog, labs };
}

/** Elemento dell'albero delle parti come lo modifica l'editor: categoria (senza tempi) o parte (con tempi). */
export interface PartNodeInput {
  id: string;
  name: string;
  description?: string;
  /** Categoria che lo contiene (assente = radice). */
  parentId?: string;
  times: LabTime[];
  /** Unità di misura dei tempi (solo per le parti; assente = al pezzo). */
  unit?: PartUnit;
  targets: string[];
}

/**
 * Salva un elemento dell'albero delle parti: con dei tempi è una parte, senza è una categoria.
 * Passa da un tipo all'altro se serve (una categoria solo se è vuota, una parte solo se nessun
 * prodotto finito la usa) e mantiene l'id.
 */
export function savePartNode(catalog: Catalog, body: PartNodeInput): Catalog {
  const id = text(body?.id);
  if (!id) check(['id']);
  const isPart = catalog.accessories.some((a) => a.id === id);
  const isCat = categoryIds(catalog.partCategories).has(id);
  const parentId = body.parentId || undefined;
  if (parentId && !categoryIds(catalog.partCategories).has(parentId)) check(['parentId']);
  const description = body.description ? String(body.description) : undefined;

  /** Albero senza la categoria `id` (che deve essere vuota). */
  const withoutCategory = (tree: PartCategory[]): PartCategory[] =>
    tree.filter((c) => c.id !== id).map((c) => (c.children ? { ...c, children: withoutCategory(c.children) } : c));
  const findCat = (tree: PartCategory[]): PartCategory | undefined => {
    for (const c of tree) {
      if (c.id === id) return c;
      const found = findCat(c.children ?? []);
      if (found) return found;
    }
    return undefined;
  };

  if (cleanTimes(body.times).length) {
    let c = catalog;
    if (isCat) {
      const cat = findCat(catalog.partCategories)!;
      if (cat.children?.length || catalog.accessories.some((a) => a.categoryId === id)) check(['category.notEmpty']);
      c = { ...c, partCategories: cleanCategories(withoutCategory(c.partCategories)) };
    }
    const acc = cleanAccessory({ ...body, categoryId: parentId, description }, id);
    check(validateAccessory(acc));
    checkLabs(c, [acc.times]);
    return { ...c, accessories: upsert(c.accessories, acc), finished: fitUses(c.finished, acc) };
  }

  let c = catalog;
  if (isPart) {
    inUse(catalog.finished.filter((f) => f.accessories.some((a) => a.accessoryId === id)));
    c = { ...c, accessories: c.accessories.filter((a) => a.id !== id) };
  }
  const name = text(body.name);
  const fields = { name, ...(description ? { description } : {}) };
  const edit = (tree: PartCategory[]): PartCategory[] =>
    tree.map((x) => {
      if (x.id === id) {
        const { description: _old, ...rest } = x;
        return { ...rest, ...fields };
      }
      return x.children ? { ...x, children: edit(x.children) } : x;
    });
  const add = (tree: PartCategory[]): PartCategory[] =>
    parentId
      ? tree.map((x) => (x.id === parentId ? { ...x, children: [...(x.children ?? []), { id, ...fields }] } : x.children ? { ...x, children: add(x.children) } : x))
      : [...tree, { id, ...fields }];
  return savePartCategories(c, isCat ? edit(c.partCategories) : add(c.partCategories));
}

export function saveFinished(catalog: Catalog, body: FinishedProduct): { catalog: Catalog; saved: FinishedProduct } {
  if (body.id) existing(catalog.finished, body.id);
  const clean = cleanFinished(body, body.id || newId());
  // le parti a corpo entrano sempre una volta sola
  const lump = new Set(catalog.accessories.filter((a) => partUnit(a) === 'lump').map((a) => a.id));
  const fp = { ...clean, accessories: clean.accessories.map((u) => (lump.has(u.accessoryId) ? { ...u, quantity: 1 } : u)) };
  const product = catalog.products.find((p) => p.id === fp.productId);
  check(validateFinishedProduct(fp, product, catalog.accessories));
  return { catalog: { ...catalog, finished: upsert(catalog.finished, fp) }, saved: fp };
}

export function deleteFinished(catalog: Catalog, id: string): Catalog {
  existing(catalog.finished, id);
  return { ...catalog, finished: catalog.finished.filter((f) => f.id !== id) };
}

/**
 * Ripulisce e controlla un catalogo intero ricevuto da fuori (versione web: salvataggio di tutto il catalogo).
 * Restituisce il catalogo ripulito; lancia CatalogError('validation') con l'elenco degli errori.
 */
export function checkCatalog(input: Partial<Catalog> | null | undefined): Catalog {
  const list = <T>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
  const errors: string[] = [];
  const unique = (kind: string, items: { id: string }[]) => {
    const ids = new Set<string>();
    for (const x of items) {
      if (typeof x.id !== 'string' || !x.id || ids.has(x.id)) errors.push(`${kind}.id:${x.id}`);
      ids.add(x.id);
    }
  };
  let c: Catalog = saveLabs(emptyCatalog(), list(input?.labs));
  c = savePartCategories(c, list(input?.partCategories));
  const products = list(input?.products).map((p) => cleanProduct(p, String(p?.id ?? '')));
  unique('product', products);
  products.forEach((p) => errors.push(...validateProduct(p).map((e) => `product:${p.id}:${e}`)));
  const cats = categoryIds(c.partCategories);
  const accessories = list(input?.accessories).map((a) => cleanAccessory(a, String(a?.id ?? '')));
  unique('part', accessories);
  for (const a of accessories) {
    errors.push(...validateAccessory(a).map((e) => `part:${a.id}:${e}`));
    if (a.categoryId && !cats.has(a.categoryId)) errors.push(`part:${a.id}:categoryId`);
  }
  check(errors);
  c = { ...c, products: byName(products), accessories: byName(accessories) };
  checkLabs(c, [...products.flatMap((p) => [p.times, ...allNodes(p).map((n) => n.times)]), ...accessories.map((a) => a.times)]);
  const finished = list(input?.finished).map((f) => cleanFinished(f, String(f?.id ?? '')));
  unique('finished', finished);
  const productById = new Map(products.map((p) => [p.id, p]));
  for (const f of finished) errors.push(...validateFinishedProduct(f, productById.get(f.productId), accessories).map((e) => `finished:${f.id}:${e}`));
  check(errors);
  return { ...c, finished: byName(finished) };
}

/** Dati della prima versione: un solo tempo (`baseTime` sui nodi, `duration` sulle parti). */
type Legacy = { baseTime?: number; duration?: number; times?: LabTime[]; children?: Legacy[] };

function migrateNode<T extends Legacy>(n: T): T {
  const { baseTime, ...rest } = n;
  const children = Array.isArray(n.children) && n.children.length ? n.children.map(migrateNode) : undefined;
  const times = n.times ?? (typeof baseTime === 'number' ? [{ time: baseTime }] : undefined);
  delete rest.children;
  return { ...rest, ...(times?.length ? { times } : {}), ...(children ? { children } : {}) } as T;
}

/** Legge il contenuto del file; le liste mancanti diventano vuote, i dati vecchi si convertono. */
export function parseCatalog(json: string): Catalog {
  const data = JSON.parse(json) as Partial<Catalog> | null;
  const list = <T>(v: T[] | undefined) => (Array.isArray(v) ? v : []);
  return {
    products: list(data?.products).map((p) => ({ ...migrateNode(p), children: (migrateNode(p).children ?? []) as CategoryNode[] })),
    accessories: list(data?.accessories).map((a) => {
      const { duration, ...rest } = a as Accessory & Legacy;
      return { ...rest, times: rest.times ?? (typeof duration === 'number' ? [{ time: duration }] : []) };
    }),
    partCategories: list(data?.partCategories),
    labs: list(data?.labs),
    finished: list(data?.finished),
  };
}
