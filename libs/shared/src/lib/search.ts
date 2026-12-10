import { Catalog } from './catalog';
import { Accessory, FinishedProduct, PartCategory } from './model';
import { findPath } from './times';

/**
 * Ricerca "a parole" nei prodotti finiti: "gli zaini", "gli zaini grandi",
 * "gli zaini che usano almeno un organizer". Si scartano articoli e parole di collegamento,
 * ogni parola rimasta deve trovarsi (anche come inizio di parola, singolare o plurale)
 * nel prodotto finito, nel suo prodotto base e percorso, o nelle parti che usa.
 */

const STOP = new Set(
  (
    'il lo la i gli le l un uno una un di da del dello della dei degli delle dal dalla dai in nel nella nei con col ' +
    'che chi e ed o od a al allo alla ai agli alle per tra fra su sul sulla sui ' +
    'usa usano uso usare usato usati usate utilizza utilizzano contiene contengono hanno ha ' +
    'almeno anche tutti tutte tutto quelli quelle quello quella mostra mostrami cerca trova ' +
    'the a an of with that which who use uses using used contain contains having has have ' +
    'at least all show find and or in on for'
  ).split(' '),
);

/** Minuscole, senza accenti e punteggiatura. */
const words = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Radice grezza: toglie le vocali finali (zaino/zaini → zain, grande/grandi → grand). */
export function stem(word: string): string {
  let s = word;
  while (s.length > 3 && /[aeiou]$/.test(s)) s = s.slice(0, -1);
  if (s.length > 4 && /[^s]s$/.test(s)) s = s.slice(0, -1); // plurali inglesi: bags → bag
  return s;
}

/** Parole significative della ricerca, già ridotte a radice. */
export function queryTerms(query: string): string[] {
  return words(query)
    .filter((w) => !STOP.has(w))
    .map(stem);
}

/** Percorso dei nomi delle categorie (dalla radice) che contengono la categoria indicata. */
export function categoryPath(categories: PartCategory[], id: string | undefined): PartCategory[] {
  if (!id) return [];
  const visit = (list: PartCategory[], trail: PartCategory[]): PartCategory[] | null => {
    for (const c of list) {
      const next = [...trail, c];
      if (c.id === id) return next;
      const found = visit(c.children ?? [], next);
      if (found) return found;
    }
    return null;
  };
  return visit(categories, []) ?? [];
}

/** Testo in cui cercare per un prodotto finito. */
function haystack(fp: FinishedProduct, catalog: Catalog, parts: Map<string, Accessory>): string[] {
  const product = catalog.products.find((p) => p.id === fp.productId);
  const texts = [fp.name, fp.code ?? '', fp.notes ?? '', fp.season ?? ''];
  if (product) texts.push(product.name, ...(findPath(product, fp.leafId) ?? []).map((n) => n.name));
  for (const use of fp.accessories) {
    const part = parts.get(use.accessoryId);
    if (part) texts.push(part.name, ...categoryPath(catalog.partCategories, part.categoryId).map((c) => c.name));
  }
  return texts.flatMap(words).map(stem);
}

/** Filtro stagione: nessun filtro (`undefined`), una stagione, oppure `''` = senza stagione. */
export type SeasonFilter = string | undefined;

/** Stagioni usate nei prodotti finiti, distinte (senza badare a maiuscole) e in ordine. */
export function seasonsOf(finished: FinishedProduct[]): string[] {
  const byKey = new Map<string, string>();
  for (const fp of finished) {
    const s = fp.season?.trim();
    if (s && !byKey.has(s.toLowerCase())) byKey.set(s.toLowerCase(), s);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

const sameSeason = (fp: FinishedProduct, season: SeasonFilter) =>
  season === undefined || (fp.season?.trim() ?? '').toLowerCase() === season.trim().toLowerCase();

/** Prodotti finiti che soddisfano la ricerca e il filtro stagione (tutti se vuoti). */
export function searchFinished(catalog: Catalog, query: string, season?: SeasonFilter): FinishedProduct[] {
  const terms = queryTerms(query);
  const inSeason = catalog.finished.filter((fp) => sameSeason(fp, season));
  if (!terms.length) return inSeason;
  const parts = new Map(catalog.accessories.map((a) => [a.id, a]));
  return inSeason.filter((fp) => {
    const hay = haystack(fp, catalog, parts);
    return terms.every((t) => hay.some((w) => w.startsWith(t)));
  });
}
