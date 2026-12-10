import { categoryIds, validateCategories } from './catalog';
import { bagsCatalog } from './demo-bags';
import { searchFinished } from './search';
import { computeTimes, isApplicable } from './times';
import { validateAccessory, validateFinishedProduct, validateProduct } from './validation';

describe('bagsCatalog', () => {
  const c = bagsCatalog();
  const names = (q: string) => searchFinished(c, q).map((f) => f.name).sort();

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

  it('has seams per metre and assembly/linings lump sum', () => {
    const unit = (id: string) => c.accessories.find((a) => a.id === id)?.unit;
    expect([unit('demo-c03'), unit('demo-c11'), unit('demo-c13'), unit('demo-a01')]).toEqual(['meter', 'lump', 'lump', undefined]);
  });

  it('keeps product-specific parts apart', () => {
    const part = (id: string) => c.accessories.find((a) => a.id === id) ?? c.accessories[0];
    const product = (id: string) => c.products.find((p) => p.id === id) ?? c.products[0];
    expect(isApplicable(part('demo-a17'), product('demo-zaino'), 'demo-zaino-m')).toBe(true);
    expect(isApplicable(part('demo-a17'), product('demo-tote'), 'demo-tote-m')).toBe(false);
    expect(isApplicable(part('demo-c01'), product('demo-minaudiere'), 'demo-minaudiere')).toBe(true);
    expect(isApplicable(part('demo-a01'), product('demo-clutch'), 'demo-clutch-s')).toBe(false);
    expect(isApplicable(part('demo-a09'), product('demo-clutch'), 'demo-clutch-s')).toBe(true);
  });

  it('is searchable', () => {
    expect(names('i secchielli')).toEqual(['Secchiello con coulisse']);
    expect(names('postine m')).toEqual(['Postina con patta']);
    expect(names('con piedini')).toEqual(['Boston da viaggio', 'Cartella in cuoio', 'Secchiello con coulisse']);
    expect(names('le tracolle')).toHaveLength(5);
  });
});
