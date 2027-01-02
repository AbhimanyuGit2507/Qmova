import { aFewAtOnce } from '../a-few-at-once';

it('does every item once, a few at a time, whatever fails', async () => {
  let busy = 0;
  let most = 0;
  const done: number[] = [];
  const failed = jest.fn();
  await aFewAtOnce(
    [0, 1, 2, 3, 4, 5, 6],
    3,
    async (n) => {
      most = Math.max(most, ++busy);
      await new Promise((go) => setTimeout(go, n === 0 ? 20 : 1));
      busy--;
      if (n === 2) throw new Error('no');
      done.push(n);
    },
    failed,
  );
  expect(most).toBe(3);
  expect(done.sort()).toEqual([0, 1, 3, 4, 5, 6]);
  expect(failed).toHaveBeenCalledTimes(1);
  expect(failed).toHaveBeenCalledWith(2, expect.any(Error));
  // The slow first one did not hold up the rest.
  expect(done[done.length - 1]).toBe(6);
});
