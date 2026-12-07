import { categoryIds, validateCategories } from './catalog';
import { demoCatalog } from './demo';
import { computeTimes, isApplicable } from './times';
import { validateAccessory, validateFinishedProduct, validateProduct } from './validation';

describe('demoCatalog', () => {
  const c = demoCatalog();

  it('is valid', () => {
    for (const p of c.products) expect(validateProduct(p)).toEqual([]);
    for (const a of c.accessories) expect(validateAccessory(a)).toEqual([]);
    expect(validateCategories(c.partCategories)).toEqual([]);
    const cats = categoryIds(c.partCategories);
    expect(c.accessories.every((a) => a.categoryId && cats.has(a.categoryId))).toBe(true);
    expect(new Set(c.accessories.map((a) => a.id)).size).toBe(c.accessories.length);
    for (const f of c.finished) {
      const product = c.products.find((p) => p.id === f.productId);
      expect(validateFinishedProduct(f, product, c.accessories)).toEqual([]);
      for (const use of f.accessories) {
        const part = c.accessories.find((a) => a.id === use.accessoryId);
        expect(part && product && isApplicable(part, product, f.leafId)).toBe(true);
      }
      expect(product && computeTimes(f, product, c.accessories).total).toBeGreaterThan(0);
    }
  });

  it('keeps product-specific parts apart', () => {
    const part = (id: string) => c.accessories.find((a) => a.id === id) ?? c.accessories[0];
    const product = (id: string) => c.products.find((p) => p.id === id) ?? c.products[0];
    expect(isApplicable(part('demo-p20a'), product('demo-zaino'), 'demo-zaino-medio')).toBe(false);
    expect(isApplicable(part('demo-p01a'), product('demo-cintura'), 'demo-cintura-classica')).toBe(false);
    expect(isApplicable(part('demo-p23a'), product('demo-cintura'), 'demo-cintura-classica')).toBe(true);
    expect(isApplicable(part('demo-p09a'), product('demo-borsa'), 'demo-borsa-tote-s')).toBe(false);
    expect(isApplicable(part('demo-p09a'), product('demo-borsa'), 'demo-borsa-bauletto-m')).toBe(true);
  });
});
