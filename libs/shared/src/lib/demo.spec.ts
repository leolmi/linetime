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
});
