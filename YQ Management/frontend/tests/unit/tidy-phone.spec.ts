import { expect, test } from '@playwright/test';
import { tidyPhone } from '../../src/lib/tidy-phone';

test('a number in any common form becomes the same number', () => {
  for (const typed of ['+27831234567', '+270831234567', '+0831234567', '+2727831234567', '+270027831234567', '+0027831234567'])
    expect(tidyPhone(typed, 'ZA'), typed).toBe('+27831234567');
});

test('a visitor keeps their own country', () => {
  expect(tidyPhone('+447911123456', 'ZA')).toBe('+447911123456');
  expect(tidyPhone('+27447911123456', 'ZA')).toBe('+447911123456');
});

test('what is still being typed is left alone', () => {
  for (const typed of ['', '+27', '+27083', '+27831234']) expect(tidyPhone(typed, 'ZA')).toBe(typed);
  expect(tidyPhone(undefined, 'ZA')).toBe('');
});
