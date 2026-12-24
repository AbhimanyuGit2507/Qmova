import type { PrismaClient } from '@prisma/client';

export interface ChosenExtra {
  itemId: string;
  name: string;
  category?: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

/** What the page or the chat sends: which item, and how many. */
export interface ExtraChoice {
  id?: string;
  itemId?: string;
  qty?: number;
}

/**
 * The menu items somebody picked while booking, with the names and prices from
 * the business's own list. Prices sent by a browser are never used.
 */
export async function priceExtras(
  db: Pick<PrismaClient, 'serviceCatalogItem'>,
  serviceId: string,
  chosen: ExtraChoice[] | null | undefined,
): Promise<{ items: ChosenExtra[]; total: number }> {
  const wanted = new Map<string, number>();
  for (const c of Array.isArray(chosen) ? chosen.slice(0, 50) : []) {
    const id = c?.itemId || c?.id;
    const qty = Math.floor(Number(c?.qty));
    if (typeof id === 'string' && qty > 0)
      wanted.set(id, (wanted.get(id) ?? 0) + qty);
  }
  if (wanted.size === 0) return { items: [], total: 0 };
  const menu = await db.serviceCatalogItem.findMany({
    where: {
      id: { in: [...wanted.keys()] },
      isAvailable: true,
      catalog: { serviceId },
    },
    select: {
      id: true,
      name: true,
      category: true,
      unitPrice: true,
      maxQty: true,
    },
  });
  const items = menu.map((m) => {
    const qty = Math.min(wanted.get(m.id)!, m.maxQty || 20);
    const unitPrice = Math.max(0, m.unitPrice);
    return {
      itemId: m.id,
      name: m.name,
      category: m.category ?? undefined,
      qty,
      unitPrice,
      lineTotal: qty * unitPrice,
    };
  });
  return { items, total: items.reduce((sum, i) => sum + i.lineTotal, 0) };
}
