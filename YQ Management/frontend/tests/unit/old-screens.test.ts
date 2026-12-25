import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flatten, withoutClamp, withoutWhere } from '../../scripts/old-screens/styles.mjs';

test('old screens: layers are opened and what stood outside them wins', () => {
  const css = flatten('.a{color:red}@layer base{.a{color:blue}}@layer utilities{.a{color:green}}');
  assert.ok(!css.includes('@layer'));
  assert.ok(css.lastIndexOf('red') > css.lastIndexOf('green'));
});

test('old screens: sideways padding and full-screen height have a plain version', () => {
  const css = flatten('.a{padding-inline:calc(var(--s)*4);inset:calc(var(--s)*1);min-height:100dvh}');
  assert.match(css, /padding-left:calc\(var\(--s\) ?\* ?4\);padding-right:/);
  assert.match(css, /top:calc.*right:calc.*bottom:calc.*left:calc/);
  assert.match(css, /min-height:100vh/);
});

test('old screens: moving an item also works without the newer properties', () => {
  assert.match(flatten('.a{translate:var(--x) var(--y)}'), /transform:translate\(var\(--x\), ?var\(--y\)\)/);
});

test('old screens: :where() is taken away', () => {
  assert.equal(withoutWhere(':where(.a > :not(:last-child))'), '.a > :not(:last-child)');
  assert.equal(withoutWhere('.x:where(.a, .b) p'), '.x:-webkit-any(.a, .b) p');
});

test('old screens: headings that grow with the screen keep a real size', () => {
  assert.equal(withoutClamp('calc(clamp(38px, min(4vw, 9vh), 64px)*var(--s, 1))', 0), 'calc(38px*var(--s, 1))');
  assert.equal(withoutClamp('clamp(132px,13vw,190px) 0 clamp(72px,8vw,112px)', 2), '190px 0 112px');
  const css = flatten('.a{color:red;font-size:clamp(20px,4vw,40px)}');
  assert.match(css, /^\.a\{color:red;font-size:20px\}@media[^{]*1024px[^{]*\{\.a\{font-size:40px\}\}@supports/);
});

test('old screens: the country list works without Intl.DisplayNames', async () => {
  const kept = Intl.DisplayNames;
  // @ts-expect-error -- as in Chrome before version 81
  delete Intl.DisplayNames;
  try {
    const { countryCodes } = await import('../../src/lib/country-codes');
    const home = countryCodes.find((c) => c.country === 'ZA');
    assert.equal(home?.code, '+27');
    assert.equal(home?.name, 'ZA');
  } finally {
    Intl.DisplayNames = kept;
  }
});
