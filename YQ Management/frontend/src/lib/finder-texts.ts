import type { FindBy, FinderKind } from '@yq/shared';
import { tr } from '@/lib/i18n';

/** What the page for guests says, in the words of the list and in their language. */
export function finderTexts(kind: FinderKind | null | undefined, findBy: FindBy = 'name', word = '') {
  const spot = word.trim().toLowerCase();
  const seat = kind !== 'pickup' && (/^(table|row|seat|chair)$/.test(spot) || (!spot && (!kind || kind === 'wedding' || kind === 'conference')));
  const look =
    kind === 'pickup'
      ? { find: tr('Check my order'), title: tr('Is your order ready?') }
      : seat
        ? { find: tr('Find my seat'), title: tr('Find your seat') }
        : spot === 'room' || (!spot && kind === 'exam')
          ? { find: tr('Find my room'), title: tr('Find your room') }
          : spot === 'bus' || (!spot && kind === 'travel')
            ? { find: tr('Find my bus'), title: tr('Find your bus') }
            : { find: tr('Find my place'), title: tr('Find your place') };
  const number =
    kind === 'exam'
      ? tr('What is your student number?')
      : kind === 'pickup'
        ? tr('What is your order number?')
        : kind === 'wedding'
          ? tr('What is your invitation number?')
          : kind === 'other'
            ? tr('What is your number?')
            : tr('What is your booking number?');
  return {
    ...look,
    question: findBy === 'name' ? tr('What is your name?') : findBy === 'code' ? tr('What is your code?') : number,
    placeholder: findBy === 'name' ? tr('Name and surname') : '',
    notFound: findBy === 'name' ? tr('We could not find that name.') : findBy === 'code' ? tr('We could not find that code.') : tr('We could not find that number.'),
    notFoundHelp:
      findBy === 'name' ? tr('Try your surname only, or the name of the person who was invited with you.') : tr('Check every letter and digit and try again, or ask the team.'),
    closed: seat ? tr('The seating plan is not open.') : tr('This page is not open now.'),
    closedHelp: seat ? tr('Please ask someone at the door where you sit.') : tr('Please ask the team.'),
    noSpot: seat ? tr('Your table is not chosen yet. Please ask someone at the door.') : tr('Your place is not chosen yet. Please ask the team.'),
    noSpotShort: seat ? tr('No table yet') : tr('No place yet'),
    welcome: kind === 'travel' ? tr('You are checked in. Have a good trip!') : kind === 'exam' ? tr('You are checked in.') : tr('Enjoy the event!'),
    together: seat ? tr('Also at your table') : tr('Also with you'),
    everyone: seat ? tr('Where everyone sits') : tr('Where everyone is'),
    map: seat ? tr('The room') : tr('Map'),
  };
}
export type FinderTexts = ReturnType<typeof finderTexts>;
