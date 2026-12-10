import { Accessory, BaseProduct, CategoryNode, FinishedProduct, LabTime, PART_UNITS } from './model';
import { isLeaf, isValidQuantity, nodeAt, partUnit } from './times';

export const MAX_DEPTH = 5;

/** Tutti i nodi dell'albero (visita in profondità). */
export function allNodes(product: BaseProduct): CategoryNode[] {
  const out: CategoryNode[] = [];
  const visit = (nodes: CategoryNode[]) =>
    nodes.forEach((n) => {
      out.push(n);
      visit(n.children ?? []);
    });
  visit(product.children ?? []);
  return out;
}

const isDuration = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isText = (v: unknown) => typeof v === 'string' && v.trim().length > 0;

/**
 * Errori di un elenco di tempi (vuoto se valido): durate intere non negative;
 * con più di un tempo ognuno ha un laboratorio, diverso dagli altri.
 */
export function validateTimes(times: unknown, key: string): string[] {
  if (times === undefined) return [];
  if (!Array.isArray(times)) return [`${key}.times`];
  const errors: string[] = [];
  const labs = new Set<string>();
  for (const t of times as LabTime[]) {
    if (!isDuration(t?.time)) errors.push(`${key}.time`);
    if (t?.labId !== undefined && !isText(t.labId)) errors.push(`${key}.lab`);
    if (times.length > 1) {
      if (!t?.labId) errors.push(`${key}.lab.missing`);
      else if (labs.has(t.labId)) errors.push(`${key}.lab.duplicate`);
      else labs.add(t.labId);
    }
  }
  return [...new Set(errors)];
}

/** Restituisce l'elenco degli errori (vuoto se valido). */
export function validateProduct(p: BaseProduct): string[] {
  const errors: string[] = [];
  if (!isText(p?.name)) errors.push('name');
  if (!Array.isArray(p?.children)) return [...errors, 'children'];
  const ids = new Set<string>([p.id]);
  /** Un elemento non può avere insieme tempi e figli. */
  const check = (n: CategoryNode, key: string) => {
    errors.push(...validateTimes(n.times, key));
    if (n.times?.length && n.children?.length) errors.push(`${key}.both`);
  };
  check(p, 'product');
  const visit = (nodes: CategoryNode[], depth: number) => {
    for (const n of nodes) {
      if (!isText(n.id) || ids.has(n.id)) errors.push(`node.id:${n.id}`);
      ids.add(n.id);
      if (!isText(n.name)) errors.push(`node.name:${n.id}`);
      if (depth > MAX_DEPTH) errors.push(`node.depth:${n.id}`);
      check(n, `node:${n.id}`);
      if (n.children !== undefined && !Array.isArray(n.children)) errors.push(`node.children:${n.id}`);
      else visit(n.children ?? [], depth + 1);
    }
  };
  visit(p.children, 1);
  return errors;
}

export function validateAccessory(a: Accessory): string[] {
  const errors: string[] = [];
  if (!isText(a?.name)) errors.push('name');
  if (!Array.isArray(a?.times) || !a.times.length) errors.push('times');
  else errors.push(...validateTimes(a.times, 'part'));
  if (!Array.isArray(a?.targets) || a.targets.some((t) => !isText(t))) errors.push('targets');
  if (a?.unit !== undefined && !PART_UNITS.includes(a.unit)) errors.push('unit');
  return errors;
}

export function validateFinishedProduct(
  fp: FinishedProduct,
  product: BaseProduct | undefined,
  accessories: Accessory[],
): string[] {
  const errors: string[] = [];
  if (!isText(fp?.name)) errors.push('name');
  if (!product) return [...errors, 'productId'];
  const leaf = nodeAt(product, fp.leafId);
  if (!leaf || !isLeaf(leaf)) errors.push('leafId');
  else if (fp.baseLabId && !leaf.times?.some((t) => t.labId === fp.baseLabId)) errors.push('baseLabId');
  if (!Array.isArray(fp.accessories)) return [...errors, 'accessories'];
  const byId = new Map(accessories.map((a) => [a.id, a]));
  for (const use of fp.accessories) {
    const acc = byId.get(use.accessoryId);
    if (!acc) errors.push(`accessory:${use.accessoryId}`);
    else if (use.labId && !acc.times.some((t) => t.labId === use.labId)) errors.push(`lab:${use.accessoryId}`);
    if (!isValidQuantity(partUnit(acc), use.quantity)) errors.push(`quantity:${use.accessoryId}`);
  }
  return errors;
}
