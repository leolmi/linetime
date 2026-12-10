import {
  Catalog,
  CatalogError,
  cleanFinished,
  deleteAccessory,
  deleteFinished,
  deleteProduct,
  emptyCatalog,
  parseCatalog,
  saveAccessory,
  saveFinished,
  saveLabs,
  savePartNode,
  savePartCategories,
  saveProduct,
} from './catalog';
import { BaseProduct } from './model';

const product: BaseProduct = {
  id: '',
  name: ' Sedia ',
  levels: ['base', 'taglia'],
  children: [
    { id: 'b1', name: 'Classica', children: [{ id: 'l1', name: 'S', times: [{ time: 3600 }] }] },
    { id: 'l2', name: 'Sgabello', times: [{ time: 600 }] },
  ],
};

function seed(): { catalog: Catalog; productId: string; accId: string; fpId: string } {
  let r1 = saveProduct(emptyCatalog(), product);
  const r2 = saveAccessory(r1.catalog, { id: '', name: 'Cuscino', times: [{ time: 60 }], targets: ['b1', 'l2'] });
  const r3 = saveFinished(r2.catalog, {
    id: '',
    name: 'Sedia S',
    productId: r1.saved.id,
    leafId: 'l1',
    accessories: [{ accessoryId: r2.saved.id, quantity: 2 }],
  });
  r1 = { ...r1, catalog: r3.catalog };
  return { catalog: r1.catalog, productId: r1.saved.id, accId: r2.saved.id, fpId: r3.saved.id };
}

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof CatalogError ? [e.code, ...e.items] : ['other'];
  }
  return [];
};

describe('catalog', () => {
  it('crea con id nuovo e ripulisce i campi', () => {
    const { catalog, productId } = seed();
    expect(productId).toMatch(/^[0-9a-f-]{36}$/);
    expect(catalog.products[0].name).toBe('Sedia');
    expect(catalog.finished).toHaveLength(1);
  });

  it('rifiuta dati non validi e id inesistenti', () => {
    expect(code(() => saveProduct(emptyCatalog(), { ...product, name: '' }))).toEqual(['validation', 'name']);
    expect(code(() => saveAccessory(emptyCatalog(), { id: 'x', name: 'A', times: [{ time: 1 }], targets: [] }))).toEqual(['not-found']);
  });

  it('non toglie foglie usate dai prodotti finiti', () => {
    const { catalog, productId } = seed();
    const without = { ...product, id: productId, children: [product.children[1]] };
    expect(code(() => saveProduct(catalog, without))).toEqual(['in-use', 'Sedia S']);
  });

  it('togliendo nodi ripulisce i target degli accessori', () => {
    const { catalog, productId, fpId } = seed();
    const c = deleteFinished(catalog, fpId);
    const after = saveProduct(c, { ...product, id: productId, children: [product.children[0]] }).catalog;
    expect(after.accessories[0].targets).toEqual(['b1']);
    expect(deleteProduct(after, productId).accessories[0].targets).toEqual([]);
  });

  it('non elimina ciÃ² che Ã¨ usato', () => {
    const { catalog, productId, accId } = seed();
    expect(code(() => deleteProduct(catalog, productId))).toEqual(['in-use', 'Sedia S']);
    expect(code(() => deleteAccessory(catalog, accId))).toEqual(['in-use', 'Sedia S']);
  });

  it('cambiando unità adegua le quantità dei prodotti finiti', () => {
    const { catalog, accId, fpId } = seed();
    const qty = (c: Catalog) => c.finished.find((f) => f.id === fpId)!.accessories[0].quantity;
    const part = catalog.accessories.find((a) => a.id === accId)!;
    const lump = saveAccessory(catalog, { ...part, unit: 'lump' });
    expect(lump.saved.unit).toBe('lump');
    expect(qty(lump.catalog)).toBe(1);
    const meter = saveAccessory(catalog, { ...part, unit: 'meter' });
    expect(qty(meter.catalog)).toBe(2);
    // al pezzo non si salva (è il predefinito)
    expect('unit' in saveAccessory(catalog, { ...part, unit: 'piece' }).saved).toBe(false);
  });

  it('legge file parziali', () => {
    expect(parseCatalog('{"products":[]}')).toEqual(emptyCatalog());
    expect(parseCatalog('null')).toEqual(emptyCatalog());
  });
});

describe('savePartCategories', () => {
  it('moves the parts of a removed category to the nearest kept ancestor', () => {
    let c = savePartCategories(emptyCatalog(), [{ id: 'a', name: 'A', children: [{ id: 'b', name: 'B' }] }]);
    c = saveAccessory(c, { id: '', name: 'P', times: [{ time: 60 }], targets: [], categoryId: 'b' }).catalog;
    c = savePartCategories(c, [{ id: 'a', name: 'A' }]);
    expect(c.accessories[0].categoryId).toBe('a');
    c = savePartCategories(c, []);
    expect(c.accessories[0].categoryId).toBeUndefined();
  });

  it('rejects unknown categories and empty names', () => {
    expect(() => saveAccessory(emptyCatalog(), { id: '', name: 'P', times: [{ time: 0 }], targets: [], categoryId: 'x' })).toThrow(CatalogError);
    expect(() => savePartCategories(emptyCatalog(), [{ id: 'a', name: ' ' }])).toThrow(CatalogError);
  });
});

describe('labs', () => {
  it('rejects times on unknown labs and blocks removing a used lab', () => {
    const two = [{ labId: 'a', time: 60 }, { labId: 'b', time: 30 }];
    expect(() => saveAccessory(emptyCatalog(), { id: '', name: 'P', times: two, targets: [] })).toThrow(CatalogError);
    let c = saveLabs(emptyCatalog(), [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
    c = saveAccessory(c, { id: '', name: 'P', times: two, targets: [] }).catalog;
    expect(() => saveLabs(c, [{ id: 'a', name: 'A' }])).toThrow(CatalogError);
    expect(saveLabs(c, [{ id: 'a', name: 'A1' }, { id: 'b', name: 'B' }]).labs[0].name).toBe('A1');
    expect(() => saveLabs(c, [{ id: 'a', name: 'A' }, { id: 'b', name: 'a' }])).toThrow(CatalogError);
  });
});

describe('parseCatalog', () => {
  it('converts single times of the first version', () => {
    const c = parseCatalog(JSON.stringify({
      products: [{ id: 'p', name: 'P', levels: [], children: [{ id: 'n', name: 'N', baseTime: 60 }] }],
      accessories: [{ id: 'a', name: 'A', duration: 30, targets: [] }],
    }));
    expect(c.products[0].children[0]).toEqual({ id: 'n', name: 'N', times: [{ time: 60 }] });
    expect(c.accessories[0]).toEqual({ id: 'a', name: 'A', times: [{ time: 30 }], targets: [] });
    expect(c.labs).toEqual([]);
  });
});

describe('savePartNode', () => {
  it('turns an empty category into a part and back, keeping the id', () => {
    let c = savePartNode(emptyCatalog(), { id: 'g', name: 'Gruppo', times: [], targets: [] });
    c = savePartNode(c, { id: 'x', name: 'X', parentId: 'g', times: [], targets: [] });
    expect(c.partCategories).toEqual([{ id: 'g', name: 'Gruppo', children: [{ id: 'x', name: 'X' }] }]);
    c = savePartNode(c, { id: 'x', name: 'X', parentId: 'g', times: [{ time: 60 }], targets: [] });
    expect(c.partCategories).toEqual([{ id: 'g', name: 'Gruppo' }]);
    expect(c.accessories).toEqual([{ id: 'x', name: 'X', categoryId: 'g', times: [{ time: 60 }], targets: [] }]);
    expect(() => savePartNode(c, { id: 'g', name: 'Gruppo', times: [{ time: 1 }], targets: [] })).toThrow(CatalogError);
    c = savePartNode(c, { id: 'x', name: 'X', description: 'd', parentId: 'g', times: [], targets: [] });
    expect(c.accessories).toEqual([]);
    expect(c.partCategories).toEqual([{ id: 'g', name: 'Gruppo', children: [{ id: 'x', name: 'X', description: 'd' }] }]);
  });
});

describe('foto del prodotto assemblato', () => {
  const base = { name: 'X', productId: 'p', leafId: 'l', accessories: [] };
  it('tiene una data URL valida', () => {
    const image = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    expect(cleanFinished({ ...base, image }, 'f').image).toBe(image);
  });
  it('scarta valori non validi o troppo grandi', () => {
    expect(cleanFinished({ ...base, image: 'http://x/y.jpg' }, 'f')).not.toHaveProperty('image');
    expect(cleanFinished({ ...base, image: 'data:text/html;base64,AAAA' }, 'f')).not.toHaveProperty('image');
    expect(cleanFinished({ ...base, image: 'data:image/png;base64,' + 'A'.repeat(1_600_000) }, 'f')).not.toHaveProperty('image');
  });
});
