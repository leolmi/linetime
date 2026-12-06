import {
  Accessory,
  BaseProduct,
  CategoryNode,
  FinishedProduct,
  Seconds,
  TimeBreakdown,
} from './model';

/** Percorso di nodi dalla radice (esclusa) alla foglia indicata, o null se non trovata. */
export function findPath(
  product: BaseProduct,
  nodeId: string,
): CategoryNode[] | null {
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

export function isLeaf(node: CategoryNode): boolean {
  return !node.children?.length;
}

/** Tutte le foglie di un prodotto base. */
export function leaves(product: BaseProduct): CategoryNode[] {
  const out: CategoryNode[] = [];
  const visit = (nodes: CategoryNode[]) =>
    nodes.forEach((n) => (isLeaf(n) ? out.push(n) : visit(n.children ?? [])));
  visit(product.children);
  return out;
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

/** Calcola i tempi di un prodotto finito: base della foglia + somma degli accessori. */
export function computeTimes(
  fp: FinishedProduct,
  product: BaseProduct,
  accessories: Accessory[],
): TimeBreakdown {
  const path = findPath(product, fp.leafId);
  if (!path) throw new Error(`Foglia ${fp.leafId} non trovata in ${product.id}`);
  const leaf = path[path.length - 1];
  const byId = new Map(accessories.map((a) => [a.id, a]));
  const items = fp.accessories.map((use) => {
    const acc = byId.get(use.accessoryId);
    if (!acc) throw new Error(`Accessorio ${use.accessoryId} non trovato`);
    return {
      accessoryId: acc.id,
      name: acc.name,
      quantity: use.quantity,
      unit: acc.duration,
      duration: acc.duration * use.quantity,
    };
  });
  const base = leaf.baseTime ?? 0;
  return {
    path: [product.name, ...path.map((n) => n.name)],
    base,
    items,
    total: items.reduce((sum, i) => sum + i.duration, base),
  };
}

/** Formatta secondi come `h:mm` oppure `h:mm:ss`. */
export function formatDuration(value: Seconds, withSeconds = false): string {
  const total = Math.max(0, Math.round(value));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return withSeconds ? `${h}:${pad(m)}:${pad(s)}` : `${h}:${pad(m)}`;
}

/** Converte `h:mm` o `h:mm:ss` in secondi. Restituisce null se il formato non è valido. */
export function parseDuration(text: string): Seconds | null {
  const match = /^\s*(\d+):([0-5]\d)(?::([0-5]\d))?\s*$/.exec(text);
  if (!match) return null;
  const [, h, m, s] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s ?? 0);
}
