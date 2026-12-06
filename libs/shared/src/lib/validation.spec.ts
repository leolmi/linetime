import { BaseProduct } from './model';
import { allNodes, validateAccessory, validateFinishedProduct, validateProduct } from './validation';

const product: BaseProduct = {
  id: 'p1',
  name: 'Sedia',
  levels: ['base', 'taglia'],
  children: [
    { id: 'b1', name: 'Classica', children: [{ id: 'l1', name: 'S', baseTime: 3600 }] },
    { id: 'l2', name: 'Sgabello', baseTime: 600 },
  ],
};

describe('validation', () => {
  it('elenca tutti i nodi', () => {
    expect(allNodes(product).map((n) => n.id)).toEqual(['b1', 'l1', 'l2']);
  });

  it('accetta un prodotto valido', () => {
    expect(validateProduct(product)).toEqual([]);
  });

  it('segnala id duplicati, foglie senza tempo e profondità eccessiva', () => {
    const deep = (d: number): BaseProduct['children'] =>
      d === 0 ? [{ id: 'x', name: 'x', baseTime: 1 }] : [{ id: `d${d}`, name: 'd', children: deep(d - 1) }];
    expect(validateProduct({ ...product, children: deep(5) })).toContain('node.depth:x');
    expect(
      validateProduct({ ...product, children: [{ id: 'a', name: 'a' }, { id: 'a', name: 'b', baseTime: 1 }] }),
    ).toEqual(['node.baseTime:a', 'node.id:a']);
  });

  it('valida accessori e prodotti finiti', () => {
    expect(validateAccessory({ id: 'a', name: 'A', duration: -1, targets: [] })).toEqual(['duration']);
    const acc = [{ id: 'a1', name: 'A', duration: 60, targets: [] }];
    const fp = { id: 'f', name: 'F', productId: 'p1', leafId: 'b1', accessories: [{ accessoryId: 'a1', quantity: 0 }] };
    expect(validateFinishedProduct(fp, product, acc)).toEqual(['leafId', 'quantity:a1']);
    expect(validateFinishedProduct({ ...fp, leafId: 'l1', accessories: [] }, product, acc)).toEqual([]);
  });
});
