import { Accessory, BaseProduct, FinishedProduct } from './model';
import { chooseLabs, computeTimes, formatDuration, isApplicable, leaves, parseDuration } from './times';

const product: BaseProduct = {
  id: 'p1',
  name: 'Sedia',
  levels: ['base', 'taglia'],
  children: [
    {
      id: 'b1',
      name: 'Classica',
      children: [
        { id: 'l1', name: 'S', times: [{ time: 3600 }] },
        { id: 'l2', name: 'M', times: [{ time: 5400 }] },
      ],
    },
    { id: 'b2', name: 'Moderna', children: [{ id: 'l3', name: 'S', times: [{ time: 1800 }] }] },
  ],
};

const accessories: Accessory[] = [
  { id: 'a1', name: 'Cuscino', times: [{ time: 600 }], targets: [] },
  { id: 'a2', name: 'Braccioli', times: [{ time: 900 }], targets: ['b1'] },
  { id: 'a3', name: 'Ruote', times: [{ time: 300 }], targets: ['l3'] },
];

describe('times', () => {
  it('trova le foglie', () => {
    expect(leaves(product).map((l) => l.id)).toEqual(['l1', 'l2', 'l3']);
  });

  it('applica accessori generici e mirati (anche ereditati dalla categoria)', () => {
    expect(isApplicable(accessories[0], product, 'l3')).toBe(true);
    expect(isApplicable(accessories[1], product, 'l2')).toBe(true);
    expect(isApplicable(accessories[1], product, 'l3')).toBe(false);
    expect(isApplicable(accessories[2], product, 'l1')).toBe(false);
  });

  it('somma base e accessori con quantità', () => {
    const fp: FinishedProduct = {
      id: 'f1',
      name: 'Sedia classica M',
      productId: 'p1',
      leafId: 'l2',
      accessories: [
        { accessoryId: 'a1', quantity: 2 },
        { accessoryId: 'a2', quantity: 1 },
      ],
    };
    const t = computeTimes(fp, product, accessories);
    expect(t.path).toEqual(['Sedia', 'Classica', 'M']);
    expect(t.base).toBe(5400);
    expect(t.items.map((i) => i.duration)).toEqual([1200, 900]);
    expect(t.total).toBe(7500);
  });

  it('sceglie i laboratori: tempo minore o meno laboratori', () => {
    const p: BaseProduct = {
      id: 'z', name: 'Zaino', levels: [],
      times: [{ labId: 'A', time: 100 }, { labId: 'B', time: 120 }],
      children: [],
    };
    const parts: Accessory[] = [
      { id: 'x', name: 'X', times: [{ labId: 'A', time: 50 }, { labId: 'C', time: 10 }], targets: [] },
      { id: 'y', name: 'Y', times: [{ labId: 'B', time: 10 }, { labId: 'C', time: 30 }], targets: [] },
      { id: 'w', name: 'W', times: [{ time: 5 }], targets: [] },
    ];
    const fp: FinishedProduct = {
      id: '', name: 'Z', productId: 'z', leafId: 'z',
      accessories: [{ accessoryId: 'x', quantity: 1 }, { accessoryId: 'y', quantity: 1 }, { accessoryId: 'w', quantity: 1 }],
    };
    const fast = chooseLabs(fp, p, parts, 'time');
    expect([fast.baseLabId, ...fast.accessories.map((u) => u.labId)]).toEqual(['A', 'C', 'B', undefined]);
    expect(computeTimes(fast, p, parts)).toMatchObject({ total: 125, labs: 3 });
    const few = chooseLabs(fp, p, parts, 'labs');
    // due laboratori bastano: {A,C} 100+10+30 = 140, {A,B} 100+50+10 = 160, {B,C} 120+10+10 = 140
    expect(computeTimes(few, p, parts)).toMatchObject({ total: 145, labs: 2 });
  });

  it('formatta e interpreta le durate', () => {
    expect(formatDuration(7500)).toBe('2:05');
    expect(formatDuration(7505, true)).toBe('2:05:05');
    expect(parseDuration('2:05')).toBe(7500);
    expect(parseDuration('2:05:05')).toBe(7505);
    expect(parseDuration('2:75')).toBeNull();
  });
});
