import { priceExtras } from './chosen-extras';

const menu = [
  { id: 'oil', name: 'Beard oil', category: null, unitPrice: 9000, maxQty: 2 },
  { id: 'wax', name: 'Wax', category: 'Hair', unitPrice: 5000, maxQty: 10 },
];
const db = {
  serviceCatalogItem: {
    findMany: jest.fn(({ where }) =>
      Promise.resolve(menu.filter((m) => where.id.in.includes(m.id))),
    ),
  },
} as never;

describe('extras picked while booking', () => {
  it('takes the price from the menu, never from the browser', async () => {
    const { items, total } = await priceExtras(db, 's1', [
      { itemId: 'wax', qty: 2, unitPrice: 1, lineTotal: -100 } as never,
    ]);
    expect(total).toBe(10000);
    expect(items[0]).toMatchObject({ name: 'Wax', unitPrice: 5000 });
  });

  it('keeps to the most one may take, and leaves out unknown things', async () => {
    const { items, total } = await priceExtras(db, 's1', [
      { id: 'oil', qty: 9 },
      { id: 'gold-bar', qty: 1 },
      { id: 'wax', qty: -3 },
    ]);
    expect(items.map((i) => [i.itemId, i.qty])).toEqual([['oil', 2]]);
    expect(total).toBe(18000);
  });

  it('reads nothing when nothing was picked', async () => {
    expect(await priceExtras(db, 's1', undefined)).toEqual({
      items: [],
      total: 0,
    });
  });
});
