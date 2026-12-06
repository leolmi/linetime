import {
  Catalog,
  CatalogError,
  deleteAccessory,
  deleteFinished,
  deleteProduct,
  emptyCatalog,
  parseCatalog,
  saveAccessory,
  saveFinished,
  savePartCategories,
  saveProduct,
} from './catalog';
import { BaseProduct } from './model';

const product: BaseProduct = {
  id: '',
  name: ' Sedia ',
  levels: ['base', 'taglia'],
  children: [
    { id: 'b1', name: 'Classica', children: [{ id: 'l1', name: 'S', baseTime: 3600 }] },
    { id: 'l2', name: 'Sgabello', baseTime: 600 },
  ],
};

function seed(): { catalog: Catalog; productId: string; accId: string; fpId: string } {
  let r1 = saveProduct(emptyCatalog(), product);
  const r2 = saveAccessory(r1.catalog, { id: '', name: 'Cuscino', duration: 60, targets: ['b1', 'l2'] });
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
    expect(code(() => saveAccessory(emptyCatalog(), { id: 'x', name: 'A', duration: 1, targets: [] }))).toEqual(['not-found']);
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

  it('legge file parziali', () => {
    expect(parseCatalog('{"products":[]}')).toEqual(emptyCatalog());
    expect(parseCatalog('null')).toEqual(emptyCatalog());
  });
});

describe('savePartCategories', () => {
  it('moves the parts of a removed category to the nearest kept ancestor', () => {
    let c = savePartCategories(emptyCatalog(), [{ id: 'a', name: 'A', children: [{ id: 'b', name: 'B' }] }]);
    c = saveAccessory(c, { id: '', name: 'P', duration: 60, targets: [], categoryId: 'b' }).catalog;
    c = savePartCategories(c, [{ id: 'a', name: 'A' }]);
    expect(c.accessories[0].categoryId).toBe('a');
    c = savePartCategories(c, []);
    expect(c.accessories[0].categoryId).toBeUndefined();
  });

  it('rejects unknown categories and empty names', () => {
    expect(() => saveAccessory(emptyCatalog(), { id: '', name: 'P', duration: 0, targets: [], categoryId: 'x' })).toThrow(CatalogError);
    expect(() => savePartCategories(emptyCatalog(), [{ id: 'a', name: ' ' }])).toThrow(CatalogError);
  });
});
