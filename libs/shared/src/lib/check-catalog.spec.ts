import { CatalogError, checkCatalog, emptyCatalog } from './catalog';
import { demoCatalog } from './demo';
import { bagsCatalog } from './demo-bags';

const errorsOf = (fn: () => unknown): string[] => {
  try {
    fn();
  } catch (err) {
    if (err instanceof CatalogError) return err.items;
    throw err;
  }
  return [];
};

describe('checkCatalog', () => {
  it('accepts the demo catalogs unchanged in content', () => {
    for (const make of [demoCatalog, bagsCatalog]) {
      const c = make();
      const checked = checkCatalog(JSON.parse(JSON.stringify(c)));
      expect(checked.products.length).toBe(c.products.length);
      expect(checked.accessories.length).toBe(c.accessories.length);
      expect(checked.finished.length).toBe(c.finished.length);
      expect(checked.labs).toEqual(c.labs);
    }
  });

  it('accepts an empty or missing catalog', () => {
    expect(checkCatalog(null)).toEqual(emptyCatalog());
    expect(checkCatalog({})).toEqual(emptyCatalog());
  });

  it('rejects duplicate ids and broken references', () => {
    const c = demoCatalog();
    const dup = { ...c, products: [...c.products, c.products[0]] };
    expect(errorsOf(() => checkCatalog(dup)).some((e) => e.startsWith('product.id:'))).toBe(true);
    const fp = { ...c.finished[0], productId: 'nope' };
    expect(errorsOf(() => checkCatalog({ ...c, finished: [fp] }))).toContain(`finished:${fp.id}:productId`);
    const part = { ...c.accessories[0], categoryId: 'nope' };
    expect(errorsOf(() => checkCatalog({ ...c, accessories: [part], finished: [] }))).toContain(`part:${part.id}:categoryId`);
  });

  it('drops unknown fields', () => {
    const c = demoCatalog();
    const dirty = { ...c, products: c.products.map((p) => ({ ...p, $where: 'x' })) };
    expect(checkCatalog(dirty).products.some((p) => '$where' in p)).toBe(false);
  });
});
