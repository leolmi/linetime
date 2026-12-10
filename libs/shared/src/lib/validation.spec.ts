import { BaseProduct } from './model';
import { allNodes, validateAccessory, validateFinishedProduct, validateProduct } from './validation';

const product: BaseProduct = {
  id: 'p1',
  name: 'Sedia',
  levels: ['base', 'taglia'],
  children: [
    { id: 'b1', name: 'Classica', children: [{ id: 'l1', name: 'S', times: [{ time: 3600 }] }] },
    { id: 'l2', name: 'Sgabello', times: [{ time: 600 }] },
  ],
};

describe('validation', () => {
  it('elenca tutti i nodi', () => {
    expect(allNodes(product).map((n) => n.id)).toEqual(['b1', 'l1', 'l2']);
  });

  it('accetta un prodotto valido', () => {
    expect(validateProduct(product)).toEqual([]);
  });

  it('segnala id duplicati, elementi con tempi e figli e profondità eccessiva', () => {
    const deep = (d: number): BaseProduct['children'] =>
      d === 0 ? [{ id: 'x', name: 'x', times: [{ time: 1 }] }] : [{ id: `d${d}`, name: 'd', children: deep(d - 1) }];
    expect(validateProduct({ ...product, children: deep(5) })).toContain('node.depth:x');
    expect(
      validateProduct({ ...product, children: [{ id: 'a', name: 'a' }, { id: 'a', name: 'b', times: [{ time: 1 }] }] }),
    ).toEqual(['node.id:a']);
    expect(
      validateProduct({ ...product, children: [{ id: 'a', name: 'a', times: [{ time: 1 }], children: [{ id: 'c', name: 'c' }] }] }),
    ).toEqual(['node:a.both']);
  });

  it('con più tempi chiede un laboratorio diverso per ciascuno', () => {
    const leaf = (times: { labId?: string; time: number }[]) => validateProduct({ ...product, children: [{ id: 'a', name: 'a', times }] });
    expect(leaf([{ time: 60 }])).toEqual([]);
    expect(leaf([{ time: 60 }, { labId: 'x', time: 30 }])).toEqual(['node:a.lab.missing']);
    expect(leaf([{ labId: 'x', time: 60 }, { labId: 'x', time: 30 }])).toEqual(['node:a.lab.duplicate']);
    expect(leaf([{ labId: 'x', time: 60 }, { labId: 'y', time: 30 }])).toEqual([]);
  });

  it('il prodotto base può essere direttamente una foglia', () => {
    const p: BaseProduct = { id: 'g', name: 'Guanti', levels: [], children: [], times: [{ time: 600 }] };
    expect(validateProduct(p)).toEqual([]);
    expect(validateFinishedProduct({ id: 'f', name: 'F', productId: 'g', leafId: 'g', accessories: [] }, p, [])).toEqual([]);
  });

  it('valida accessori e prodotti finiti', () => {
    expect(validateAccessory({ id: 'a', name: 'A', times: [{ time: -1 }], targets: [] })).toEqual(['part.time']);
    const acc = [{ id: 'a1', name: 'A', times: [{ time: 60 }], targets: [] }];
    const fp = { id: 'f', name: 'F', productId: 'p1', leafId: 'b1', accessories: [{ accessoryId: 'a1', quantity: 0 }] };
    expect(validateFinishedProduct(fp, product, acc)).toEqual(['leafId', 'quantity:a1']);
    expect(validateFinishedProduct({ ...fp, leafId: 'l1', accessories: [] }, product, acc)).toEqual([]);
  });

  it('accetta metri decimali solo per le parti al metro', () => {
    const acc = [
      { id: 'p', name: 'P', times: [{ time: 60 }], targets: [] },
      { id: 'm', name: 'M', times: [{ time: 60 }], unit: 'meter' as const, targets: [] },
    ];
    const fp = { id: 'f', name: 'F', productId: 'p1', leafId: 'l1', accessories: [{ accessoryId: 'p', quantity: 1.5 }, { accessoryId: 'm', quantity: 1.5 }] };
    expect(validateFinishedProduct(fp, product, acc)).toEqual(['quantity:p']);
    expect(validateAccessory({ ...acc[0], unit: 'yard' as never })).toEqual(['unit']);
  });
});
