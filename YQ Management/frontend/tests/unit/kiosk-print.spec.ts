import { expect, test } from '@playwright/test';
import { printWidth, receiptCss } from '../../src/lib/kiosk-print';

test('paper tickets are off unless the kiosk link asks for them', () => {
  for (const off of [undefined, '', '0', 'false', 'no']) expect(printWidth(off)).toBeNull();
});

test('the link chooses the paper width', () => {
  expect(printWidth('1')).toBe(80);
  expect(printWidth(['1', '58'])).toBe(80);
  expect(printWidth('58')).toBe(58);
});

test('the page is as wide as the paper and prints only the ticket', () => {
  expect(receiptCss(58)).toContain('@page { size: 58mm');
  expect(receiptCss(80)).toContain('body > *:not(#receipt-ticket) { display: none !important; }');
});
