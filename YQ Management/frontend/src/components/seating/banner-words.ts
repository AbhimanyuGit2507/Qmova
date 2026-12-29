import { wordsOf, type SeatingList } from './types';

/** The heading and the three steps on the banner, in the words of this list. */
export function bannerWords(list: Pick<SeatingList, 'kind' | 'tableWord' | 'findBy'>): { heading: string; steps: [string, string, string] } {
  const w = wordsOf(list);
  const type = list.findBy === 'code' ? 'Type your code' : list.findBy === 'number' ? `Type your ${w.number.toLowerCase()}` : 'Type your name';
  if (w.ready) return { heading: 'Is your order ready?', steps: ['Scan the code with your phone camera', type, `See if it is ready, and at which ${w.spot}`] };
  const seated = w.spot === 'table';
  return {
    heading: seated ? 'Find your seat' : `Find your ${w.spot}`,
    steps: [
      'Scan the code with your phone camera',
      type,
      seated && w.group === 'Family' && !w.numbered ? 'See where you and your family sit' : seated ? 'See where you sit' : `See your ${w.spot}${list.kind === 'exam' ? ' and seat' : ''}`,
    ],
  };
}
