import {
  Accessory,
  BaseProduct,
  CategoryNode,
  FinishedProduct,
  LabTime,
  PartUnit,
  Seconds,
  TimeBreakdown,
} from './model';

/**
 * Percorso di nodi dalla radice (esclusa) al nodo indicato, o null se non trovato.
 * Il prodotto base stesso ha percorso vuoto.
 */
export function findPath(
  product: BaseProduct,
  nodeId: string,
): CategoryNode[] | null {
  if (nodeId === product.id) return [];
  const visit = (nodes: CategoryNode[], trail: CategoryNode[]): CategoryNode[] | null => {
    for (const node of nodes) {
      const next = [...trail, node];
      if (node.id === nodeId) return next;
      const found = visit(node.children ?? [], next);
      if (found) return found;
    }
    return null;
  };
  return visit(product.children, []);
}

/** Il nodo indicato (o il prodotto base stesso), se esiste. */
export function nodeAt(product: BaseProduct, nodeId: string): CategoryNode | null {
  const path = findPath(product, nodeId);
  return !path ? null : path.length ? path[path.length - 1] : product;
}

/** Categoria: ha almeno un figlio. */
export function isCategory(node: CategoryNode): boolean {
  return !!node.children?.length;
}

/** Foglia: ha almeno un tempo (e nessun figlio). */
export function isLeaf(node: CategoryNode): boolean {
  return !isCategory(node) && !!node.times?.length;
}

/** Vuoto: né tempi né figli, ancora da decidere. */
export function isEmptyNode(node: CategoryNode): boolean {
  return !isCategory(node) && !node.times?.length;
}

/** Tutte le foglie di un prodotto base (il prodotto stesso, se è una foglia). */
export function leaves(product: BaseProduct): CategoryNode[] {
  if (isLeaf(product)) return [product];
  const out: CategoryNode[] = [];
  const visit = (nodes: CategoryNode[]) =>
    nodes.forEach((n) => (isLeaf(n) ? out.push(n) : visit(n.children ?? [])));
  visit(product.children);
  return out;
}

/** Il tempo per il laboratorio scelto; senza scelta (o scelta non valida) il primo. */
export function pickTime(times: LabTime[] | undefined, labId?: string): LabTime | undefined {
  return times?.find((t) => labId && t.labId === labId) ?? times?.[0];
}

/** Unità di misura di una parte (assente = al pezzo). */
export const partUnit = (a: Pick<Accessory, 'unit'> | undefined): PartUnit => a?.unit ?? 'piece';

/** Quantità che conta nel calcolo: a corpo vale sempre 1, qualunque cosa sia salvata. */
export const effectiveQuantity = (a: Pick<Accessory, 'unit'> | undefined, quantity: number): number =>
  partUnit(a) === 'lump' ? 1 : quantity;

/** True se la quantità è valida per l'unità: pezzi interi ≥ 1, metri > 0, a corpo qualsiasi. */
export function isValidQuantity(unit: PartUnit, quantity: unknown): boolean {
  if (unit === 'lump') return true;
  if (typeof quantity !== 'number' || !Number.isFinite(quantity)) return false;
  return unit === 'meter' ? quantity > 0 : Number.isInteger(quantity) && quantity >= 1;
}

/** True se l'accessorio è generico o mirato al prodotto o a un nodo del percorso della foglia. */
export function isApplicable(
  accessory: Accessory,
  product: BaseProduct,
  leafId: string,
): boolean {
  if (!accessory.targets.length) return true;
  const ids = new Set([product.id, ...(findPath(product, leafId) ?? []).map((n) => n.id)]);
  return accessory.targets.some((t) => ids.has(t));
}

/** Calcola i tempi di un prodotto finito: base della foglia + somma delle parti, per i laboratori scelti. */
export function computeTimes(
  fp: FinishedProduct,
  product: BaseProduct,
  accessories: Accessory[],
): TimeBreakdown {
  const path = findPath(product, fp.leafId);
  if (!path) throw new Error(`Foglia ${fp.leafId} non trovata in ${product.id}`);
  const leaf = path.length ? path[path.length - 1] : product;
  const byId = new Map(accessories.map((a) => [a.id, a]));
  const items = fp.accessories.map((use) => {
    const acc = byId.get(use.accessoryId);
    if (!acc) throw new Error(`Accessorio ${use.accessoryId} non trovato`);
    const t = pickTime(acc.times, use.labId);
    const unit = t?.time ?? 0;
    const quantity = effectiveQuantity(acc, use.quantity);
    return {
      accessoryId: acc.id,
      name: acc.name,
      measure: partUnit(acc),
      quantity,
      ...(t?.labId ? { labId: t.labId } : {}),
      unit,
      duration: unit * quantity,
    };
  });
  const baseTime = pickTime(leaf.times, fp.baseLabId);
  const base = baseTime?.time ?? 0;
  const labs = new Set([baseTime?.labId, ...items.map((i) => i.labId)].filter(Boolean));
  return {
    path: [product.name, ...path.map((n) => n.name)],
    base,
    ...(baseTime?.labId ? { baseLabId: baseTime.labId } : {}),
    items,
    total: items.reduce((sum, i) => sum + i.duration, base),
    labs: labs.size,
  };
}

/** Criterio per scegliere i laboratori di tutte le righe in un colpo. */
export type LabStrategy = 'time' | 'labs';

/**
 * Sceglie il laboratorio di ogni riga (base e parti) con più tempi:
 * `time` = tempo minore riga per riga; `labs` = meno laboratori diversi possibile
 * e, a parità, tempo minore. Le righe con un solo tempo restano senza scelta.
 */
export function chooseLabs(
  fp: FinishedProduct,
  product: BaseProduct,
  accessories: Accessory[],
  strategy: LabStrategy,
): FinishedProduct {
  const leaf = nodeAt(product, fp.leafId);
  if (!leaf) return fp;
  const byId = new Map(accessories.map((a) => [a.id, a]));
  const rows: LabTime[][] = [leaf.times ?? [], ...fp.accessories.map((u) => byId.get(u.accessoryId)?.times ?? [])];
  const qty = [1, ...fp.accessories.map((u) => effectiveQuantity(byId.get(u.accessoryId), u.quantity))];

  // miglior tempo di ogni riga tra i laboratori ammessi (null = tutti)
  const pick = (row: LabTime[], allowed: Set<string> | null) => {
    const ok = row.filter((t) => !allowed || !t.labId || allowed.has(t.labId));
    return ok.reduce<LabTime | undefined>((best, t) => (!best || t.time < best.time ? t : best), undefined);
  };
  const solve = (allowed: Set<string> | null) => {
    const chosen = rows.map((r) => pick(r, allowed));
    if (chosen.some((c, i) => !c && rows[i].length)) return null;
    return { chosen, total: chosen.reduce((s, c, i) => s + (c?.time ?? 0) * qty[i], 0) };
  };

  let best = solve(null);
  const all = [...new Set(rows.flat().map((t) => t.labId).filter((l): l is string => !!l))];
  if (strategy === 'labs' && all.length <= 16) {
    let bestSize = Infinity;
    for (let mask = 1; mask < 1 << all.length; mask++) {
      const set = new Set(all.filter((_, i) => mask & (1 << i)));
      if (set.size > bestSize) continue;
      const s = solve(set);
      if (!s) continue;
      const used = new Set(s.chosen.map((c) => c?.labId).filter(Boolean)).size;
      if (used < bestSize || (used === bestSize && best && s.total < best.total)) {
        bestSize = used;
        best = s;
      }
    }
  }
  if (!best) return fp;
  const lab = (i: number) => (rows[i].length > 1 ? best!.chosen[i]?.labId : undefined);
  return {
    ...fp,
    baseLabId: lab(0),
    accessories: fp.accessories.map((u, i) => ({ ...u, labId: lab(i + 1) })),
  };
}

/**
 * Ore, minuti e secondi di una durata. Mai arrotondata: senza secondi i minuti sono troncati
 * e `s` resta il resto nascosto; `minutesOnly` raccoglie tutto nei minuti (ore sempre 0).
 */
function split(value: Seconds, minutesOnly: boolean) {
  const total = Math.max(0, Math.round(value));
  const h = minutesOnly ? 0 : Math.floor(total / 3600);
  return { h, m: Math.floor((total - h * 3600) / 60), s: total % 60 };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Formatta secondi come `h:mm` / `h:mm:ss`, oppure solo minuti `m` / `m:ss`. */
export function formatDuration(value: Seconds, withSeconds = false, minutesOnly = false): string {
  const { h, m, s } = split(value, minutesOnly);
  const head = minutesOnly ? String(m) : `${h}:${pad(m)}`;
  return withSeconds ? `${head}:${pad(s)}` : head;
}

/**
 * Parti di una durata con la loro unità, senza le unità più alte nulle:
 * 3:09:30 → 3 h, 09 m, 30 s; 0:28 → 28 m; 0:00:30 → 30 s; zero → 0 m (o 0 s).
 * Con `minutesOnly`: 1:20 → 80 m. Senza secondi i minuti sono troncati e gli eventuali
 * secondi diventano una parte `sup` (da mostrare piccola in apice): 1:20:30 → 80 m, 30 s sup.
 */
export function durationParts(
  value: Seconds,
  withSeconds = false,
  minutesOnly = false,
): { n: string; u: 'h' | 'm' | 's'; sup?: boolean }[] {
  const { h, m, s } = split(value, minutesOnly);
  const all = [{ v: h, u: 'h' as const }, { v: m, u: 'm' as const }, ...(withSeconds ? [{ v: s, u: 's' as const }] : [])];
  const first = all.findIndex((p) => p.v !== 0);
  const parts = all.slice(first < 0 ? all.length - 1 : first).map((p, i) => ({ n: i === 0 ? String(p.v) : pad(p.v), u: p.u }));
  return !withSeconds && s ? [...parts, { n: String(s), u: 's', sup: true }] : parts;
}

/** Durata come testo semplice con le unità: `3h09m30s` (i secondi nascosti restano in coda). */
export function formatDurationUnits(value: Seconds, withSeconds = false, minutesOnly = false): string {
  return durationParts(value, withSeconds, minutesOnly).map((p) => p.n + p.u).join('');
}

/**
 * Converte `h:mm` / `h:mm:ss` (oppure, con `minutesOnly`, `m` / `m:ss`) in secondi.
 * Restituisce null se il formato non è valido.
 */
export function parseDuration(text: string, minutesOnly = false): Seconds | null {
  if (minutesOnly) {
    const match = /^\s*(\d+)(?::([0-5]\d))?\s*$/.exec(text);
    return match ? Number(match[1]) * 60 + Number(match[2] ?? 0) : null;
  }
  const match = /^\s*(\d+):([0-5]\d)(?::([0-5]\d))?\s*$/.exec(text);
  if (!match) return null;
  const [, h, m, s] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s ?? 0);
}
