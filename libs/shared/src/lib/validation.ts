import { Accessory, BaseProduct, CategoryNode, FinishedProduct } from './model';
import { findPath, isLeaf } from './times';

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

/** Restituisce l'elenco degli errori (vuoto se valido). */
export function validateProduct(p: BaseProduct): string[] {
  const errors: string[] = [];
  if (!isText(p?.name)) errors.push('name');
  if (!Array.isArray(p?.children)) return [...errors, 'children'];
  if (!p.children.length) errors.push('children.empty');
  const ids = new Set<string>([p.id]);
  const visit = (nodes: CategoryNode[], depth: number) => {
    for (const n of nodes) {
      if (!isText(n.id) || ids.has(n.id)) errors.push(`node.id:${n.id}`);
      ids.add(n.id);
      if (!isText(n.name)) errors.push(`node.name:${n.id}`);
      if (depth > MAX_DEPTH) errors.push(`node.depth:${n.id}`);
      if (isLeaf(n)) {
        if (!isDuration(n.baseTime)) errors.push(`node.baseTime:${n.id}`);
      } else visit(n.children ?? [], depth + 1);
    }
  };
  visit(p.children, 1);
  return errors;
}

export function validateAccessory(a: Accessory): string[] {
  const errors: string[] = [];
  if (!isText(a?.name)) errors.push('name');
  if (!isDuration(a?.duration)) errors.push('duration');
  if (!Array.isArray(a?.targets) || a.targets.some((t) => !isText(t))) errors.push('targets');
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
  const path = findPath(product, fp.leafId);
  if (!path || !isLeaf(path[path.length - 1])) errors.push('leafId');
  if (!Array.isArray(fp.accessories)) return [...errors, 'accessories'];
  const byId = new Map(accessories.map((a) => [a.id, a]));
  for (const use of fp.accessories) {
    if (!byId.has(use.accessoryId)) errors.push(`accessory:${use.accessoryId}`);
    if (!Number.isInteger(use.quantity) || use.quantity < 1) errors.push(`quantity:${use.accessoryId}`);
  }
  return errors;
}
