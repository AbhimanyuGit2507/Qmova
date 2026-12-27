export interface Trade {
  slug: string;
  name: string;
  photo: string;
  kinds: { name: string; note: string; steps: string[] }[];
}

/** Every word typed must appear somewhere in the trade, the kind, its note or its steps. */
export function findKinds(trades: Trade[], text: string): Trade[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return trades;
  return trades
    .map((t) => ({
      ...t,
      kinds: t.kinds.filter((k) => {
        const all = [t.name, k.name, k.note, ...k.steps].join(" ").toLowerCase();
        return words.every((w) => all.includes(w));
      }),
    }))
    .filter((t) => t.kinds.length > 0);
}
