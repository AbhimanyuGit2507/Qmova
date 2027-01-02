/**
 * Does `work` for every item, `atOnce` at a time. An item that fails is told to
 * `failed` and never keeps the others from their turn, so one business with a
 * problem does not hold up the rest.
 */
export async function aFewAtOnce<T>(
  items: readonly T[],
  atOnce: number,
  work: (item: T) => Promise<unknown>,
  failed: (item: T, error: Error) => void,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      try {
        await work(item);
      } catch (e) {
        failed(item, e as Error);
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(atOnce, items.length) }, worker),
  );
}
